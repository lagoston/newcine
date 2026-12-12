-- O convite de teste do Robô Pipoqueiro e do Zima Blue (12/12/2026).
--
-- Pedido do Bruno (12/12/2026, 22h12 de 11/12 em Brasília): "Permita o
-- diretor entregar um convite fake do pipoqueiro e Zima blue para teste".
--
-- A Conta Diretor não convida ninguém de verdade (o código dela vale como
-- inexistente desde 16/11/2026), então nunca via o convite chegando. Agora o
-- painel de teste da pipoqueira entrega um convite de mentira nos sussurros
-- da própria Conta Diretor, e só dela:
--
--   • popcorn_test('invite', 1) = o convite do Robô Pipoqueiro (1º amigo);
--     popcorn_test('invite', 2) = o do Zima Blue (2º amigo). Cada um é um
--     sussurro sem remetente, tipo 'popcorn_invite_test', message 'robot'
--     ou 'zima'.
--   • popcorn_test('accept', n) = aceitar o convite: test_friends passa a ser
--     pelo menos n (o mesmo "Amigos trazidos" do painel, que volta a 0 para
--     testar de novo).
--
-- Não toca em invite_redemptions, invite_codes, carteiras, pipocas, fichas nem
-- no livro; popcorn_test só atende a Conta Diretor, e test_friends só vale
-- para ela (popcorn_invites).
--
-- Desfazer:
--   delete from friend_indications where type = 'popcorn_invite_test';
--   e reaplicar o CHECK sem 'popcorn_invite_test' e o popcorn_test de
--   20261211210000 (sem os ramos 'invite' e 'accept').

alter table public.friend_indications drop constraint recommendations_type_check;
alter table public.friend_indications add constraint recommendations_type_check check (type = any (array[
  'movie','friend_request','new_episode','tag_unlocked','story_like','story_comment','story_reply','whisper_like',
  'jackpot_invite','poster_trade','poster_trade_result','poker_invite','popcorn_launch','game_chest',
  'popcorn_invite_test']));

do $do$
declare
  v_def text;
  v_new text;
begin
  v_def := pg_get_functiondef('public.popcorn_test(text,integer)'::regprocedure);
  v_new := replace(v_def,
    E'  else\n    return jsonb_build_object(''ok'', false, ''error'', ''not_found'');',
    E'  elsif p_what = ''invite'' then\n' ||
    E'    -- 12/12/2026: convite de teste nos sussurros da própria Conta Diretor (1 = robô, 2 = Zima Blue)\n' ||
    E'    v_n := greatest(1, least(2, coalesce(p_n, 1)));\n' ||
    E'    insert into friend_indications (from_user_id, to_user_id, type, media_type, message, read)\n' ||
    E'    values (null, v_uid, ''popcorn_invite_test'', null, case when v_n = 2 then ''zima'' else ''robot'' end, false);\n' ||
    E'  elsif p_what = ''accept'' then\n' ||
    E'    -- 12/12/2026: aceitar o convite de teste = pelo menos n amigos trazidos\n' ||
    E'    v_n := greatest(1, least(2, coalesce(p_n, 1)));\n' ||
    E'    update popcorn_players set test_friends = greatest(test_friends, v_n), updated_at = now() where user_id = v_uid;\n' ||
    E'  else\n    return jsonb_build_object(''ok'', false, ''error'', ''not_found'');');
  if v_new = v_def then
    raise exception 'popcorn_test mudou';
  end if;
  execute v_new;
end;
$do$;
