-- =============================================================================
-- Planejamento: orçamento por categoria e metas (Fase 3) — regras aprovadas em 2026-12-25.
--
-- ORÇAMENTO
--   1. Limite mensal (centavos) por categoria de DESPESA.
--   2. Vale do mês em que foi definido em diante, até a próxima alteração: cada linha de
--      category_budgets é (categoria, mês de início). Meses anteriores mantêm o valor antigo.
--   3. limit_cents nulo = "sem limite a partir deste mês" (remover não apaga o histórico).
--   4. Gasto = despesas pagas pela data do pagamento (compra no cartão: data da compra);
--      pendentes aparecem à parte; transferências e canceladas não entram. O cálculo é feito
--      na aplicação (src/features/planning/budget.ts) sobre as movimentações do mês.
--   Exemplos (testados em supabase/tests/rls/008_planning.sql):
--     Alimentação R$ 800 a partir de dez/2026 → limite de jan/2027 = R$ 800.
--     Mudar para R$ 1.000 em fev/2027 → jan/2027 continua R$ 800; fev e mar = R$ 1.000.
--     Definir de novo no mesmo mês → atualiza a linha do mês (não duplica).
--
-- METAS
--   1. Nome, valor-alvo, prazo opcional (mês) e uma conta de dinheiro vinculada.
--   2. Progresso = saldo atual da conta (só pagos); guardar = transferir para a conta.
--   3. Uma conta pertence a no máximo uma meta ativa (nem concluída nem arquivada).
--   4. Cartão de crédito não pode ser a conta da meta.
--   5. Concluir/arquivar guarda a data; nada é apagado.
--   Exemplo: Viagem R$ 6.000 até dez/2027, conta com R$ 1.500 em dez/2026 →
--     faltam R$ 4.500 em 13 meses (contando o atual) → guardar R$ 346,16/mês (arredonda para cima).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Orçamento
-- -----------------------------------------------------------------------------
create table public.category_budgets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  category_id uuid not null,
  -- Primeiro dia do mês a partir do qual o limite vale.
  effective_from date not null check (
    effective_from = date_trunc('month', effective_from)::date
    and effective_from between '1900-01-01' and '9999-12-01'
  ),
  limit_cents bigint check (limit_cents is null or limit_cents between 1 and 10000000000000),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint category_budgets_category_fk
    foreign key (workspace_id, category_id) references public.categories (workspace_id, id),
  constraint category_budgets_month_key unique (category_id, effective_from)
);

comment on table public.category_budgets is 'Limites mensais por categoria de despesa. Cada linha vale do mês effective_from em diante, até a próxima linha da mesma categoria. limit_cents nulo = sem limite.';

create index category_budgets_workspace_idx on public.category_budgets (workspace_id, category_id, effective_from);

alter table public.category_budgets enable row level security;

create trigger category_budgets_set_updated_at
  before update on public.category_budgets
  for each row execute function private.set_updated_at();

create function private.validate_category_budget()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind public.category_kind;
begin
  select c.kind into v_kind
  from public.categories c
  where c.id = new.category_id and c.workspace_id = new.workspace_id;

  if v_kind is distinct from 'expense' then
    raise exception 'Orçamento só vale para categorias de despesa.' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
  end if;
  return new;
end;
$$;

create trigger category_budgets_validate
  before insert or update on public.category_budgets
  for each row execute function private.validate_category_budget();

-- Define (ou remove, com p_limit_cents nulo) o limite de uma categoria a partir de um mês.
create function public.set_category_budget(
  p_workspace_id uuid,
  p_category_id uuid,
  p_month date,
  p_limit_cents bigint
)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.category_budgets (workspace_id, category_id, effective_from, limit_cents)
  values (p_workspace_id, p_category_id, date_trunc('month', p_month)::date, p_limit_cents)
  on conflict (category_id, effective_from)
  do update set limit_cents = excluded.limit_cents
$$;

comment on function public.set_category_budget(uuid, uuid, date, bigint) is
  'Define o limite mensal da categoria a partir do mês informado (atualiza se já houver linha nesse mês). Nulo remove o limite desse mês em diante. Respeita RLS (security invoker).';

-- -----------------------------------------------------------------------------
-- Metas
-- -----------------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  target_cents bigint not null check (target_cents between 1 and 10000000000000),
  -- Prazo opcional: primeiro dia do mês.
  target_month date check (
    target_month is null
    or (target_month = date_trunc('month', target_month)::date
        and target_month between '1900-01-01' and '9999-12-01')
  ),
  account_id uuid not null,
  completed_at timestamptz,
  archived_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint goals_account_fk
    foreign key (workspace_id, account_id) references public.accounts (workspace_id, id)
);

comment on table public.goals is 'Metas de economia. Progresso = saldo atual da conta vinculada. Nunca excluídas: concluídas e arquivadas ficam no histórico.';

-- Regra 3: uma meta ativa por conta.
create unique index goals_one_active_per_account on public.goals (account_id)
  where completed_at is null and archived_at is null;
create index goals_workspace_idx on public.goals (workspace_id);

alter table public.goals enable row level security;

