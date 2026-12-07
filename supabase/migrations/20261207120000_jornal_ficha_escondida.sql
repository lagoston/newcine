-- A ficha escondida no jornal (07/12/2026).
--
-- Pedido do Bruno: "em todas as futuras edições do jornal que sairem,
-- automaticamente uma ficha do jackpot, seja ela basica ou especial (com essa
-- ultima sendo mais rara) ficarem escondidas em algum lugar da edição que varia
-- toda edição. Ao clicar nela o usuário ganha a ficha; porém versões "antigas"
-- do jornal não devem perder a ficha na perspectiva do usuário que quer re-ler."
--
-- Como ficou:
--   • toda edição a partir da #02 tem uma ficha. O tipo (comum ou especial,
--     especial em ~1 de cada 4 edições) e a semente do esconderijo saem do
--     número da edição (md5), sem nada para o Diretor fazer: a mesma edição
--     tem sempre a mesma ficha, no mesmo lugar, para todo mundo;
--   • cada conta pega a ficha de cada edição uma vez (jornal_chip_claims),
--     a qualquer tempo: edição antiga não perde a ficha. Quem já pegou e relê
--     continua vendo a ficha no lugar dela, marcada como sua;
--   • o site escolhe o esconderijo entre os lugares que a edição tem (a
--     semente % o número de lugares): src/components/jornal/JornalEdition.tsx.
-- Só acrescenta (tabela e funções novas); não toca em nada que já existe.

create table if not exists public.jornal_chip_claims (
  user_id uuid not null references auth.users (id) on delete cascade,
  edition integer not null,
  kind text not null check (kind in ('normal', 'special')),
  claimed_at timestamptz not null default now(),
  primary key (user_id, edition)
);

alter table public.jornal_chip_claims enable row level security;
revoke all on public.jornal_chip_claims from anon, authenticated;

-- A ficha de uma edição: {kind, seed}, ou nulo antes da #02. Imutável: só
-- depende do número. Para mudar a raridade da especial, troque o 25 (por
-- cento); as fichas já pegas ficam com o tipo que tinham.
create or replace function director.jornal_chip(p_number integer)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when p_number is null or p_number < 2 then null
    else jsonb_build_object(
      'kind', case
                when (('x' || substr(md5('cineoracle:jornal-ficha:tipo:' || p_number::text), 1, 7))::bit(28)::integer % 100) < 25
                  then 'special'
                else 'normal'
              end,
      'seed', (('x' || substr(md5('cineoracle:jornal-ficha:lugar:' || p_number::text), 1, 7))::bit(28)::integer % 10000)
    )
  end;
$$;

revoke all on function director.jornal_chip(integer) from public;

-- A ficha da edição para quem lê: {v, status: 'ok', kind, seed, claimed}.
-- Sem conta: 'anon'. Edição que não saiu, ou sem ficha (a #01): 'none'.
create or replace function public.get_jornal_chip(p_number integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  t director.transmissions;
  v_chip jsonb;
  v_kind text;
begin
  if v_uid is null then
    return jsonb_build_object('v', 1, 'status', 'anon');
  end if;

  select * into t
    from director.transmissions x
   where x.number = p_number
     and director.jornal_published(x) is not null;
  if not found then
    return jsonb_build_object('v', 1, 'status', 'none');
  end if;

  v_chip := director.jornal_chip(t.number);
  if v_chip is null then
    return jsonb_build_object('v', 1, 'status', 'none');
  end if;

  select c.kind into v_kind
    from public.jornal_chip_claims c
   where c.user_id = v_uid and c.edition = t.number;

  return jsonb_build_object(
    'v', 1,
    'status', 'ok',
    'kind', coalesce(v_kind, v_chip ->> 'kind'),
    'seed', (v_chip ->> 'seed')::integer,
    'claimed', v_kind is not null
  );
end;
$$;

-- Pegar a ficha: {ok: true, kind, tickets, special_tickets}, uma vez por conta
-- e edição. Recusas {ok: false, reason}: 'anon', 'bot', 'none' (edição que não
-- saiu ou sem ficha) e 'already' (com o kind que a pessoa pegou).
create or replace function public.claim_jornal_chip(p_number integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  t director.transmissions;
  v_chip jsonb;
  v_kind text;
  w public.jackpot_wallets;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'anon');
  end if;
  if public.poker_is_bot(v_uid) then
    return jsonb_build_object('ok', false, 'reason', 'bot');
  end if;

  select * into t
    from director.transmissions x
   where x.number = p_number
     and director.jornal_published(x) is not null;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'none');
  end if;

  v_chip := director.jornal_chip(t.number);
  if v_chip is null then
    return jsonb_build_object('ok', false, 'reason', 'none');
  end if;
  v_kind := v_chip ->> 'kind';

  insert into public.jornal_chip_claims (user_id, edition, kind)
  values (v_uid, t.number, v_kind)
  on conflict (user_id, edition) do nothing;
  if not found then
    return jsonb_build_object(
      'ok', false,
      'reason', 'already',
      'kind', (select c.kind from public.jornal_chip_claims c where c.user_id = v_uid and c.edition = t.number)
    );
  end if;

  perform public.jackpot_wallet_row(v_uid);
  if v_kind = 'special' then
    update public.jackpot_wallets
       set special_tickets = special_tickets + 1, updated_at = now()
     where user_id = v_uid
    returning * into w;
  else
    update public.jackpot_wallets
       set tickets = tickets + 1, updated_at = now()
     where user_id = v_uid
    returning * into w;
  end if;

  return jsonb_build_object('ok', true, 'kind', v_kind, 'tickets', w.tickets, 'special_tickets', w.special_tickets);
end;
$$;

revoke all on function public.get_jornal_chip(integer) from public, anon;
revoke all on function public.claim_jornal_chip(integer) from public, anon;
grant execute on function public.get_jornal_chip(integer) to authenticated;
grant execute on function public.claim_jornal_chip(integer) to authenticated;
