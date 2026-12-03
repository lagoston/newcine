import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Plus, Search, X } from 'lucide-react';
import { MIST, NIGHT, PAPER, VELVET, FOCUS_RING } from '../../lib/oracleTheme';
import { MAX_SECTIONS, SECTION_META, type JornalSection, type JornalSectionKind } from '../../lib/jornalShared';
import { imageFromLink, measureGif, personYears, searchPeople, sourceFromLink, type PersonHit } from '../../lib/transmissions';
import type { Lang } from '../../lib/directorTools';

// As seções do jornal no editor das Transmissões (03/12/2026).
//
// O Bruno (13h25): "quero botar a resenha filosófica de uma obra, uma noticia
// da semana relevante, e talvez uma homenagem a um falecido de relevancia, ou
// alguma outra coisa que posso resolver fazer". A resenha é o formulário de
// cima; aqui entram as outras, na ordem em que vão sair (setas para subir e
// descer), até 6:
//   • Notícia da semana: título, texto, imagem por link (como o GIF: nada sobe
//     para o Storage), legenda, e a fonte (link e nome);
//   • Homenagem: a pessoa buscada no TMDB (a foto e os anos vêm sozinhos),
//     um título opcional e o texto;
//   • Extra: título, texto e uma imagem ou GIF.
// Tirar uma seção pede dois toques (o texto some junto).

const TMDB = 'https://image.tmdb.org/t/p';

const COPY = {
  pt: {
    title: 'Mais nesta edição',
    hint: 'Depois da resenha, nesta ordem. Até 6.',
    add: { news: 'Notícia da semana', tribute: 'Homenagem', note: 'Extra' } as Record<JornalSectionKind, string>,
    up: 'Subir',
    down: 'Descer',
    remove: 'Tirar a seção',
    removeArmed: 'Tocar de novo para tirar',
    sTitle: 'Título',
    sTitleOpt: 'Título (opcional)',
    sBody: 'Texto',
    bodyHint: 'Uma linha em branco separa os parágrafos. *itálico* e **negrito**.',
    image: 'Imagem',
    imagePh: 'Link da imagem ou do GIF',
    imageHint: 'Termina em .jpg, .png ou .gif (do Giphy, serve o link da página).',
    imageBad: 'Esse link não é de uma imagem (.jpg, .png ou .gif).',
    imageFail: 'Não consegui abrir essa imagem. Confira o link.',
    imagePut: 'Pôr',
    imageRemove: 'Tirar a imagem',
    caption: 'Legenda',
    source: 'Fonte',
    sourcePh: 'Link da matéria',
    sourceLabel: 'Nome da fonte',
    sourceLabelPh: 'Variety, Omelete…',
    sourceBad: 'Confira o link (começa com https://).',
    person: 'Quem a homenagem lembra',
    personPh: 'Buscar a pessoa no TMDB…',
    personNone: 'Ninguém encontrado.',
    personName: 'Nome',
    personYears: 'Anos',
    personYearsPh: '1938–2026',
    personChange: 'Trocar',
    tributeTitlePh: 'Uma vida inteira diante da câmera',
    full: 'Já são 6 seções.',
  },
  en: {
    title: 'More in this issue',
    hint: 'After the review, in this order. Up to 6.',
    add: { news: 'News of the week', tribute: 'Tribute', note: 'Extra' } as Record<JornalSectionKind, string>,
    up: 'Move up',
    down: 'Move down',
    remove: 'Remove the section',
    removeArmed: 'Tap again to remove',
    sTitle: 'Title',
    sTitleOpt: 'Title (optional)',
    sBody: 'Text',
    bodyHint: 'A blank line separates paragraphs. *italic* and **bold**.',
    image: 'Image',
    imagePh: 'Image or GIF link',
    imageHint: 'Ends in .jpg, .png or .gif (from Giphy, the page link works).',
    imageBad: "That link isn't an image (.jpg, .png or .gif).",
    imageFail: "Couldn't open that image. Check the link.",
    imagePut: 'Add',
    imageRemove: 'Remove the image',
    caption: 'Caption',
    source: 'Source',
    sourcePh: 'Article link',
    sourceLabel: 'Source name',
    sourceLabelPh: 'Variety, IndieWire…',
    sourceBad: 'Check the link (starts with https://).',
    person: 'Who the tribute remembers',
    personPh: 'Search the person on TMDB…',
    personNone: 'Nobody found.',
    personName: 'Name',
    personYears: 'Years',
    personYearsPh: '1938–2026',
    personChange: 'Change',
    tributeTitlePh: 'A whole life in front of the camera',
    full: 'Already 6 sections.',
  },
};

