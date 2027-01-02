-- Quem não é membro do ambiente recebe "sem permissão" (42501), e não "só MEI" (22023):
-- a mensagem não revela nada sobre um ambiente que a pessoa não pode ver.
-- Rollback: recriar a função como em 20270101100000_mei_core.sql (sem o primeiro if).

create or replace function private.assert_mei_workspace(p_workspace_id uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.is_workspace_member(p_workspace_id) then
    raise exception 'Sem permissão neste ambiente.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.workspaces w where w.id = p_workspace_id and w.kind = 'mei') then
    raise exception 'Disponível apenas no ambiente MEI.' using errcode = '22023';
  end if;
end;
$$;
