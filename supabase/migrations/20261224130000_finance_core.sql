-- =============================================================================
-- Fase 2 — Financeiro básico: contas, categorias, movimentações e histórico.
--
-- Modelo:
--   accounts        contas e carteiras do ambiente; saldo inicial em centavos.
--   categories      categorias de receita/despesa; padrões criados com o ambiente.
--   transactions    receitas, despesas e transferências (valor sempre positivo, em centavos).
--   audit_log       histórico automático de criação/alteração/cancelamento.
--   account_balances (view) saldo atual (só pagos) e previsto (pagos + pendentes).
--
-- Regras financeiras garantidas pelo banco:
--   - Dinheiro é bigint em centavos; valor da movimentação > 0 (a direção vem do tipo).
--   - Transferência não tem categoria e não é receita nem despesa; origem ≠ destino.
--   - Status: pending (sem data de pagamento), paid (com data), canceled (sai dos totais).
--   - Cancelada não pode ser alterada; não existe exclusão (sem privilégio de DELETE).
--   - Conta e categoria precisam ser do MESMO ambiente (FKs compostas com workspace_id).
--   - Categoria precisa ser do mesmo tipo da movimentação (receita/despesa).
--   - Conta/categoria arquivada não recebe novas movimentações.
--
-- Segurança:
--   - RLS em todas as tabelas: membros leem; owner/editor escrevem; viewer só lê.
--   - Privilégios por coluna: workspace_id, tipo e autor não podem ser alterados.
--   - audit_log é gravado apenas por trigger (security definer); usuários só leem.
--
-- Rollback: ver bloco comentado ao final do arquivo.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.account_kind as enum ('checking', 'savings', 'cash', 'digital_wallet', 'other');
create type public.category_kind as enum ('income', 'expense');
create type public.transaction_type as enum ('income', 'expense', 'transfer');
create type public.transaction_status as enum ('pending', 'paid', 'canceled');

comment on type public.account_kind is 'Conta corrente, poupança, dinheiro, carteira digital ou outra.';
comment on type public.transaction_status is 'pending = não pago/recebido; paid = pago/recebido; canceled = fora dos totais, mantido no histórico.';

-- -----------------------------------------------------------------------------
-- accounts
-- -----------------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind public.account_kind not null default 'checking',
  -- Pode ser negativo (ex.: conta que já começa no cheque especial). Limite: R$ 100 bilhões.
  initial_balance_cents bigint not null default 0
    check (initial_balance_cents between -10000000000000 and 10000000000000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Alvo das FKs compostas: garante que movimentações usem contas do mesmo ambiente.
  constraint accounts_workspace_id_id_key unique (workspace_id, id)
);

comment on table public.accounts is 'Contas e carteiras de um ambiente. Arquivadas em vez de excluídas.';

create unique index accounts_unique_active_name
  on public.accounts (workspace_id, lower(name))
  where archived_at is null;

alter table public.accounts enable row level security;

create trigger accounts_set_updated_at
  before update on public.accounts
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- categories
-- -----------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind public.category_kind not null,
  name text not null check (char_length(name) between 1 and 60),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_workspace_id_id_key unique (workspace_id, id)
);

comment on table public.categories is 'Categorias de receita/despesa por ambiente. Arquivadas em vez de excluídas.';

create unique index categories_unique_active_name
  on public.categories (workspace_id, kind, lower(name))
  where archived_at is null;

alter table public.categories enable row level security;

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function private.set_updated_at();

-- Normaliza nomes (contas e categorias).
create function private.trim_name()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := trim(new.name);
  return new;
end;
$$;

create trigger accounts_trim_name
  before insert or update of name on public.accounts
  for each row execute function private.trim_name();

create trigger categories_trim_name
  before insert or update of name on public.categories
  for each row execute function private.trim_name();

