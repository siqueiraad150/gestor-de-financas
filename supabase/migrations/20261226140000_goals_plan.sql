-- =============================================================================
-- Metas com plano mês a mês e depósitos (Fase 3) — regras aprovadas em 2026-12-25,
-- substituindo a regra anterior (progresso = saldo de uma conta vinculada).
--
--   1. A meta começa do zero ou com um valor inicial informado (initial_cents); não olha saldo.
--   2. Prazo obrigatório. Plano: (alvo − já guardado antes do início do plano) dividido pelos
--      meses de plan_start_month até target_month, contando os dois. Valor igual por mês,
--      arredondado para cima no centavo; o último mês leva o ajuste. (Calculado na aplicação
--      a partir de plan_start_month e plan_total_cents; ver src/features/planning/goals.ts.)
--   3. Depósitos (goal_contributions) somam ao progresso. Opcionalmente o depósito também lança
--      uma transferência paga entre duas contas do ambiente (não é despesa nem receita).
--   4. Desfazer depósito = cancelar (fica no histórico); cancela junto a transferência ligada.
--   5. Editar valor, valor inicial ou prazo refaz o plano a partir do mês atual; os meses
--      anteriores mantêm o que foi guardado.
--   6. Metas existentes: valor inicial = saldo atual da conta vinculada (nunca negativo).
--
-- Exemplos (testados em supabase/tests/rls/009_goals_plan.sql e goals.test.ts):
--   Do zero: R$ 6.000 até dez/2027, criada em dez/2026 → plano de R$ 6.000 em 13 meses
--     = 12 × R$ 461,54 + R$ 461,52.
--   Já com R$ 1.000 → plano de R$ 5.000 = 12 × R$ 384,62 + R$ 384,56.
--   Guardou R$ 200 em jan; editar em fev → plano refeito: R$ 4.800 de fev a dez.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- goals: valor inicial, plano e fim do vínculo com conta
-- -----------------------------------------------------------------------------
alter table public.goals
  add column initial_cents bigint not null default 0
    check (initial_cents between 0 and 10000000000000),
  add column plan_start_month date,
  add column plan_total_cents bigint;

-- Regra 6: progresso atual vira valor inicial; o plano começa no mês de hoje do ambiente.
update public.goals g
set initial_cents = least(greatest(coalesce(b.current_balance_cents, 0), 0), g.target_cents),
    plan_start_month = date_trunc('month', private.workspace_today(g.workspace_id))::date
from public.account_balances b
where b.account_id = g.account_id;

update public.goals g
set plan_start_month = coalesce(g.plan_start_month, date_trunc('month', private.workspace_today(g.workspace_id))::date),
    -- Sem prazo (não deveria existir): 12 meses a partir de hoje.
    target_month = coalesce(g.target_month, (date_trunc('month', private.workspace_today(g.workspace_id)) + interval '11 months')::date);

update public.goals set plan_total_cents = greatest(target_cents - initial_cents, 0);

alter table public.goals
  alter column target_month set not null,
  alter column plan_start_month set not null,
  alter column plan_total_cents set not null,
  add constraint goals_plan_start_check check (plan_start_month = date_trunc('month', plan_start_month)::date),
  add constraint goals_plan_total_check check (plan_total_cents between 0 and 10000000000000);

drop index public.goals_one_active_per_account;
alter table public.goals drop constraint goals_account_fk;
alter table public.goals drop column account_id;
alter table public.goals add constraint goals_workspace_id_id_key unique (workspace_id, id);

comment on table public.goals is 'Metas de economia com plano mês a mês. Progresso = valor inicial + depósitos (goal_contributions) não cancelados. Nunca excluídas.';
comment on column public.goals.plan_start_month is 'Primeiro mês do plano (gravado pelo banco: criação ou última mudança de valor/prazo).';
comment on column public.goals.plan_total_cents is 'Quanto o plano distribui entre plan_start_month e target_month (gravado pelo banco).';

-- -----------------------------------------------------------------------------
-- Depósitos
-- -----------------------------------------------------------------------------
create table public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  goal_id uuid not null,
  amount_cents bigint not null check (amount_cents between 1 and 10000000000000),
  contributed_on date not null check (contributed_on between '1900-01-01' and '9999-12-31'),
  -- Transferência lançada junto (opcional).
  transfer_id uuid,
  canceled_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint goal_contributions_goal_fk
    foreign key (workspace_id, goal_id) references public.goals (workspace_id, id),
  -- Mesmo ambiente conferido no trigger (transactions não tem chave (workspace_id, id)).
  constraint goal_contributions_transfer_fk
    foreign key (transfer_id) references public.transactions (id)
);