create trigger goals_set_updated_at
  before update on public.goals
  for each row execute function private.set_updated_at();

create function private.validate_goal()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_account public.accounts;
begin
  new.name := trim(new.name);

  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
    new.completed_at := null;
    new.archived_at := null;
  else
    -- Datas controladas pelo banco: marcar grava agora; manter preserva a original.
    if new.completed_at is not null then
      new.completed_at := coalesce(old.completed_at, now());
    end if;
    if new.archived_at is not null then
      new.archived_at := coalesce(old.archived_at, now());
    end if;
  end if;

  if tg_op = 'INSERT' or new.account_id is distinct from old.account_id then
    select * into v_account
    from public.accounts a
    where a.id = new.account_id and a.workspace_id = new.workspace_id;

    if v_account.id is null then
      raise exception 'A conta escolhida não pertence a este ambiente.' using errcode = '22023';
    end if;
    if v_account.kind = 'credit_card' then
      raise exception 'A meta precisa de uma conta de dinheiro, não de um cartão.' using errcode = '22023';
    end if;
    if v_account.archived_at is not null then
      raise exception 'A conta escolhida está arquivada.' using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

create trigger goals_validate
  before insert or update on public.goals
  for each row execute function private.validate_goal();

-- -----------------------------------------------------------------------------
-- Histórico: orçamentos e metas também entram no audit_log
-- -----------------------------------------------------------------------------
alter table public.audit_log drop constraint audit_log_entity_check;
alter table public.audit_log add constraint audit_log_entity_check
  check (entity in ('transaction', 'account', 'recurrence', 'budget', 'goal'));

create or replace function private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity text := case tg_table_name
    when 'transactions' then 'transaction'
    when 'recurrences' then 'recurrence'
    when 'category_budgets' then 'budget'
    when 'goals' then 'goal'
    else 'account'
  end;
  v_action text;
  v_old jsonb;
  v_new jsonb := to_jsonb(new);
begin
  if tg_op = 'INSERT' then
    v_action := 'insert';
  else
    v_old := to_jsonb(old);
    if (v_old - 'updated_at') = (v_new - 'updated_at') then
      return null;
    end if;

    if v_entity = 'transaction' and (v_new ->> 'status') = 'canceled' and (v_old ->> 'status') <> 'canceled' then
      v_action := 'cancel';
    elsif v_entity in ('account', 'goal') and (v_old ->> 'archived_at') is null and (v_new ->> 'archived_at') is not null then
      v_action := 'archive';
    elsif v_entity in ('account', 'goal') and (v_old ->> 'archived_at') is not null and (v_new ->> 'archived_at') is null then
      v_action := 'unarchive';
    elsif v_entity = 'recurrence' and (v_old ->> 'ended_at') is null and (v_new ->> 'ended_at') is not null then
      v_action := 'cancel';
    else
      v_action := 'update';
    end if;
  end if;

  insert into public.audit_log (workspace_id, entity, entity_id, action, actor_id, old_data, new_data)
  values (new.workspace_id, v_entity, new.id, v_action, (select auth.uid()), v_old, v_new);

  return null;
end;
$$;

create trigger category_budgets_audit
  after insert or update on public.category_budgets
  for each row execute function private.write_audit_log();

create trigger goals_audit
  after insert or update on public.goals
  for each row execute function private.write_audit_log();

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
revoke all on function private.validate_category_budget() from public;
revoke all on function private.validate_goal() from public;
revoke all on function public.set_category_budget(uuid, uuid, date, bigint) from public, anon;
grant execute on function public.set_category_budget(uuid, uuid, date, bigint) to authenticated;

revoke all on public.category_budgets, public.goals from anon, authenticated;
grant select on public.category_budgets to authenticated;
grant insert (workspace_id, category_id, effective_from, limit_cents) on public.category_budgets to authenticated;
grant update (limit_cents) on public.category_budgets to authenticated;
grant select on public.goals to authenticated;
grant insert (workspace_id, name, target_cents, target_month, account_id) on public.goals to authenticated;
grant update (name, target_cents, target_month, account_id, completed_at, archived_at) on public.goals to authenticated;
grant all on public.category_budgets, public.goals to service_role;

create policy "category_budgets_select_member"
  on public.category_budgets for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy "category_budgets_insert_editor"
  on public.category_budgets for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));
create policy "category_budgets_update_editor"
  on public.category_budgets for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]))
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));

create policy "goals_select_member"
  on public.goals for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy "goals_insert_editor"
  on public.goals for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));
create policy "goals_update_editor"
  on public.goals for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]))
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));

-- =============================================================================
-- ROLLBACK (manual)
-- -----------------------------------------------------------------------------
-- drop function if exists public.set_category_budget(uuid, uuid, date, bigint);
-- drop table if exists public.goals;
-- drop table if exists public.category_budgets;
-- drop function if exists private.validate_goal();
-- drop function if exists private.validate_category_budget();
-- delete from public.audit_log where entity in ('budget', 'goal');
-- (restaurar o check de audit_log sem 'budget'/'goal' e a versão de private.write_audit_log
--  de 20261225150000_recurrences.sql)
-- =============================================================================
