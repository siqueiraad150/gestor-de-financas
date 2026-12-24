-- =============================================================================
-- Proteções gerais do schema public (valem para TODAS as tabelas, atuais e futuras).
-- Formato e execução: ver 001_workspaces.sql  ·  npm run db:test
-- =============================================================================
do $test$
declare
  out text[] := '{}';
begin
  create extension if not exists pgtap with schema extensions;
  perform set_config('search_path', 'public, extensions', true);

  out := out || plan(5);

  -- 1: nenhuma tabela do schema public sem RLS
  out := out || is_empty(
    $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
    'todas as tabelas do schema public têm RLS ativo'
  );

  -- 2: anon sem nenhum privilégio em tabelas do public
  out := out || is_empty(
    $$ select table_name, privilege_type from information_schema.role_table_grants
       where table_schema = 'public' and grantee = 'anon' $$,
    'anon não tem privilégios em nenhuma tabela do schema public'
  );

  -- 3: anon não executa funções do public (exceto as que forem explicitamente públicas no futuro)
  out := out || is_empty(
    $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') $$,
    'anon não executa nenhuma função do schema public'
  );

  -- 4: função interna do Supabase não exposta a usuários logados
  out := out || ok(
    to_regprocedure('public.rls_auto_enable()') is null
      or not has_function_privilege('authenticated', 'public.rls_auto_enable()', 'execute'),
    'rls_auto_enable não é executável por authenticated'
  );

  -- 5: rede de proteção continua funcionando: tabela nova nasce com RLS
  --    (só se a opção automática existir no projeto; senão, a verificação 1 cobre)
  create table public.__teste_rls_automatico (id int);
  out := out || ok(
    to_regprocedure('public.rls_auto_enable()') is null
      or (select relrowsecurity from pg_class where oid = 'public.__teste_rls_automatico'::regclass),
    'tabela criada sem RLS explícito recebe RLS automaticamente'
  );

  out := out || array(select * from finish());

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