-- -----------------------------------------------------------------------------
-- Categorias padrão (criadas junto com o ambiente)
-- -----------------------------------------------------------------------------
create function private.seed_default_categories(p_workspace_id uuid, p_kind public.workspace_kind)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.categories (workspace_id, kind, name)
  select p_workspace_id, d.kind::public.category_kind, d.name
  from (
    values
      ('personal', 'income', 'Salário'),
      ('personal', 'income', 'Outras receitas'),
      ('personal', 'expense', 'Moradia'),
      ('personal', 'expense', 'Alimentação'),
      ('personal', 'expense', 'Transporte'),
      ('personal', 'expense', 'Saúde'),
      ('personal', 'expense', 'Educação'),
      ('personal', 'expense', 'Lazer'),
      ('personal', 'expense', 'Compras'),
      ('personal', 'expense', 'Contas e serviços'),
      ('personal', 'expense', 'Outras despesas'),
      ('mei', 'income', 'Venda de produtos'),
      ('mei', 'income', 'Prestação de serviços'),
      ('mei', 'income', 'Outras receitas'),
      ('mei', 'expense', 'Fornecedores e materiais'),
      ('mei', 'expense', 'Impostos e taxas'),
      ('mei', 'expense', 'Aluguel e estrutura'),
      ('mei', 'expense', 'Marketing'),
      ('mei', 'expense', 'Outras despesas')
  ) as d (workspace_kind, kind, name)
  where d.workspace_kind = p_kind::text;
$$;

create function private.handle_new_workspace()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.seed_default_categories(new.id, new.kind);
  return new;
end;
$$;

create trigger workspaces_seed_categories
  after insert on public.workspaces
  for each row execute function private.handle_new_workspace();

-- Ambientes que já existem recebem as categorias padrão.
select private.seed_default_categories(w.id, w.kind)
from public.workspaces w
where not exists (select 1 from public.categories c where c.workspace_id = w.id);

-- -----------------------------------------------------------------------------
-- transactions
-- -----------------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  type public.transaction_type not null,
  status public.transaction_status not null default 'pending',
  description text not null check (char_length(description) between 1 and 140),
  -- Sempre positivo; receita soma, despesa subtrai, transferência move entre contas.
  amount_cents bigint not null check (amount_cents between 1 and 10000000000000),
  -- Receita: conta que recebe. Despesa: conta que paga. Transferência: conta de origem.
  account_id uuid not null,
  -- Somente transferência: conta de destino.
  destination_account_id uuid,
  -- Obrigatória em receita/despesa; proibida em transferência.
  category_id uuid,
  -- Data do lançamento (competência).
  occurred_on date not null check (occurred_on between '1900-01-01' and '9999-12-31'),
  -- Vencimento (opcional).
  due_on date check (due_on between '1900-01-01' and '9999-12-31'),
  -- Data em que foi pago/recebido. Totais do mês usam esta data (regime de caixa).
  paid_on date check (paid_on between '1900-01-01' and '9999-12-31'),
  notes text check (notes is null or char_length(notes) <= 1000),
  canceled_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint transactions_account_fk
    foreign key (workspace_id, account_id) references public.accounts (workspace_id, id),
  constraint transactions_destination_account_fk
    foreign key (workspace_id, destination_account_id) references public.accounts (workspace_id, id),
  constraint transactions_category_fk
    foreign key (workspace_id, category_id) references public.categories (workspace_id, id),

  constraint transactions_transfer_shape check (
    (type = 'transfer'
      and destination_account_id is not null
      and destination_account_id <> account_id
      and category_id is null)
    or
    (type <> 'transfer'
      and destination_account_id is null
      and category_id is not null)
  ),
  constraint transactions_status_paid_on check (
    (status = 'paid' and paid_on is not null)
    or (status = 'pending' and paid_on is null)
    or status = 'canceled'
  ),
  constraint transactions_canceled_at check ((status = 'canceled') = (canceled_at is not null))
);

comment on table public.transactions is 'Movimentações financeiras. Nunca excluídas: canceladas saem dos totais e ficam no histórico.';

create index transactions_account_idx on public.transactions (workspace_id, account_id);
create index transactions_destination_account_idx on public.transactions (workspace_id, destination_account_id)
  where destination_account_id is not null;
create index transactions_category_idx on public.transactions (workspace_id, category_id)
  where category_id is not null;
create index transactions_paid_on_idx on public.transactions (workspace_id, paid_on)
  where status = 'paid';
create index transactions_pending_due_idx on public.transactions (workspace_id, due_on)
  where status = 'pending';
create index transactions_occurred_on_idx on public.transactions (workspace_id, occurred_on);

alter table public.transactions enable row level security;

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function private.set_updated_at();

