-- =============================================================================
-- Estorno, transferência entre ambientes e importação de extrato
--
-- 1. ESTORNO (CLAUDE.md §5.4; README §5.4)
--    Um estorno é uma movimentação NOVA, ligada à original (reversal_of_id), do
--    mesmo tipo e categoria, que entra nos totais com sinal contrário. A original
--    não é alterada (histórico preservado).
--      ex.: compra de R$ 300 (Compras) paga em 10/01; estorno de R$ 100 em 15/02
--           → jan: despesa R$ 300; fev: despesa de Compras −R$ 100; saldo +R$ 100.
--      ex.: no cartão, o estorno cai na fatura da data do estorno e a reduz.
--    Regras: só de receita/despesa paga e não cancelada; não se estorna um
--    estorno; a soma dos estornos ativos não passa do valor original; a original
--    não pode ser cancelada enquanto houver estorno ativo.
--
-- 2. TRANSFERÊNCIA ENTRE AMBIENTES (CLAUDE.md §5.8; README §5.5)
--    Dois lançamentos do tipo 'transfer', um em cada ambiente, com o mesmo
--    transfer_group: 'out' tira da conta de origem, 'in' entra na conta de
--    destino. Não são receita nem despesa em nenhum dos dois ambientes.
--    Criada só pela função create_workspace_transfer (atômica). Cancelar um lado
--    cancela o outro. Valor, data e contas não mudam depois (cancele e refaça).
--
-- 3. IMPORTAÇÃO DE EXTRATO
--    import_ref guarda o identificador da linha do extrato (FITID do OFX ou um
--    resumo da linha do CSV). Único por conta: importar o mesmo arquivo de novo
--    não duplica. Recebimento importado no MEI entra sem natureza (a classificar).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Colunas
-- -----------------------------------------------------------------------------
create type public.transfer_direction as enum ('out', 'in');

alter table public.transactions
  add column reversal_of_id uuid references public.transactions (id),
  add column transfer_group uuid,
  add column transfer_direction public.transfer_direction,
  add column import_ref text check (import_ref is null or char_length(import_ref) between 1 and 200);

alter table public.transactions drop constraint transactions_transfer_shape;
alter table public.transactions add constraint transactions_transfer_shape check (
  (type = 'transfer' and category_id is null and (
    (transfer_group is null and transfer_direction is null
      and destination_account_id is not null and destination_account_id <> account_id)
    or
    (transfer_group is not null and transfer_direction is not null and destination_account_id is null)
  ))
  or
  (type <> 'transfer' and destination_account_id is null and category_id is not null
    and transfer_group is null and transfer_direction is null)
);
alter table public.transactions add constraint transactions_reversal_shape check (
  reversal_of_id is null or (type <> 'transfer' and installment_group is null and recurrence_id is null)
);

create index transactions_reversal_idx on public.transactions (reversal_of_id) where reversal_of_id is not null;
create index transactions_transfer_group_idx on public.transactions (transfer_group) where transfer_group is not null;
create unique index transactions_import_ref_unique on public.transactions (account_id, import_ref)
  where import_ref is not null;

comment on column public.transactions.reversal_of_id is 'Estorno: movimentação original. Entra nos totais com sinal contrário.';
comment on column public.transactions.transfer_group is 'Transferência entre ambientes: mesmo valor nos dois lados.';
comment on column public.transactions.import_ref is 'Identificador da linha do extrato importado (único por conta).';

-- -----------------------------------------------------------------------------
-- Regras
-- -----------------------------------------------------------------------------
create function private.validate_transaction_links()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_orig public.transactions;
  v_other_reversals bigint;