type Copy = (typeof COPY)['pt'];

const newId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const fieldStyle = { background: NIGHT, color: PAPER, border: '1px solid rgba(243,234,211,0.12)' };
const field = 'w-full rounded-xl px-3 py-2.5 text-sm outline-none';
const labelCls = 'block text-xs font-semibold mb-1.5';
const smallBtn = `inline-flex items-center justify-center gap-1 h-9 min-h-0 px-3 rounded-full text-xs font-semibold disabled:opacity-40 ${FOCUS_RING}`;

function ImageField({ s, c, onPatch }: { s: JornalSection; c: Copy; onPatch: (p: Partial<JornalSection>) => void }) {
  const [link, setLink] = useState('');
  const [state, setState] = useState<'idle' | 'checking' | 'bad' | 'fail'>('idle');
  const put = async () => {
    const src = imageFromLink(link);
    if (!src) {
      setState('bad');
      return;
    }
    setState('checking');
    try {
      const size = await measureGif(src);
      onPatch({ image_url: src, image_w: size.width, image_h: size.height });
      setLink('');
      setState('idle');
    } catch {
      setState('fail');
    }
  };
  if (s.image_url) {
    return (
      <div>
        <span className={labelCls} style={{ color: PAPER }}>
          {c.image}
        </span>
        <div className="flex flex-wrap gap-3 items-start">
          <img src={s.image_url} alt="" referrerPolicy="no-referrer" className="w-32 h-auto rounded-md" data-section-image />
          <div className="flex-1 min-w-[160px] grid gap-2">
            <input value={s.caption ?? ''} onChange={(e) => onPatch({ caption: e.target.value.slice(0, 200) })} placeholder={c.caption} aria-label={c.caption} className={field} style={fieldStyle} />
            <button
              type="button"
              onClick={() => onPatch({ image_url: null, image_w: null, image_h: null, caption: null })}
              className={`${smallBtn} justify-self-start`}
              style={{ background: NIGHT, color: PAPER }}
            >
              <X className="w-3.5 h-3.5" aria-hidden />
              {c.imageRemove}
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div>
      <span className={labelCls} style={{ color: PAPER }}>
        {c.image}
      </span>
      <div className="flex gap-2">
        <input
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
            if (state !== 'checking') setState('idle');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void put();
            }
          }}
          type="url"
          inputMode="url"
          autoCapitalize="none"
          placeholder={c.imagePh}
          aria-label={c.imagePh}
          className={`${field} flex-1 min-w-0`}
          style={fieldStyle}
          data-section-image-link
        />
        <button
          type="button"
          onClick={() => void put()}
          disabled={!link.trim() || state === 'checking'}
          className={smallBtn}
          style={{ background: NIGHT, color: PAPER, border: '1px solid rgba(243,234,211,0.18)', height: 42 }}
        >
          {state === 'checking' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Plus className="w-3.5 h-3.5" aria-hidden />}
          {c.imagePut}
        </button>
      </div>
      <p className="mt-1.5 text-xs" style={{ color: state === 'bad' || state === 'fail' ? '#FF8A8E' : MIST }} aria-live="polite">
        {state === 'bad' ? c.imageBad : state === 'fail' ? c.imageFail : c.imageHint}
      </p>
    </div>
  );
}