-- Regras que dependem de outras tabelas ou do estado anterior.
create function private.validate_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_category public.categories;
begin
  if tg_op = 'UPDATE' and old.status = 'canceled' then
    raise exception 'Movimentação cancelada não pode ser alterada.' using errcode = '55000';
  end if;

  new.description := trim(new.description);

  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
  end if;

  -- Data de cancelamento controlada pelo banco.
  if new.status = 'canceled' and (tg_op = 'INSERT' or old.status <> 'canceled') then
    new.canceled_at := now();
  end if;

  -- Categoria: mesmo tipo da movimentação e ativa (ao escolher/trocar).
  -- Transferência com categoria é barrada pela constraint transactions_transfer_shape.
  if new.category_id is not null and new.type <> 'transfer' then
    select * into v_category from public.categories c where c.id = new.category_id;
    if v_category.kind::text <> new.type::text then
      raise exception 'A categoria escolhida não é do tipo desta movimentação.' using errcode = '22023';
    end if;
    if v_category.archived_at is not null
       and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id) then
      raise exception 'A categoria escolhida está arquivada.' using errcode = '22023';
    end if;
  end if;

  -- Contas ativas (ao escolher/trocar).
  if exists (
    select 1 from public.accounts a
    where a.archived_at is not null
      and (
        (a.id = new.account_id
          and (tg_op = 'INSERT' or new.account_id is distinct from old.account_id))
        or (a.id = new.destination_account_id
          and (tg_op = 'INSERT' or new.destination_account_id is distinct from old.destination_account_id))
      )
  ) then
    raise exception 'A conta escolhida está arquivada.' using errcode = '22023';
  end if;

  return new;
end;
$$;

create trigger transactions_validate
  before insert or update on public.transactions
  for each row execute function private.validate_transaction();

-- -----------------------------------------------------------------------------
-- audit_log
-- -----------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  entity text not null check (entity in ('transaction', 'account')),
  entity_id uuid not null,
  action text not null check (action in ('insert', 'update', 'cancel', 'archive', 'unarchive')),
  -- Sem FK: o histórico permanece mesmo se o usuário deixar de existir.
  actor_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

comment on table public.audit_log is 'Histórico de alterações (antes/depois). Gravado só por trigger; usuários apenas leem.';

create index audit_log_entity_idx on public.audit_log (workspace_id, entity, entity_id, created_at);

alter table public.audit_log enable row level security;

create function private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity text := case tg_table_name when 'transactions' then 'transaction' else 'account' end;
  v_action text;
  v_old jsonb;
  v_new jsonb := to_jsonb(new);
begin
  if tg_op = 'INSERT' then
    v_action := 'insert';
  else
    v_old := to_jsonb(old);
    -- Ignora atualizações sem mudança real.
    if (v_old - 'updated_at') = (v_new - 'updated_at') then
      return null;
    end if;

    -- Campos lidos via jsonb: a mesma função atende tabelas com colunas diferentes.
    if v_entity = 'transaction' and (v_new ->> 'status') = 'canceled' and (v_old ->> 'status') <> 'canceled' then
      v_action := 'cancel';
    elsif v_entity = 'account' and (v_old ->> 'archived_at') is null and (v_new ->> 'archived_at') is not null then
      v_action := 'archive';
    elsif v_entity = 'account' and (v_old ->> 'archived_at') is not null and (v_new ->> 'archived_at') is null then
      v_action := 'unarchive';
    else
      v_action := 'update';
    end if;
  end if;

  insert into public.audit_log (workspace_id, entity, entity_id, action, actor_id, old_data, new_data)
  values (new.workspace_id, v_entity, new.id, v_action, (select auth.uid()), v_old, v_new);

  return null;
end;
$$;

create trigger transactions_audit
  after insert or update on public.transactions
  for each row execute function private.write_audit_log();

create trigger accounts_audit
  after insert or update on public.accounts
  for each row execute function private.write_audit_log();

-- -----------------------------------------------------------------------------
-- Saldos (view com security_invoker: respeita o RLS de quem consulta)
-- -----------------------------------------------------------------------------
create view public.account_balances
with (security_invoker = true)
as
select
  a.id as account_id,
  a.workspace_id,
  -- Saldo atual: só o que foi efetivamente pago/recebido.
  (a.initial_balance_cents
    + coalesce(sum(m.delta) filter (where m.status = 'paid'), 0))::bigint as current_balance_cents,
  -- Saldo previsto: inclui pendentes (a receber/a pagar).
  (a.initial_balance_cents + coalesce(sum(m.delta), 0))::bigint as projected_balance_cents