begin
  if tg_op = 'UPDATE' and old.status = 'canceled' then
    return new; -- o erro de imutável vem de transactions_validate
  end if;

  -- Estorno
  if new.reversal_of_id is not null then
    if tg_op = 'UPDATE' and new.reversal_of_id is distinct from old.reversal_of_id then
      raise exception 'O vínculo do estorno não pode ser trocado.' using errcode = '22023';
    end if;
    select * into v_orig from public.transactions t where t.id = new.reversal_of_id;
    if v_orig.id is null or v_orig.workspace_id <> new.workspace_id then
      raise exception 'Movimentação original não encontrada neste ambiente.' using errcode = '22023';
    end if;
    if v_orig.reversal_of_id is not null then
      raise exception 'Não é possível estornar um estorno.' using errcode = '22023';
    end if;
    if tg_op = 'INSERT' and (v_orig.status <> 'paid' or v_orig.type = 'transfer') then
      raise exception 'Só dá para estornar receita ou despesa já paga/recebida.' using errcode = '22023';
    end if;
    if new.type <> v_orig.type or new.category_id is distinct from v_orig.category_id then
      raise exception 'O estorno tem o mesmo tipo e categoria da original.' using errcode = '22023';
    end if;
    if new.status <> 'canceled' then
      select coalesce(sum(t.amount_cents), 0) into v_other_reversals
      from public.transactions t
      where t.reversal_of_id = new.reversal_of_id and t.status <> 'canceled' and t.id <> new.id;
      if v_other_reversals + new.amount_cents > v_orig.amount_cents then
        raise exception 'O estorno passa do valor da movimentação original (restam % centavos).',
          v_orig.amount_cents - v_other_reversals using errcode = '22023';
      end if;
    end if;
  end if;

  -- Original com estorno ativo não é cancelada nem muda de valor para menos que os estornos.
  if tg_op = 'UPDATE' and new.reversal_of_id is null and exists (
    select 1 from public.transactions r where r.reversal_of_id = new.id and r.status <> 'canceled'
  ) then
    if new.status = 'canceled' then
      raise exception 'Cancele o estorno antes de cancelar a movimentação original.' using errcode = '55000';
    end if;
    if new.amount_cents <> old.amount_cents or new.type <> old.type or new.category_id is distinct from old.category_id
       or new.status <> 'paid' then
      raise exception 'Movimentação com estorno: valor, tipo, categoria e situação ficam como estão.' using errcode = '55000';
    end if;
  end if;

  -- Transferência entre ambientes: só a função cria; depois só cancela ou muda descrição/observação.
  if tg_op = 'UPDATE' and old.transfer_group is not null and new.status <> 'canceled' and (
    new.amount_cents <> old.amount_cents or new.account_id <> old.account_id
    or new.occurred_on <> old.occurred_on or new.paid_on is distinct from old.paid_on
    or new.status <> old.status or new.transfer_group <> old.transfer_group
    or new.transfer_direction <> old.transfer_direction
  ) then
    raise exception 'Transferência entre ambientes não muda valor, data nem conta. Cancele e registre de novo.'
      using errcode = '55000';
  end if;

  return new;
end;
$$;

-- "transactions_links" roda depois de card_rules e antes de validate (ordem alfabética).
create trigger transactions_links
  before insert or update on public.transactions
  for each row execute function private.validate_transaction_links();

-- Cancelar um lado da transferência entre ambientes cancela o outro.
create function private.cancel_transfer_counterpart()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.transactions t
  set status = 'canceled'
  where t.transfer_group = new.transfer_group and t.id <> new.id and t.status <> 'canceled';
  return null;
end;
$$;

create trigger transactions_cancel_counterpart
  after update of status on public.transactions
  for each row
  when (new.transfer_group is not null and new.status = 'canceled' and old.status <> 'canceled')
  execute function private.cancel_transfer_counterpart();

-- -----------------------------------------------------------------------------
-- Funções
-- -----------------------------------------------------------------------------
create function public.create_reversal(
  p_transaction_id uuid,
  p_amount_cents bigint,
  p_on date,
  p_description text default null
)
returns public.transactions
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_orig public.transactions;
  v_row public.transactions;
begin
  select * into v_orig from public.transactions t where t.id = p_transaction_id;
  if v_orig.id is null then
    raise exception 'Movimentação não encontrada.' using errcode = '22023';
  end if;
  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id,
    category_id, occurred_on, paid_on, reversal_of_id, client_id, revenue_kind, payment_method)
  values (v_orig.workspace_id, v_orig.type, 'paid',
    coalesce(nullif(trim(p_description), ''), left('Estorno: ' || v_orig.description, 140)),
    p_amount_cents, v_orig.account_id, v_orig.category_id, p_on, p_on, v_orig.id,
    v_orig.client_id, v_orig.revenue_kind, v_orig.payment_method)
  returning * into v_row;
  return v_row;
end;
$$;

-- security definer: confere papel nos DOIS ambientes e impede meia transferência.
create function public.create_workspace_transfer(
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_amount_cents bigint,
  p_on date,
  p_description text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.accounts;
  v_to public.accounts;
  v_group uuid := gen_random_uuid();
  v_desc text := nullif(trim(p_description), '');
begin
  select * into v_from from public.accounts a where a.id = p_from_account_id;
  select * into v_to from public.accounts a where a.id = p_to_account_id;
  if v_from.id is null or v_to.id is null
     or not private.has_workspace_role(v_from.workspace_id, array['owner', 'editor']::public.workspace_role[])
     or not private.has_workspace_role(v_to.workspace_id, array['owner', 'editor']::public.workspace_role[]) then
    raise exception 'Você precisa poder editar os dois ambientes.' using errcode = '42501';
  end if;
  if v_from.workspace_id = v_to.workspace_id then
    raise exception 'As contas são do mesmo ambiente: use uma transferência comum.' using errcode = '22023';
  end if;
  if v_from.kind = 'credit_card' or v_to.kind = 'credit_card' then
    raise exception 'Cartão de crédito não entra em transferência entre ambientes.' using errcode = '22023';
  end if;
  if v_desc is null or char_length(v_desc) > 140 then
    raise exception 'Informe uma descrição de até 140 caracteres.' using errcode = '22023';
  end if;
  if p_on is null or p_on > private.workspace_today(v_from.workspace_id) then
    raise exception 'A transferência já precisa ter acontecido (data de hoje ou anterior).' using errcode = '22023';
  end if;

  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id,
    occurred_on, paid_on, transfer_group, transfer_direction)
  values
    (v_from.workspace_id, 'transfer', 'paid', v_desc, p_amount_cents, v_from.id, p_on, p_on, v_group, 'out'),
    (v_to.workspace_id, 'transfer', 'paid', v_desc, p_amount_cents, v_to.id, p_on, p_on, v_group, 'in');
  return v_group;
