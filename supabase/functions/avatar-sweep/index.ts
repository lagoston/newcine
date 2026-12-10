import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.39.0';
import { decode, Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';

// avatar-sweep — fotos de perfil (10/12/2026; claude/cota-do-supabase.md e
// claude/loja-android.md). Só com a chave interna (x-internal-key), chamada
// pelo banco (private.request_avatar_sweep, cron `avatar-sweep`, domingo 03h17).
//
// Modos (corpo JSON):
//   { }                    → "sweep": apaga as fotos órfãs (public.avatar_orphans:
//                            não são a foto de ninguém nem prova da Mesa, mais de 2 dias)
//   { mode: 'inspect' }    → lista as fotos em uso: tamanho, tipo real, medidas, animação
//   { mode: 'shrink', name } → converte uma foto parada pesada em uso para JPEG
//                            (até 500 px, qualidade 85, fundo #120D22 onde era
//                            transparente, como o site faz), troca o endereço no
//                            perfil e deixa a antiga para o próximo sweep.
// Foto animada (GIF ou WebP com mais de um quadro) não é tocada.

const BUCKET = 'avatars';
const MAX_SIDE = 500;
const JPEG_QUALITY = 85;
const HEAVY_BYTES = 80 * 1024;
const BG = 0x120d22ff;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function isInternal(req: Request, supabase: SupabaseClient): Promise<boolean> {
  const key = req.headers.get('x-internal-key');
  if (!key) return false;
  const { data } = await supabase.rpc('check_internal_key', { p_key: key });
  return data === true;
}

function sniff(b: Uint8Array): string {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'gif';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return 'webp';
  return 'unknown';
}

// a mesma regra do site (isAnimatedFile em Profile.tsx)
function isAnimated(b: Uint8Array, kind: string): boolean {
  if (kind === 'gif') {
    let n = 0;
    for (let i = 0; i < b.length - 2; i++) {
      if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 0x04) { n++; if (n > 1) return true; }
    }
    return false;
  }
  if (kind === 'webp') {
    return b[12] === 0x56 && b[13] === 0x50 && b[14] === 0x38 && b[15] === 0x58 && (b[20] & 0x02) === 0x02;
  }
  return false;
}

function dims(b: Uint8Array, kind: string): [number, number] | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (kind === 'png') return [dv.getUint32(16), dv.getUint32(20)];
  if (kind === 'gif') return [dv.getUint16(6, true), dv.getUint16(8, true)];
  return null;
}

type InUse = { id: string; avatar_url: string; name: string };

async function avatarsInUse(supabase: SupabaseClient): Promise<InUse[]> {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, avatar_url')
    .like('avatar_url', `%${marker}%`);
  if (error) throw error;
  return (data ?? []).map((p: { id: string; avatar_url: string }) => ({
    id: p.id,
    avatar_url: p.avatar_url,
    name: decodeURIComponent(p.avatar_url.split(marker)[1].split('?')[0]),
  }));
}

async function download(supabase: SupabaseClient, name: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from(BUCKET).download(name);
  if (error || !data) throw new Error(`download ${name}: ${error?.message ?? 'sem dados'}`);
  return new Uint8Array(await data.arrayBuffer());
}

async function sweep(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc('avatar_orphans', { p_limit: 500 });
  if (error) throw error;
  const names = (data ?? []) as string[];
  let removed = 0;
  const failed: string[] = [];
  for (let i = 0; i < names.length; i += 100) {
    const batch = names.slice(i, i + 100);
    const { data: gone, error: rmErr } = await supabase.storage.from(BUCKET).remove(batch);
    if (rmErr) { failed.push(...batch); continue; }
    removed += gone?.length ?? 0;
  }
  return { mode: 'sweep', orphans: names.length, removed, failed };
}

async function inspect(supabase: SupabaseClient) {
  const rows = await avatarsInUse(supabase);
  const out = [];
  for (const r of rows) {
    try {
      const b = await download(supabase, r.name);
      const kind = sniff(b);
      out.push({ id: r.id, name: r.name, bytes: b.length, kind, animated: isAnimated(b, kind), dims: dims(b, kind) });
    } catch (e) {
      out.push({ id: r.id, name: r.name, error: String(e) });
    }
  }
  return { mode: 'inspect', avatars: out };
}

async function shrink(supabase: SupabaseClient, name: string) {
  const rows = await avatarsInUse(supabase);
  const row = rows.find((r) => r.name === name);
  if (!row) return { mode: 'shrink', name, skipped: 'not_in_use' };

  const b = await download(supabase, name);
  const kind = sniff(b);
  if (isAnimated(b, kind)) return { mode: 'shrink', name, skipped: 'animated', bytes: b.length };
  if (b.length < HEAVY_BYTES) return { mode: 'shrink', name, skipped: 'already_light', bytes: b.length };

  const decoded = await decode(b, true);
  if (!(decoded instanceof Image)) return { mode: 'shrink', name, skipped: 'not_an_image' };
  const beforeW = decoded.width;
  const beforeH = decoded.height;
  let img = decoded;
  if (img.width > MAX_SIDE || img.height > MAX_SIDE) {
    img = img.width >= img.height ? img.resize(MAX_SIDE, Image.RESIZE_AUTO) : img.resize(Image.RESIZE_AUTO, MAX_SIDE);
  }
  const flat = new Image(img.width, img.height).fill(BG).composite(img, 0, 0);
  const jpeg = await flat.encodeJPEG(JPEG_QUALITY);

  const owner = name.split('/')[0];
  const newName = `${owner}/${Date.now()}.jpg`;
  const { error: upErr } = await supabase.storage.from(BUCKET).upload(newName, jpeg, {
    contentType: 'image/jpeg',
    cacheControl: '31536000',
    upsert: false,
  });
  if (upErr) throw new Error(`upload ${newName}: ${upErr.message}`);

  const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(newName);
  const { data: updated, error: updErr } = await supabase
    .from('profiles')
    .update({ avatar_url: pub.publicUrl })
    .eq('id', row.id)
    .eq('avatar_url', row.avatar_url)
    .select('id');
  if (updErr || !updated?.length) {
    // a pessoa trocou a foto no meio do caminho: a nova fica sem uso e sai no sweep
    await supabase.storage.from(BUCKET).remove([newName]);
    return { mode: 'shrink', name, skipped: 'changed_meanwhile' };
  }
  return {
    mode: 'shrink', name, newName, kind,
    before: { bytes: b.length, w: beforeW, h: beforeH },
    after: { bytes: jpeg.length, w: flat.width, h: flat.height },
  };
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  if (!(await isInternal(req, supabase))) return json({ error: 'forbidden' }, 403);

  const body = await req.json().catch(() => ({}));
  const mode = typeof body?.mode === 'string' ? body.mode : 'sweep';
  try {
    if (mode === 'inspect') return json(await inspect(supabase));
    if (mode === 'shrink') {
      if (typeof body?.name !== 'string' || !body.name) return json({ error: 'name_required' }, 400);
      return json(await shrink(supabase, body.name));
    }
    return json(await sweep(supabase));
  } catch (e) {
    return json({ error: String(e instanceof Error ? e.message : e) }, 500);
  }
});
