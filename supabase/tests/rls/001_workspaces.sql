-- =============================================================================
-- Testes de isolamento: perfis, ambientes e membros (27 verificações).
--
-- Formato: um bloco DO que termina SEMPRE com um erro proposital (TAP-BEGIN...TAP-END).
-- O erro desfaz tudo (rollback garantido) e carrega o relatório TAP na mensagem.
-- Executar SOMENTE no projeto DEV:  npm run db:test
-- =============================================================================
do $test$
declare
  out text[] := '{}';
begin
  create extension if not exists pgtap with schema extensions;
  perform set_config('search_path', 'public, extensions', true);

  out := out || plan(27);

-- -----------------------------------------------------------------------------
-- Preparação: dois usuários de teste (A e B)
-- -----------------------------------------------------------------------------
  insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'usuario-a@teste.invalid', 'authenticated', 'authenticated', '{"full_name":"Usuária A"}'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'usuario-b@teste.invalid', 'authenticated', 'authenticated', '{"full_name":"  "}');

-- 1–2: perfil criado automaticamente no cadastro
  out := out || results_eq(
  $$ select full_name from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  $$ values ('Usuária A'::text) $$,
  'cadastro cria o perfil com o nome informado'
);
  out := out || results_eq(
  $$ select full_name from public.profiles where id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  $$ values (null::text) $$,
  'nome em branco vira null no perfil'
);

-- -----------------------------------------------------------------------------
-- Usuário A
-- -----------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

-- 3–6
  out := out || lives_ok(
  $$ select public.create_workspace('personal', '  Pessoal  ') $$,
  'A cria ambiente Pessoal'
);
  out := out || throws_ok(
  $$ select public.create_workspace('mei', 'X', 'Fuso/Inventado') $$,
  '22023', null,
  'fuso horário inválido é rejeitado (antes de A ter um MEI)'
);
  out := out || lives_ok(
  $$ select public.create_workspace('mei', 'Meu MEI') $$,
  'A cria ambiente MEI'
);
  out := out || throws_ok(
  $$ select public.create_workspace('personal', 'Outro pessoal') $$,
  '23505', null,
  'A não pode criar um segundo ambiente Pessoal'
);

-- 7–8
  out := out || results_eq(
  $$ select name, time_zone from public.workspaces where kind = 'personal' $$,
  $$ values ('Pessoal'::text, 'America/Sao_Paulo'::text) $$,
  'nome é normalizado (trim) e fuso padrão é São Paulo'
);
  out := out || results_eq(
  $$ select count(*)::int from public.workspace_members where role = 'owner' $$,
  $$ values (2) $$,
  'A é owner dos dois ambientes que criou'
);

-- -----------------------------------------------------------------------------
-- Usuário B: tentativas de acesso cruzado
-- -----------------------------------------------------------------------------
  perform set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);

-- 9
  out := out || lives_ok(
  $$ select public.create_workspace('personal', 'Pessoal de B') $$,
  'B cria seu próprio ambiente Pessoal (tipos são por usuário)'
);

-- 10–13: leitura
  out := out || results_eq(
  $$ select count(*)::int from public.workspaces $$,
  $$ values (1) $$,
  'B enxerga somente o próprio ambiente'
);
  out := out || is_empty(
  $$ select 1 from public.workspaces where owner_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'B não lê ambientes de A nem filtrando pelo dono'
);
  out := out || is_empty(
  $$ select 1 from public.workspace_members where user_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'B não lê vínculos de A'
);
  out := out || results_eq(
  $$ select count(*)::int from public.profiles $$,
  $$ values (1) $$,
  'B enxerga somente o próprio perfil'
);

-- 14–15: alteração de dados de A (RLS filtra: 0 linhas afetadas, sem erro)
  out := out || lives_ok(
  $$ update public.workspaces set name = 'invadido' where owner_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'update de B nos ambientes de A não gera erro (mas não afeta linhas)'
);
  out := out || lives_ok(
  $$ update public.profiles set full_name = 'invadido' where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'update de B no perfil de A não gera erro (mas não afeta linhas)'
);

-- 16–21: operações proibidas por privilégio
  out := out || throws_ok(
  $$ insert into public.workspaces (kind, name, owner_id)
     values ('mei', 'falso', 'aaaaaaaa-0000-4000-8000-000000000001') $$,
  '42501', null,
  'B não insere ambientes diretamente (só via create_workspace)'
);
  out := out || throws_ok(
  $$ insert into public.workspace_members (workspace_id, user_id, role)
     select id, 'bbbbbbbb-0000-4000-8000-000000000002', 'owner' from public.workspaces limit 1 $$,
  '42501', null,
  'B não se adiciona como membro de nenhum ambiente'
);
  out := out || throws_ok(
  $$ update public.workspaces set owner_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  '42501', null,
  'B não altera o dono de um ambiente'
);
  out := out || throws_ok(
  $$ update public.workspaces set kind = 'mei' $$,
  '42501', null,
  'B não altera o tipo de um ambiente'
);
  out := out || throws_ok(
  $$ delete from public.workspaces $$,
  '42501', null,
  'B não apaga ambientes (exclusão física bloqueada)'
);
  out := out || throws_ok(
  $$ delete from public.workspace_members $$,
  '42501', null,
  'B não remove vínculos'
);

-- 22: B pode renomear o próprio ambiente
  out := out || lives_ok(
  $$ update public.workspaces set name = 'Casa' where owner_id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  'B renomeia o próprio ambiente'
);

-- -----------------------------------------------------------------------------
-- Visitante não autenticado (anon)
-- -----------------------------------------------------------------------------
  reset role;
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);

-- 23–24
  out := out || throws_ok(
  $$ select 1 from public.workspaces $$,
  '42501', null,
  'anon não lê ambientes'
);
  out := out || throws_ok(
  $$ select public.create_workspace('personal', 'anon') $$,
  '42501', null,
  'anon não cria ambientes'
);

-- -----------------------------------------------------------------------------
-- Verificação final como administrador: dados de A intactos
-- -----------------------------------------------------------------------------
  reset role;

-- 25–27
  out := out || results_eq(
  $$ select name from public.workspaces
     where owner_id = 'aaaaaaaa-0000-4000-8000-000000000001' order by kind $$,
  $$ values ('Pessoal'::text), ('Meu MEI'::text) $$,
  'ambientes de A não foram alterados por B'
);
  out := out || results_eq(
  $$ select full_name from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  $$ values ('Usuária A'::text) $$,
  'perfil de A não foi alterado por B'
);
  out := out || results_eq(
  $$ select name from public.workspaces where owner_id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  $$ values ('Casa'::text) $$,
  'renomeação legítima de B foi aplicada'
);

  out := out || array(select * from finish());

  -- Relatório compacto (a API trunca mensagens longas): plano, nº de aprovados e só as falhas.
  raise exception using
    message = 'TAP-BEGIN' || chr(10)
      || array_to_string(
           array(select l from unnest(out) as l where l ~ '^(1\.\.|not ok|#)'), chr(10)
         ) || chr(10)
      || 'TAP-OK ' || (select count(*) from unnest(out) as l where l ~ '^ok ')::text || chr(10)
      || 'TAP-END',
    errcode = 'P0001';
end
$test$;