comment on table public.goal_contributions is 'Depósitos em metas. Desfazer = cancelar (canceled_at); nunca excluídos.';

create index goal_contributions_goal_idx on public.goal_contributions (goal_id, contributed_on);

alter table public.goal_contributions enable row level security;

create trigger goal_contributions_set_updated_at
  before update on public.goal_contributions
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Regras de goals (substitui a validação com conta)
-- -----------------------------------------------------------------------------
create or replace function private.validate_goal()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', private.workspace_today(new.workspace_id))::date;
  v_saved_before bigint;
begin
  new.name := trim(new.name);

  if new.initial_cents > new.target_cents then
    raise exception 'O valor que você já tem não pode ser maior que o valor da meta.' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
    new.completed_at := null;
    new.archived_at := null;
    if new.target_month < v_month then
      raise exception 'O prazo não pode ser um mês que já passou.' using errcode = '22023';
    end if;
    new.plan_start_month := v_month;
    new.plan_total_cents := new.target_cents - new.initial_cents;
    return new;
  end if;

  -- Datas controladas pelo banco: marcar grava agora; manter preserva a original.
  if new.completed_at is not null then
    new.completed_at := coalesce(old.completed_at, now());
  end if;
  if new.archived_at is not null then
    new.archived_at := coalesce(old.archived_at, now());
  end if;

  -- Regra 5: mudou valor, valor inicial ou prazo → plano refeito a partir deste mês.
  if new.target_cents is distinct from old.target_cents
     or new.initial_cents is distinct from old.initial_cents
     or new.target_month is distinct from old.target_month then
    if new.target_month < v_month then
      raise exception 'O prazo não pode ser um mês que já passou.' using errcode = '22023';
    end if;
    select coalesce(sum(c.amount_cents), 0) into v_saved_before
    from public.goal_contributions c
    where c.goal_id = new.id and c.canceled_at is null and c.contributed_on < v_month;
    new.plan_start_month := v_month;
    new.plan_total_cents := greatest(new.target_cents - new.initial_cents - v_saved_before, 0);
  else
    new.plan_start_month := old.plan_start_month;
    new.plan_total_cents := old.plan_total_cents;
  end if;

  return new;
end;
$$;

create function private.validate_goal_contribution()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_goal public.goals;
begin
  if tg_op = 'UPDATE' then
    if old.canceled_at is not null then
      raise exception 'Depósito desfeito não pode ser alterado.' using errcode = '55000';
    end if;
    -- Só desfazer é permitido (grants limitam a canceled_at).
    new.canceled_at := case when new.canceled_at is null then null else now() end;
    return new;
  end if;

  select * into v_goal from public.goals g
  where g.id = new.goal_id and g.workspace_id = new.workspace_id;
  if v_goal.id is null then
    raise exception 'Meta não encontrada neste ambiente.' using errcode = '22023';
  end if;
  if v_goal.completed_at is not null or v_goal.archived_at is not null then
    raise exception 'Reative a meta para registrar depósitos.' using errcode = '55000';
  end if;
  if new.transfer_id is not null and not exists (
    select 1 from public.transactions t
    where t.id = new.transfer_id and t.workspace_id = new.workspace_id and t.type = 'transfer'
  ) then
    raise exception 'Transferência inválida para este depósito.' using errcode = '22023';
  end if;
  if new.contributed_on > private.workspace_today(new.workspace_id) then
    raise exception 'A data do depósito não pode estar no futuro.' using errcode = '22023';
  end if;

  new.created_by := (select auth.uid());
  new.canceled_at := null;
  return new;
end;
$$;

create trigger goal_contributions_validate
  before insert or update on public.goal_contributions
  for each row execute function private.validate_goal_contribution();

