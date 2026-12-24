-- =============================================================================
-- Fundação: perfis, ambientes (workspaces) e membros — com RLS.
--
-- Modelo:
--   profiles           1 por usuário do Auth (criado automaticamente no cadastro).
--   workspaces         ambientes "personal" ou "mei"; no máximo 1 de cada tipo por dono.
--   workspace_members  quem acessa cada ambiente e com qual papel.
--
-- Segurança:
--   - RLS em todas as tabelas; sem acesso para `anon`.
--   - Privilégios concedidos explicitamente (o projeto não concede acesso automático).
--   - Criação de ambiente SOMENTE pela função `create_workspace`, que usa auth.uid():
--     o navegador não consegue escolher o dono nem se adicionar a ambientes de outros.
--   - Funções auxiliares ficam no schema `private`, que não é exposto pela API.
--
-- Rollback: ver bloco comentado ao final do arquivo.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;
-- Necessário para as políticas de RLS executarem as funções auxiliares.
grant usage on schema private to authenticated;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.workspace_kind as enum ('personal', 'mei');
create type public.workspace_role as enum ('owner', 'editor', 'viewer');

comment on type public.workspace_kind is 'Tipo de ambiente: personal (Pessoal) ou mei (MEI).';
comment on type public.workspace_role is 'Papel no ambiente. Por enquanto só owner é criado.';

-- -----------------------------------------------------------------------------
-- Utilitário: updated_at
-- -----------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or char_length(full_name) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Dados básicos do usuário. Criado automaticamente pelo cadastro no Auth.';

alter table public.profiles enable row level security;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Cria o perfil quando um usuário se cadastra.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- workspaces
-- -----------------------------------------------------------------------------
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  kind public.workspace_kind not null,
  name text not null check (char_length(name) between 1 and 80),
  -- restrict: excluir um usuário com ambientes exige processo explícito (dados financeiros, LGPD).
  owner_id uuid not null references public.profiles (id) on delete restrict,
  -- Fuso usado para calcular "hoje" (vencimentos) neste ambiente.
  time_zone text not null default 'America/Sao_Paulo',
  -- Exclusão lógica: ambientes não são apagados definitivamente pela aplicação.
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspaces_one_kind_per_owner unique (owner_id, kind)
);

comment on table public.workspaces is 'Ambientes financeiros independentes (Pessoal / MEI). Todo dado financeiro pertence a um workspace.';

alter table public.workspaces enable row level security;

create trigger workspaces_set_updated_at
  before update on public.workspaces
  for each row execute function private.set_updated_at();

-- Normaliza o nome e valida o fuso horário (IANA) em inserções e alterações.
create function private.validate_workspace()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := trim(new.name);
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
    raise exception 'Fuso horário inválido: %', new.time_zone using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger workspaces_validate
  before insert or update of name, time_zone on public.workspaces
  for each row execute function private.validate_workspace();

-- -----------------------------------------------------------------------------
-- workspace_members
-- -----------------------------------------------------------------------------
create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.workspace_role not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

comment on table public.workspace_members is 'Acesso de usuários a ambientes. Fonte de verdade para autorização (RLS).';

create index workspace_members_user_id_idx on public.workspace_members (user_id);

alter table public.workspace_members enable row level security;

-- -----------------------------------------------------------------------------
-- Funções auxiliares de autorização (security definer evita recursão de RLS)
-- -----------------------------------------------------------------------------
create function private.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = (select auth.uid())
  );
$$;

create function private.has_workspace_role(p_workspace_id uuid, p_roles public.workspace_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = (select auth.uid())
      and m.role = any (p_roles)
  );
$$;

revoke all on function private.set_updated_at() from public;
revoke all on function private.handle_new_user() from public;
revoke all on function private.validate_workspace() from public;
revoke all on function private.is_workspace_member(uuid) from public;
revoke all on function private.has_workspace_role(uuid, public.workspace_role[]) from public;
grant execute on function private.is_workspace_member(uuid) to authenticated;
grant execute on function private.has_workspace_role(uuid, public.workspace_role[]) to authenticated;

-- -----------------------------------------------------------------------------
-- Criação de ambiente (único caminho de escrita para workspaces/membros)
-- -----------------------------------------------------------------------------
create function public.create_workspace(
  p_kind public.workspace_kind,
  p_name text,
  p_time_zone text default 'America/Sao_Paulo'
)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_workspace public.workspaces;
begin
  if v_user_id is null then
    raise exception 'Autenticação necessária.' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.workspaces w where w.owner_id = v_user_id and w.kind = p_kind
  ) then
    raise exception 'Você já possui um ambiente deste tipo.' using errcode = '23505';
  end if;

  insert into public.workspaces (kind, name, owner_id, time_zone)
  values (p_kind, p_name, v_user_id, p_time_zone)
  returning * into v_workspace;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace.id, v_user_id, 'owner');

  return v_workspace;
end;
$$;

comment on function public.create_workspace is 'Cria um ambiente para o usuário autenticado e o registra como owner.';

revoke all on function public.create_workspace(public.workspace_kind, text, text) from public, anon;
grant execute on function public.create_workspace(public.workspace_kind, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Privilégios (explícitos; nada para anon)
-- -----------------------------------------------------------------------------
revoke all on public.profiles, public.workspaces, public.workspace_members from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

grant select on public.workspaces to authenticated;
grant update (name, time_zone) on public.workspaces to authenticated;

grant select on public.workspace_members to authenticated;

-- service_role (somente servidor) ignora RLS; mantém acesso para rotinas administrativas futuras.
grant all on public.profiles, public.workspaces, public.workspace_members to service_role;

-- -----------------------------------------------------------------------------
-- Políticas de RLS
-- -----------------------------------------------------------------------------
create policy "profiles_select_own"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "workspaces_select_member"
  on public.workspaces for select to authenticated
  using (private.is_workspace_member(id));

create policy "workspaces_update_owner"
  on public.workspaces for update to authenticated
  using (private.has_workspace_role(id, array['owner']::public.workspace_role[]))
  with check (private.has_workspace_role(id, array['owner']::public.workspace_role[]));

create policy "workspace_members_select_member"
  on public.workspace_members for select to authenticated
  using (private.is_workspace_member(workspace_id));

-- =============================================================================
-- ROLLBACK (executar manualmente, somente se nenhum dado precisar ser preservado)
-- -----------------------------------------------------------------------------
-- drop trigger if exists on_auth_user_created on auth.users;
-- drop function if exists public.create_workspace(public.workspace_kind, text, text);
-- drop table if exists public.workspace_members;
-- drop table if exists public.workspaces;
-- drop table if exists public.profiles;
-- drop function if exists private.has_workspace_role(uuid, public.workspace_role[]);
-- drop function if exists private.is_workspace_member(uuid);
-- drop function if exists private.validate_workspace();
-- drop function if exists private.handle_new_user();
-- drop function if exists private.set_updated_at();
-- drop type if exists public.workspace_role;
-- drop type if exists public.workspace_kind;
-- drop schema if exists private;
-- =============================================================================
