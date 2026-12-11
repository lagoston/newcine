-- Anúncio da Pipoqueira e da pesca, com 10 pipocas de presente (11/12/2026).
--
-- Pedido do Bruno (11/12/2026): "anuncie com notificação para os membros que o
-- jogo da pipoca e pescaria já estão disponíveis para jogar e os presenteiem
-- com 10 pipocas".
--
-- Este arquivo só prepara; nada é enviado aqui:
--   1. o tipo 'popcorn_launch' nos sussurros (sem remetente; o site desenha o
--      cartão com o "Abrir a pipoqueira", ou o aviso dos 100 títulos para quem
--      ainda não tem a pipoqueira no estúdio);
--   2. popcorn_gifts: um presente por pessoa (a chave primária impede repetir);
--   3. popcorn_launch_send(p_only): manda o sussurro e credita as 10 pipocas a
--      toda conta que não é bot (ou só a p_only, para teste). Quem ainda não
--      abriu a pipoqueira ganha a linha já com as 5 do começo + as 10, e o livro
--      registra 'inicio' e 'presente_lancamento'. Rodar de novo não repete
--      nada para quem já recebeu.
--
-- Envio, depois do sim do Bruno: select public.popcorn_launch_send();
-- Para desfazer o envio:
--   delete from friend_indications where type = 'popcorn_launch';
--   update popcorn_players pl set popcorn = greatest(0, pl.popcorn - 10)
--     from popcorn_gifts g where g.user_id = pl.user_id and g.gift = 'lancamento';
--   delete from popcorn_gifts where gift = 'lancamento';

alter table public.friend_indications
  drop constraint recommendations_type_check,
  add constraint recommendations_type_check check (type = any (array[
    'movie', 'friend_request', 'new_episode', 'tag_unlocked', 'story_like', 'story_comment', 'story_reply', 'whisper_like',
    'jackpot_invite', 'poster_trade', 'poster_trade_result', 'poker_invite', 'popcorn_launch']));

create table if not exists public.popcorn_gifts (
  user_id uuid not null references auth.users (id) on delete cascade,
  gift text not null,
  amount integer not null,
  given_at timestamptz not null default now(),
  primary key (user_id, gift)
);
alter table public.popcorn_gifts enable row level security;

create or replace function public.popcorn_launch_send(p_only uuid default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_ids uuid[];
begin
  with who as (
    select p.id as user_id
      from profiles p
     where not exists (select 1 from bot_accounts b where b.user_id = p.id)
       and (p_only is null or p.id = p_only)
  ), given as (
    insert into popcorn_gifts (user_id, gift, amount)
    select user_id, 'lancamento', 10 from who
    on conflict do nothing
    returning user_id
  )
  select coalesce(array_agg(user_id), '{}') into v_ids from given;

  -- quem já abriu soma 10; quem ainda não abriu ganha a linha com as 5 do
  -- começo + as 10 (xmax = 0 marca a linha nova)
  with up as (
    insert into popcorn_players (user_id, popcorn, cook_from)
    select u, 15, now() from unnest(v_ids) u
    on conflict (user_id) do update set popcorn = popcorn_players.popcorn + 10, updated_at = now()
    returning user_id, (xmax = 0) as fresh
  )
  insert into popcorn_ledger (user_id, delta, reason)
  select user_id, 5, 'inicio' from up where fresh;

  insert into popcorn_ledger (user_id, delta, reason) select u, 10, 'presente_lancamento' from unnest(v_ids) u;

  insert into friend_indications (from_user_id, to_user_id, type, media_type, read)
  select null, u, 'popcorn_launch', null, false from unnest(v_ids) u;

  return jsonb_build_object('ok', true, 'sent', cardinality(v_ids));
end;
$function$;
revoke all on function public.popcorn_launch_send(uuid) from public, anon, authenticated;