end;
$$;

-- -----------------------------------------------------------------------------
-- Totais com estorno e transferência entre ambientes
-- -----------------------------------------------------------------------------
create or replace view public.account_balances
with (security_invoker = true)
as
select
  a.id as account_id,
  a.workspace_id,
  (a.initial_balance_cents
    + coalesce(sum(m.delta) filter (where m.status = 'paid'), 0))::bigint as current_balance_cents,
  (a.initial_balance_cents + coalesce(sum(m.delta), 0))::bigint as projected_balance_cents
from public.accounts a
left join lateral (
  select
    t.status,
    (case
      when t.type = 'income' or t.transfer_direction = 'in' then t.amount_cents
      else -t.amount_cents
    end) * (case when t.reversal_of_id is null then 1 else -1 end) as delta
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

create or replace function public.report_paid_totals(p_workspace_id uuid, p_from date, p_to date)
returns table (
  month date,
  type public.transaction_type,
  category_id uuid,
  total_cents bigint,
  transaction_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    date_trunc('month', t.paid_on)::date as month,
    t.type,
    t.category_id,
    sum(case when t.reversal_of_id is null then t.amount_cents else -t.amount_cents end)::bigint as total_cents,
    count(*)::bigint as transaction_count
  from public.transactions t
  where t.workspace_id = p_workspace_id
    and t.status = 'paid'
    and t.type in ('income', 'expense')
    and t.paid_on between p_from and p_to
  group by 1, 2, 3
  order by 1, 2, 3
$$;

create or replace function public.mei_revenue_totals(p_workspace_id uuid, p_from date, p_to date)
returns table (
  month date,
  revenue_kind public.revenue_kind,
  with_document boolean,
  total_cents bigint,
  transaction_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    date_trunc('month', t.paid_on)::date,
    t.revenue_kind,
    exists (
      select 1 from public.fiscal_notes n
      where n.transaction_id = coalesce(t.reversal_of_id, t.id) and n.status = 'issued'
    ) as with_document,
    sum(case when t.reversal_of_id is null then t.amount_cents else -t.amount_cents end)::bigint,
    count(*)::bigint
  from public.transactions t
  where t.workspace_id = p_workspace_id
    and t.type = 'income'
    and t.status = 'paid'
    and t.paid_on between p_from and p_to
  group by 1, 2, 3
  order by 1, 2, 3
$$;

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
revoke all on function private.validate_transaction_links() from public;
revoke all on function private.cancel_transfer_counterpart() from public;
revoke all on function public.create_reversal(uuid, bigint, date, text) from public, anon;
revoke all on function public.create_workspace_transfer(uuid, uuid, bigint, date, text) from public, anon;
grant execute on function public.create_reversal(uuid, bigint, date, text) to authenticated;
grant execute on function public.create_workspace_transfer(uuid, uuid, bigint, date, text) to authenticated;

-- reversal_of_id e import_ref entram no insert; transfer_group/direction só pela função.
grant insert (reversal_of_id, import_ref) on public.transactions to authenticated;
grant update (import_ref) on public.transactions to authenticated;

-- =============================================================================
-- ROLLBACK (manual; antes, cancele estornos e transferências entre ambientes)
-- -----------------------------------------------------------------------------
-- drop function if exists public.create_workspace_transfer(uuid, uuid, bigint, date, text);
-- drop function if exists public.create_reversal(uuid, bigint, date, text);
-- drop trigger if exists transactions_cancel_counterpart on public.transactions;
-- drop trigger if exists transactions_links on public.transactions;
-- restaurar account_balances (20261224130000), report_paid_totals (20261225120000)
--   e mei_revenue_totals (20270101100000); restaurar transactions_transfer_shape original;
-- alter table public.transactions drop constraint transactions_reversal_shape,
--   drop column reversal_of_id, drop column transfer_group, drop column transfer_direction, drop column import_ref;
-- drop type public.transfer_direction;
