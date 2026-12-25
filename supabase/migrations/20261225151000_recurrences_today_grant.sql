-- O trigger private.validate_recurrence roda como o usuário logado e chama
-- private.workspace_today. A função só lê workspaces (com RLS: fora do ambiente, null).
grant execute on function private.workspace_today(uuid) to authenticated;

-- ROLLBACK: revoke execute on function private.workspace_today(uuid) from authenticated;
