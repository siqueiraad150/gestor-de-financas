-- =============================================================================
-- Documentos (Fase 3) — regras aprovadas em 2026-12-25:
--   1. Arquivos num bucket PRIVADO ("documents"): PDF, JPG, PNG e WEBP, até 10 MB cada.
--      O próprio Storage recusa tipo/tamanho fora disso (não só a interface).
--   2. Caminho: <workspace_id>/<uuid>.<ext>. Ler: membros do ambiente. Enviar/excluir: owner/editor.
--      Abrir/baixar só com URL assinada de 60 segundos (gerada pela aplicação).
--   3. Cada arquivo tem uma linha em public.documents (nome, tipo, data, vínculo opcional com
--      uma movimentação do mesmo ambiente). Tamanho e tipo vêm dos metadados do Storage, não
--      do navegador.
--   4. Excluir apaga de vez (arquivo e linha) e o histórico guarda só nome, tipo, tamanho,
--      quem excluiu e quando (LGPD).
--   Limitação: o Storage confere o tipo declarado no envio; o conteúdo do arquivo não é inspecionado.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents', 'documents', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- uuid do 1º segmento do caminho, ou null (caminho fora do padrão nunca passa nas políticas).
create function private.storage_workspace_id(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return (storage.foldername(p_name))[1]::uuid;
exception when others then
  return null;
end;
$$;

revoke all on function private.storage_workspace_id(text) from public;
grant execute on function private.storage_workspace_id(text) to authenticated;

create policy "documents_objects_select_member"
  on storage.objects for select to authenticated
  using (bucket_id = 'documents' and private.is_workspace_member(private.storage_workspace_id(name)));
create policy "documents_objects_insert_editor"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documents'
    and private.has_workspace_role(private.storage_workspace_id(name), array['owner', 'editor']::public.workspace_role[])
  );
create policy "documents_objects_delete_editor"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'documents'
    and private.has_workspace_role(private.storage_workspace_id(name), array['owner', 'editor']::public.workspace_role[])
  );
-- Sem política de update: arquivo enviado não é substituído (envia-se outro).

-- -----------------------------------------------------------------------------
-- Tabela
-- -----------------------------------------------------------------------------
create type public.document_kind as enum ('receipt', 'invoice', 'contract', 'other');

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  kind public.document_kind not null default 'other',
  document_on date not null check (document_on between '1900-01-01' and '9999-12-31'),
  transaction_id uuid references public.transactions (id),
  storage_path text not null unique,
  -- Gravados pelo banco a partir de storage.objects.
  mime_type text not null default '',
  size_bytes bigint not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.documents is 'Documentos enviados (arquivo no bucket privado "documents"). Excluir apaga de vez; o audit_log guarda só os metadados.';

create index documents_workspace_idx on public.documents (workspace_id, document_on);
create index documents_transaction_idx on public.documents (transaction_id) where transaction_id is not null;

alter table public.documents enable row level security;

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function private.set_updated_at();

create function private.validate_document()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_meta jsonb;
begin
  new.name := trim(new.name);

  if new.transaction_id is not null and not exists (
    select 1 from public.transactions t
    where t.id = new.transaction_id and t.workspace_id = new.workspace_id
  ) then
    raise exception 'A movimentação escolhida não pertence a este ambiente.' using errcode = '22023';
  end if;

  if tg_op = 'UPDATE' then
    return new;
  end if;

  if private.storage_workspace_id(new.storage_path) is distinct from new.workspace_id then
    raise exception 'Arquivo fora da pasta deste ambiente.' using errcode = '22023';
  end if;

  select o.metadata into v_meta
  from storage.objects o
  where o.bucket_id = 'documents' and o.name = new.storage_path;
  if v_meta is null then
    raise exception 'O arquivo não foi encontrado. Envie de novo.' using errcode = '22023';
  end if;

  new.mime_type := coalesce(v_meta ->> 'mimetype', '');
  new.size_bytes := coalesce((v_meta ->> 'size')::bigint, 0);
  new.created_by := (select auth.uid());
  return new;
end;
$$;

create trigger documents_validate
  before insert or update on public.documents
  for each row execute function private.validate_document();

-- -----------------------------------------------------------------------------
-- Histórico: documentos entram no audit_log, inclusive a exclusão (só metadados)
-- -----------------------------------------------------------------------------
alter table public.audit_log drop constraint audit_log_entity_check;
alter table public.audit_log add constraint audit_log_entity_check
  check (entity in ('transaction', 'account', 'recurrence', 'budget', 'goal', 'goal_contribution', 'document'));
alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check
  check (action in ('insert', 'update', 'cancel', 'archive', 'unarchive', 'delete'));

create function private.write_document_audit_log()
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

create trigger documents_audit
  after insert or update or delete on public.documents
  for each row execute function private.write_document_audit_log();

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
revoke all on function private.validate_document() from public;
revoke all on function private.write_document_audit_log() from public;

revoke all on public.documents from anon, authenticated;
grant select, delete on public.documents to authenticated;
grant insert (id, workspace_id, name, kind, document_on, transaction_id, storage_path) on public.documents to authenticated;
grant update (name, kind, document_on, transaction_id) on public.documents to authenticated;
grant all on public.documents to service_role;

create policy "documents_select_member"
  on public.documents for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy "documents_insert_editor"
  on public.documents for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));
create policy "documents_update_editor"
  on public.documents for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]))
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));
create policy "documents_delete_editor"
  on public.documents for delete to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));

-- =============================================================================
-- ROLLBACK (manual; apagar os arquivos pelo painel/Storage API antes de remover o bucket)
-- -----------------------------------------------------------------------------
-- drop table if exists public.documents;
-- drop type if exists public.document_kind;
-- drop function if exists private.validate_document();
-- drop function if exists private.write_document_audit_log();
-- drop policy if exists "documents_objects_select_member" on storage.objects;
-- drop policy if exists "documents_objects_insert_editor" on storage.objects;
-- drop policy if exists "documents_objects_delete_editor" on storage.objects;
-- drop function if exists private.storage_workspace_id(text);
-- delete from storage.buckets where id = 'documents';  (só com o bucket vazio)
-- delete from public.audit_log where entity = 'document';
-- (restaurar os checks de audit_log de 20261226140000_goals_plan.sql)
-- =============================================================================
