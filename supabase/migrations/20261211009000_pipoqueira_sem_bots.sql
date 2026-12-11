-- A Pipoqueira, parte 10 (11/12/2026): bot não joga, nem no estúdio.
--
-- Com o jogo aberto, popcorn_allowed passou a ser verdade para 33 bots com
-- 100 títulos avaliados. As funções do jogo já os barravam (popcorn_is_bot),
-- mas get_persona_world mandava a chave `pop` deles preenchida. Bots não
-- ganham nada: agora o jogo não existe para eles em lugar nenhum.

create or replace function public.popcorn_allowed(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select not exists (select 1 from bot_accounts b where b.user_id = p_uid)
     and (public.is_director_user(p_uid)
          or (coalesce((select s.is_open from popcorn_settings s where s.id), false)
              and (select count(*) from user_movies um
                    where um.user_id = p_uid and um.rating is not null and um.media_type in ('movie', 'tv')) >= 100));
$function$;
