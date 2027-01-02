-- =============================================================================
-- LGPD: exclusão da própria conta
--
-- delete_my_account() apaga, de vez, os ambientes de que o usuário é DONO (com
-- todas as movimentações, contas, documentos, notas etc., via on delete cascade),
-- a participação em ambientes de outras pessoas e o próprio usuário (auth.users →
-- profiles em cascata).
--
-- Arquivos: o app apaga antes os arquivos do bucket pela Storage API (apagar
-- linha de storage.objects por SQL deixaria o arquivo físico órfão). Se ainda
-- houver arquivo nos ambientes do usuário, a função recusa (55000) e nada muda.
--
-- Confirmação: o app exige digitar EXCLUIR; a função exige o mesmo texto.
-- =============================================================================

-- Ao apagar o ambiente inteiro, o histórico do documento não é gravado
-- (o ambiente e o próprio audit_log somem junto).
create or replace function private.write_document_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.documents := case when tg_op = 'DELETE' then old else new end;
  v_meta jsonb := jsonb_build_object(
    'name', v_row.name, 'kind', v_row.kind, 'document_on', v_row.document_on,
    'transaction_id', v_row.transaction_id, 'mime_type', v_row.mime_type, 'size_bytes', v_row.size_bytes
  );
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.workspaces w where w.id = v_row.workspace_id) then
    return null;
  end if;
  insert into public.audit_log (workspace_id, entity, entity_id, action, actor_id, old_data, new_data)
  values (
    v_row.workspace_id, 'document', v_row.id, lower(tg_op), (select auth.uid()),
    case when tg_op = 'INSERT' then null else
      jsonb_build_object('name', old.name, 'kind', old.kind, 'document_on', old.document_on,
        'transaction_id', old.transaction_id, 'mime_type', old.mime_type, 'size_bytes', old.size_bytes) end,
    case when tg_op = 'DELETE' then null else v_meta end
  );
  return null;
end;
$$;

create function public.delete_my_account(p_confirmation text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Entre na sua conta para excluí-la.' using errcode = '42501';
  end if;
  if p_confirmation is distinct from 'EXCLUIR' then
    raise exception 'Digite EXCLUIR para confirmar.' using errcode = '22023';
  end if;
  if exists (
    select 1 from storage.objects o
    join public.workspaces w on w.id::text = split_part(o.name, '/', 1)
    where o.bucket_id = 'documents' and w.owner_id = v_user
  ) then
    raise exception 'Ainda há arquivos guardados. Tente de novo para apagá-los primeiro.' using errcode = '55000';
  end if;

  delete from public.workspaces w where w.owner_id = v_user;
  delete from auth.users u where u.id = v_user;
end;
$$;

revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;

-- ROLLBACK: drop function if exists public.delete_my_account(text);
--           e restaurar private.write_document_audit_log de 20261226160000_documents.sql.
