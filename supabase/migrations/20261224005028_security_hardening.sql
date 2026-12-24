-- =============================================================================
-- Endurecimento de segurança (apontado pelo `supabase db advisors`).
--
-- public.rls_auto_enable() é criada pelo Supabase quando a opção
-- "Ativar RLS em novas tabelas automaticamente" é marcada. Ela é executada pelo
-- event trigger `ensure_rls` e não precisa ficar exposta via API (/rest/v1/rpc).
-- Revogar EXECUTE não afeta o event trigger (testado em supabase/tests/rls/002_hardening.sql).
--
-- Idempotente: só age se a função existir (projetos criados sem a opção não a têm).
-- Rollback: grant execute on function public.rls_auto_enable() to public;
-- =============================================================================
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