function PersonField({ s, c, onPatch }: { s: JornalSection; c: Copy; onPatch: (p: Partial<JornalSection>) => void }) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<PersonHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits(null);
      return;
    }
    setBusy(true);
    const timer = window.setTimeout(async () => {
      try {
        setHits(await searchPeople(q));
      } catch {
        setHits([]);
      } finally {
        setBusy(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const pick = async (p: PersonHit) => {
    onPatch({ person_tmdb: p.id, person_name: p.name, image_url: p.photo ? `${TMDB}/w185${p.photo}` : null, image_w: p.photo ? 185 : null, image_h: p.photo ? 278 : null });
    setQuery('');
    setHits(null);
    const years = await personYears(p.id).catch(() => null);
    if (years) onPatch({ person_years: years });
  };

  if (s.person_tmdb || s.person_name) {
    return (
      <div className="grid gap-3">
        <div className="flex items-center gap-3">
          {s.image_url && <img src={s.image_url} alt="" className="w-12 h-[72px] object-cover rounded" />}
          <div className="grid gap-2 flex-1 min-w-0 sm:grid-cols-[1fr_140px]">
            <label className="grid gap-1 text-xs" style={{ color: MIST }}>
              {c.personName}
              <input value={s.person_name ?? ''} onChange={(e) => onPatch({ person_name: e.target.value.slice(0, 120) })} className={field} style={fieldStyle} data-person-name />
            </label>
            <label className="grid gap-1 text-xs" style={{ color: MIST }}>
              {c.personYears}
              <input
                value={s.person_years ?? ''}
                onChange={(e) => onPatch({ person_years: e.target.value.slice(0, 40) })}
                placeholder={c.personYearsPh}
                className={field}
                style={fieldStyle}
                data-person-years
              />
            </label>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onPatch({ person_tmdb: null, person_name: null, person_years: null, image_url: null, image_w: null, image_h: null })}
          className={`${smallBtn} justify-self-start`}
          style={{ background: NIGHT, color: PAPER }}
        >
          {c.personChange}
        </button>
      </div>
    );
  }
  return (
    <div>
      <span className={labelCls} style={{ color: PAPER }}>
        {c.person}
      </span>
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: MIST }} aria-hidden />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={c.personPh} aria-label={c.person} className={`${field} pl-9`} style={fieldStyle} data-person-search />
        {busy && <Loader2 className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 animate-spin" style={{ color: MIST }} aria-hidden />}
      </div>
      {hits && (
        <ul className="mt-2 grid gap-1 max-h-72 overflow-y-auto" data-person-hits>
          {hits.length === 0 ? (
            <li className="text-xs px-1 py-2" style={{ color: MIST }}>
              {c.personNone}
            </li>
          ) : (
            hits.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => void pick(h)}
                  className={`w-full text-left flex items-center gap-2.5 rounded-lg p-2 ${FOCUS_RING}`}
                  style={{ background: NIGHT }}
                  data-person={h.id}
                >
                  <span className="w-8 h-12 shrink-0 rounded overflow-hidden" style={{ background: VELVET }} aria-hidden>
                    {h.photo && <img src={`${TMDB}/w92${h.photo}`} alt="" className="w-full h-full object-cover" loading="lazy" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm" style={{ color: PAPER }}>
                      {h.name}
                    </span>
                    {h.department && (
                      <span className="block text-xs" style={{ color: MIST }}>
                        {h.department}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

function SourceField({ s, c, onPatch }: { s: JornalSection; c: Copy; onPatch: (p: Partial<JornalSection>) => void }) {
  const [raw, setRaw] = useState(s.link_url ?? '');
  const bad = !!raw.trim() && !sourceFromLink(raw);
  return (
    <div className="grid sm:grid-cols-[1fr_180px] gap-2">
      <label className="grid gap-1 text-xs" style={{ color: MIST }}>
        {c.source}
        <input
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            const ok = sourceFromLink(e.target.value);
            onPatch({ link_url: ok ?? null });
          }}
          type="url"
          inputMode="url"
          autoCapitalize="none"
          placeholder={c.sourcePh}
          aria-invalid={bad}
          className={field}
          style={fieldStyle}
          data-source-link
        />
        {bad && <span style={{ color: '#FF8A8E' }}>{c.sourceBad}</span>}
      </label>
      <label className="grid gap-1 text-xs content-start" style={{ color: MIST }}>
        {c.sourceLabel}
        <input value={s.link_label ?? ''} onChange={(e) => onPatch({ link_label: e.target.value.slice(0, 80) })} placeholder={c.sourceLabelPh} className={field} style={fieldStyle} data-source-label />
      </label>
    </div>
  );
}

// update recebe uma função (a lista de antes → a de depois): a homenagem grava
// a pessoa e, depois da busca dos anos, os anos; com a lista da hora do toque,
// a segunda gravação apagaria a primeira.
export default function JornalSectionsEditor({
  sections,
  update,
  locked,
  lang,
}: {
  sections: JornalSection[];
  update: (fn: (prev: JornalSection[]) => JornalSection[]) => void;
  locked: boolean;
  lang: Lang;
}) {
  const c = COPY[lang];
  const [armed, setArmed] = useState<string | null>(null);

  const patch = (id: string, p: Partial<JornalSection>) => update((prev) => prev.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const move = (i: number, d: -1 | 1) =>
    update((prev) => {
      const next = prev.slice();
      const [item] = next.splice(i, 1);
      next.splice(i + d, 0, item);
      return next;
    });
  const add = (kind: JornalSectionKind) => update((prev) => (prev.length >= MAX_SECTIONS ? prev : [...prev, { id: newId(), kind, title: '', body: '' }]));
  const remove = (id: string) => {
    if (armed !== id) {
      setArmed(id);
      return;
    }
    setArmed(null);
    update((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <fieldset disabled={locked} className="rounded-2xl p-4 sm:p-5 grid gap-4 min-w-0" style={{ background: VELVET, border: '1px solid rgba(243,234,211,0.08)' }} data-sections-editor>
      <div>
        <h3 className="text-sm font-semibold" style={{ color: PAPER }}>
          {c.title}
        </h3>
        <p className="mt-0.5 text-xs" style={{ color: MIST }}>
          {c.hint}
        </p>
      </div>

      {sections.map((s, i) => {
        const meta = SECTION_META[s.kind];
        return (
          <div key={s.id} className="rounded-xl p-3 sm:p-4 grid gap-3" style={{ background: 'rgba(18,13,34,0.55)', boxShadow: `inset 3px 0 0 ${meta.color}` }} data-section={s.kind}>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold mr-auto" style={{ color: meta.color }}>
                <span aria-hidden>{meta.emoji}</span> {lang === 'pt' ? meta.pt : meta.en}
              </span>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={c.up} className={`${smallBtn} w-9 px-0`} style={{ background: NIGHT, color: PAPER }} data-section-up>
                <ArrowUp className="w-3.5 h-3.5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => move(i, 1)}
                disabled={i === sections.length - 1}
                aria-label={c.down}
                className={`${smallBtn} w-9 px-0`}
                style={{ background: NIGHT, color: PAPER }}
                data-section-down
              >
                <ArrowDown className="w-3.5 h-3.5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => remove(s.id)}
                onBlur={() => armed === s.id && setArmed(null)}
                aria-label={armed === s.id ? c.removeArmed : c.remove}
                className={`${smallBtn} ${armed === s.id ? '' : 'w-9 px-0'}`}
                style={armed === s.id ? { background: '#FF5A5F', color: NIGHT } : { background: NIGHT, color: PAPER }}
                data-section-remove
              >
                <X className="w-3.5 h-3.5" aria-hidden />
                {armed === s.id && c.removeArmed}
              </button>
            </div>

            {s.kind === 'tribute' && <PersonField s={s} c={c} onPatch={(p) => patch(s.id, p)} />}

            <label className="grid gap-1 text-xs" style={{ color: MIST }}>
              {s.kind === 'tribute' ? c.sTitleOpt : c.sTitle}
              <input
                value={s.title}
                onChange={(e) => patch(s.id, { title: e.target.value.slice(0, 200) })}
                placeholder={s.kind === 'tribute' ? c.tributeTitlePh : undefined}
                className={field}
                style={fieldStyle}
                data-section-title
              />
            </label>
            <label className="grid gap-1 text-xs" style={{ color: MIST }}>
              {c.sBody}
              <textarea
                value={s.body}
                onChange={(e) => patch(s.id, { body: e.target.value.slice(0, 8000) })}
                rows={6}
                className={`${field} resize-y leading-relaxed`}
                style={{ ...fieldStyle, fontFamily: 'Georgia, serif', fontSize: 15 }}
                data-section-body
              />
              <span>{c.bodyHint}</span>
            </label>
            {s.kind !== 'tribute' && <ImageField s={s} c={c} onPatch={(p) => patch(s.id, p)} />}
            {s.kind === 'news' && <SourceField s={s} c={c} onPatch={(p) => patch(s.id, p)} />}
          </div>
        );
      })}

      <div className="flex flex-wrap gap-2">
        {(['news', 'tribute', 'note'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => add(kind)}
            disabled={sections.length >= MAX_SECTIONS}
            className={smallBtn}
            style={{ background: NIGHT, color: PAPER, border: `1px solid ${SECTION_META[kind].color}55` }}
            data-section-add={kind}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden />
            <span aria-hidden>{SECTION_META[kind].emoji}</span>
            {c.add[kind]}
          </button>
        ))}
      </div>
      {sections.length >= MAX_SECTIONS && (
        <p className="text-xs" style={{ color: MIST }}>
          {c.full}
        </p>
      )}
    </fieldset>
  );
}
