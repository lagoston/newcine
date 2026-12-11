-- Pipoqueira: 5 pipocas para começar (11/12/2026).
--
-- Pedido do Bruno (11/12/2026): "De cinco pipocas iniciais para todos os
-- membros ao ganhar a pipoqueira [...] Mantemos para novos usuário as 5
-- pipocas".
--
-- Quem abre a pipoqueira pela primeira vez (a linha nova em popcorn_players)
-- começa com 5 pipocas no saldo e a bandeja vazia (o primeiro saquinho sai em
-- 24 h, ou antes com as missões). A entrada fica no livro como 'inicio'.
--
-- Valores antigos, para voltar atrás (economia_ajustes_estudo, 11/12/2026):
--   insert into popcorn_players (user_id, cook_from)
--   values (p_uid, now() - interval '72 hours')
--   (saldo 0 e 3 saquinhos prontos para colher; antes disso, cook_from = now()).
-- Para voltar: recriar popcorn_player com o insert acima, sem o livro.
--
-- Quem já abriu a pipoqueira antes desta data não muda.

create or replace function public.popcorn_player(p_uid uuid)
 returns popcorn_players
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  pl popcorn_players;
  v_n int;
  v_new boolean;
begin
  insert into popcorn_players (user_id, popcorn, cook_from) values (p_uid, 5, now())
  on conflict do nothing
  returning true into v_new;
  if v_new then
    insert into popcorn_ledger (user_id, delta, reason) values (p_uid, 5, 'inicio');
  end if;
  select * into pl from popcorn_players where user_id = p_uid;
  if popcorn_has_zima(p_uid) and exists (select 1 from popcorn_owned o where o.user_id = p_uid and o.item_id = 'tank') then
    -- o "cleaned_at = o que eu li" impede que duas chamadas juntas contem a mesma limpeza
    if pl.cleaned_at is null then
      update popcorn_players set cleaned_at = now(), bait = least(5, bait + 1), updated_at = now()
       where user_id = p_uid and cleaned_at is null;
    else
      v_n := floor(extract(epoch from (now() - pl.cleaned_at)) / 72000)::int;
      if v_n > 0 then
        update popcorn_players set cleaned_at = pl.cleaned_at + v_n * interval '20 hours', bait = least(5, bait + v_n), updated_at = now()
         where user_id = p_uid and cleaned_at = pl.cleaned_at;
      end if;
    end if;
    select * into pl from popcorn_players where user_id = p_uid;
  end if;
  return pl;
end;
$function$;