-- -----------------------------------------------------------------------------
-- Operações atômicas
-- -----------------------------------------------------------------------------
-- Registra um depósito; com as duas contas informadas, lança junto a transferência paga.
create function public.add_goal_contribution(
  p_goal_id uuid,
  p_amount_cents bigint,
  p_contributed_on date,
  p_from_account_id uuid default null,
  p_to_account_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_goal public.goals;
  v_transfer uuid;
  v_id uuid;
begin
  select * into v_goal from public.goals where id = p_goal_id;
  if v_goal.id is null then
    raise exception 'Meta não encontrada neste ambiente.' using errcode = '22023';
  end if;

  if (p_from_account_id is null) <> (p_to_account_id is null) then
    raise exception 'Informe as duas contas da transferência.' using errcode = '22023';
  end if;

  if p_from_account_id is not null then
    if exists (
      select 1 from public.accounts a
      where a.id in (p_from_account_id, p_to_account_id) and a.kind = 'credit_card'
    ) then
      raise exception 'Use contas de dinheiro na transferência, não cartão.' using errcode = '22023';
    end if;
    insert into public.transactions (
      workspace_id, type, status, description, amount_cents,
      account_id, destination_account_id, occurred_on, paid_on
    ) values (
      v_goal.workspace_id, 'transfer', 'paid', left('Meta: ' || v_goal.name, 140), p_amount_cents,
      p_from_account_id, p_to_account_id, p_contributed_on, p_contributed_on
    ) returning id into v_transfer;
  end if;

  insert into public.goal_contributions (workspace_id, goal_id, amount_cents, contributed_on, transfer_id)
  values (v_goal.workspace_id, v_goal.id, p_amount_cents, p_contributed_on, v_transfer)
  returning id into v_id;

  return v_id;
end;
$$;

-- Desfaz um depósito e cancela a transferência ligada (se houver e ainda não cancelada).
create function public.cancel_goal_contribution(p_contribution_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_transfer uuid;
begin
  update public.goal_contributions
  set canceled_at = now()
  where id = p_contribution_id and canceled_at is null
  returning transfer_id into v_transfer;

  if not found then
    raise exception 'Depósito não encontrado ou já desfeito.' using errcode = '22023';
  end if;

  if v_transfer is not null then
    update public.transactions set status = 'canceled'
    where id = v_transfer and status <> 'canceled';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Histórico
-- -----------------------------------------------------------------------------
alter table public.audit_log drop constraint audit_log_entity_check;
alter table public.audit_log add constraint audit_log_entity_check
  check (entity in ('transaction', 'account', 'recurrence', 'budget', 'goal', 'goal_contribution'));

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
    when 'goal_contributions' then 'goal_contribution'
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
    elsif v_entity = 'goal_contribution' and (v_old ->> 'canceled_at') is null and (v_new ->> 'canceled_at') is not null then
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

create trigger goal_contributions_audit
  after insert or update on public.goal_contributions
  for each row execute function private.write_audit_log();

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
revoke all on function private.validate_goal_contribution() from public;
revoke all on function public.add_goal_contribution(uuid, bigint, date, uuid, uuid) from public, anon;
revoke all on function public.cancel_goal_contribution(uuid) from public, anon;
grant execute on function public.add_goal_contribution(uuid, bigint, date, uuid, uuid) to authenticated;
grant execute on function public.cancel_goal_contribution(uuid) to authenticated;

revoke insert, update on public.goals from authenticated;
grant insert (workspace_id, name, target_cents, target_month, initial_cents) on public.goals to authenticated;
grant update (name, target_cents, target_month, initial_cents, completed_at, archived_at) on public.goals to authenticated;

revoke all on public.goal_contributions from anon, authenticated;
grant select on public.goal_contributions to authenticated;
grant insert (workspace_id, goal_id, amount_cents, contributed_on, transfer_id) on public.goal_contributions to authenticated;
grant update (canceled_at) on public.goal_contributions to authenticated;
grant all on public.goal_contributions to service_role;

create policy "goal_contributions_select_member"
  on public.goal_contributions for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy "goal_contributions_insert_editor"
  on public.goal_contributions for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));
create policy "goal_contributions_update_editor"
  on public.goal_contributions for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]))
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));

-- =============================================================================
-- ROLLBACK (manual; perde depósitos e o plano — o vínculo com conta não volta sozinho)
-- -----------------------------------------------------------------------------
-- drop function if exists public.cancel_goal_contribution(uuid);
-- drop function if exists public.add_goal_contribution(uuid, bigint, date, uuid, uuid);
-- drop table if exists public.goal_contributions;
-- delete from public.audit_log where entity = 'goal_contribution';
-- alter table public.goals add column account_id uuid; (preencher à mão) e
-- restaurar private.validate_goal, o índice e os grants de 20261226120000_planning.sql;
-- alter table public.goals drop column initial_cents, drop column plan_start_month,
--   drop column plan_total_cents, alter column target_month drop not null;
-- =============================================================================