from public.accounts a
left join lateral (
  select
    t.status,
    case t.type when 'income' then t.amount_cents else -t.amount_cents end as delta
  from public.transactions t
  where t.workspace_id = a.workspace_id
    and t.account_id = a.id
    and t.status <> 'canceled'
  union all
  select t.status, t.amount_cents
  from public.transactions t
  where t.workspace_id = a.workspace_id
    and t.destination_account_id = a.id
    and t.type = 'transfer'
    and t.status <> 'canceled'
) m on true
group by a.id;

comment on view public.account_balances is 'Saldo atual (pagos) e previsto (pagos + pendentes) por conta. Canceladas ficam de fora.';

-- -----------------------------------------------------------------------------
-- Funções: privilégios
-- -----------------------------------------------------------------------------
revoke all on function private.trim_name() from public;
revoke all on function private.seed_default_categories(uuid, public.workspace_kind) from public;
revoke all on function private.handle_new_workspace() from public;
revoke all on function private.validate_transaction() from public;
revoke all on function private.write_audit_log() from public;

-- -----------------------------------------------------------------------------
-- Privilégios de tabela (explícitos; nada para anon; sem DELETE)
-- -----------------------------------------------------------------------------
revoke all on public.accounts, public.categories, public.transactions, public.audit_log,
  public.account_balances from anon, authenticated;

grant select on public.accounts to authenticated;
grant insert (workspace_id, name, kind, initial_balance_cents) on public.accounts to authenticated;
grant update (name, kind, initial_balance_cents, archived_at) on public.accounts to authenticated;

grant select on public.categories to authenticated;
grant insert (workspace_id, kind, name) on public.categories to authenticated;
grant update (name, archived_at) on public.categories to authenticated;

grant select on public.transactions to authenticated;
grant insert (
  workspace_id, type, status, description, amount_cents, account_id, destination_account_id,
  category_id, occurred_on, due_on, paid_on, notes
) on public.transactions to authenticated;
grant update (
  status, description, amount_cents, account_id, destination_account_id,
  category_id, occurred_on, due_on, paid_on, notes
) on public.transactions to authenticated;

grant select on public.audit_log to authenticated;
grant select on public.account_balances to authenticated;

grant all on public.accounts, public.categories, public.transactions, public.audit_log to service_role;
grant select on public.account_balances to service_role;

-- -----------------------------------------------------------------------------
-- Políticas de RLS
-- -----------------------------------------------------------------------------
create policy "accounts_select_member"
  on public.accounts for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy "accounts_insert_editor"
  on public.accounts for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));
create policy "accounts_update_editor"
  on public.accounts for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]))
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));

create policy "categories_select_member"
  on public.categories for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy "categories_insert_editor"
  on public.categories for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));
create policy "categories_update_editor"
  on public.categories for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]))
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));

create policy "transactions_select_member"
  on public.transactions for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy "transactions_insert_editor"
  on public.transactions for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));
create policy "transactions_update_editor"
  on public.transactions for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]))
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));

create policy "audit_log_select_member"
  on public.audit_log for select to authenticated
  using (private.is_workspace_member(workspace_id));

-- =============================================================================
-- ROLLBACK (executar manualmente, somente se nenhum dado precisar ser preservado)
-- -----------------------------------------------------------------------------
-- drop view if exists public.account_balances;
-- drop table if exists public.audit_log;
-- drop table if exists public.transactions;
-- drop trigger if exists workspaces_seed_categories on public.workspaces;
-- drop table if exists public.categories;
-- drop table if exists public.accounts;
-- drop function if exists private.write_audit_log();
-- drop function if exists private.validate_transaction();
-- drop function if exists private.handle_new_workspace();
-- drop function if exists private.seed_default_categories(uuid, public.workspace_kind);
-- drop function if exists private.trim_name();
-- drop type if exists public.transaction_status;
-- drop type if exists public.transaction_type;
-- drop type if exists public.category_kind;
-- drop type if exists public.account_kind;
-- =============================================================================
