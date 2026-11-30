-- 30/11/2026 — O estúdio veste o que é do dono: os bichinhos nas cores dos
-- oráculos dele e a mesa de pôquer no conjunto de cartas dele.
--
-- Pedido do Bruno (30/11/2026, 17h14): "Adeque o design da mesa de poker de
-- acordo com as cartas escolhidas pelo usuário (por enquanto temos a
-- trailblazer e blood Mary). [...] Adeque os animais de estimação de acordo com
-- as cores que o usuário apresenta seus oráculos na biblioteca dos oráculos."
--
-- O que faltava no banco para isso valer também para QUEM VISITA o estúdio:
--
--   1. A cor que cada oráculo veste só existia para a própria pessoa
--      (get_oracle_affinity lê auth.uid()). A regra sai para uma função
--      interna, oracle_affinity_of(uuid), igual à de antes linha por linha
--      (definição vinda do banco, troca de dois trechos conferidos), e
--      get_oracle_affinity() passa a chamá-la: a resposta é a mesma.
--   2. get_oracle_tints(uuid): só a prateleira que cada oráculo veste, de
--      alguém cujo conteúdo quem pergunta pode ver (can_view_user_content, a
--      mesma porta do estúdio). O site só pede quando o estúdio tem bichinho.
--      Fica fora de get_persona_world de propósito: a conta lê as notas de
--      todo mundo (o gosto geral desempata) e leva alguns décimos de segundo;
--      o estúdio abre a cada visita à home.
--   3. get_persona_world ganha o campo card_style (o conjunto de cartas do
--      dono). Só acrescenta: o aplicativo antigo ignora o campo.
--
-- Nada é apagado e nenhuma resposta existente muda de formato.

create or replace function pg_temp.swap_n(p_def text, p_old text, p_new text, p_times integer, p_label text)
returns text
language plpgsql
as $f$
begin
  if (length(p_def) - length(replace(p_def, p_old, ''))) / length(p_old) <> p_times then
    raise exception '%: o trecho não aparece % vez(es)', p_label, p_times;
  end if;
  return replace(p_def, p_old, p_new);
end;
$f$;

do $do$
declare
  v_def text;
begin
  if to_regprocedure('public.oracle_affinity_of(uuid)') is not null then
    raise exception 'oracle_affinity_of: já existe (a migração já foi aplicada)';
  end if;

  -- 1. a regra, para qualquer pessoa (interna: ninguém de fora chama)
  v_def := pg_get_functiondef('public.get_oracle_affinity()'::regprocedure);
  v_def := pg_temp.swap_n(v_def, 'FUNCTION public.get_oracle_affinity()', 'FUNCTION public.oracle_affinity_of(p_uid uuid)', 1, 'oracle_affinity_of nome');
  v_def := pg_temp.swap_n(v_def, 'v_uid uuid := auth.uid();', 'v_uid uuid := p_uid;', 1, 'oracle_affinity_of uid');
  execute v_def;
  execute 'revoke all on function public.oracle_affinity_of(uuid) from public, anon, authenticated';
  execute 'grant execute on function public.oracle_affinity_of(uuid) to service_role';

  -- a de sempre vira uma chamada (mesma assinatura, mesmas permissões)
  execute $w$
    create or replace function public.get_oracle_affinity()
    returns jsonb
    language plpgsql
    stable security definer
    set search_path to 'public', 'pg_temp'
    as $f$
    begin
      -- 30/11/2026: a regra mora em oracle_affinity_of (a mesma para a
      -- Biblioteca dos Oráculos e para os bichinhos do estúdio). Sem sessão,
      -- é ela que recusa (not_authenticated), como antes.
      return public.oracle_affinity_of(auth.uid());
    end;
    $f$
  $w$;

  -- 2. a prateleira que cada oráculo de alguém veste
  execute $w$
    create or replace function public.get_oracle_tints(p_user_id uuid)
    returns jsonb
    language plpgsql
    stable security definer
    set search_path to 'public', 'pg_temp'
    as $f$
    declare
      v_oracles jsonb;
    begin
      if auth.uid() is null or p_user_id is null then
        return null;
      end if;
      if not exists (select 1 from public.profiles p where p.id = p_user_id) or not public.can_view_user_content(p_user_id) then
        return null;
      end if;
      v_oracles := public.oracle_affinity_of(p_user_id) -> 'oracles';
      return jsonb_build_object(
        'v', 1,
        'bogart', v_oracles -> 'bogart' -> 'order' ->> 0,
        'fincher', v_oracles -> 'fincher' -> 'order' ->> 0,
        'cypher', v_oracles -> 'cypher' -> 'order' ->> 0
      );
    end;
    $f$
  $w$;
  execute 'revoke all on function public.get_oracle_tints(uuid) from public, anon';
  execute 'grant execute on function public.get_oracle_tints(uuid) to authenticated, service_role';

  -- 3. o conjunto de cartas do dono, junto com a cena
  v_def := pg_get_functiondef('public.get_persona_world(uuid)'::regprocedure);
  if position('card_style' in v_def) > 0 then
    raise exception 'get_persona_world: o campo card_style já está lá';
  end if;
  v_def := pg_temp.swap_n(v_def,
$s$    'persona', get_user_persona(p_user_id),
$s$,
$s$    'persona', get_user_persona(p_user_id),
    -- 30/11/2026: o conjunto de cartas do dono (profiles.card_style: default,
    -- yugioh = Verão, horror = Bloody Mary). A mesa de pôquer do estúdio veste
    -- o conjunto.
    'card_style', (select p.card_style from profiles p where p.id = p_user_id),
$s$, 1, 'get_persona_world card_style');
  execute v_def;
end;
$do$;
