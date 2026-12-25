-- =============================================================================
-- Cartões de crédito e faturas (Fase 3) — regras aprovadas em 2026-12-25:
--   1. Cartão é uma conta (kind = 'credit_card') com dia de fechamento e de vencimento.
--      Saldo negativo = o que se deve. Saldo inicial do cartão é sempre zero.
--   2. Compra no cartão = DESPESA na conta do cartão, realizada na data da compra
--      (conta nos totais do mês da compra). Nunca fica pendente.
--   3. Fatura: compra ANTES do dia de fechamento entra na fatura que fecha naquele mês;
--      no dia do fechamento ou depois, na seguinte. A fatura é identificada pelo
--      vencimento (transactions.invoice_on).
--   4. Pagamento da fatura = TRANSFERÊNCIA conta → cartão (não é despesa: não duplica).
--   5. Parcelamento: N despesas ligadas (installment_group), uma por mês a partir da
--      data da compra; centavos exatos (o resto vai na 1ª parcela).
--   6. Cartão não recebe receita e não é origem de transferência.
--
-- Exemplos (fecha dia 3, vence dia 10) — testados em supabase/tests/rls/007_credit_cards.sql:
--   compra 15/12/2026 → fatura 10/01/2027 · compra 02/01 → 10/01 · compra 03/01 → 10/02
--   fecha 25, vence 5: compra 10/12 → fatura 05/01 (vencimento no mês seguinte ao fechamento)
--   R$ 100,00 em 3x a partir de 31/01 → 33,34 (31/01) + 33,33 (28/02) + 33,33 (31/03)
--   pagamento em 12/01 sem fatura informada → paga a fatura que fechou antes (10/01)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Configuração do cartão (na própria conta)
-- -----------------------------------------------------------------------------
alter table public.accounts
  add column card_closing_day smallint check (card_closing_day between 1 and 31),
  add column card_due_day smallint check (card_due_day between 1 and 31),
  add column card_limit_cents bigint check (card_limit_cents between 0 and 10000000000000),
  add constraint accounts_card_settings check (
    (kind = 'credit_card') = (card_closing_day is not null and card_due_day is not null)
    and (kind = 'credit_card' or card_limit_cents is null)
    and (kind <> 'credit_card' or initial_balance_cents = 0)
  );

comment on column public.accounts.card_closing_day is 'Cartão: dia do fechamento da fatura (dia inexistente no mês = último dia).';
comment on column public.accounts.card_due_day is 'Cartão: dia do vencimento. Se for menor ou igual ao fechamento, vence no mês seguinte.';
comment on column public.accounts.card_limit_cents is 'Cartão: limite opcional, só para exibir o disponível.';

create function private.lock_card_kind()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (old.kind = 'credit_card') <> (new.kind = 'credit_card') then
    raise exception 'O tipo cartão de crédito não pode ser trocado depois de criado.'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger accounts_lock_card_kind
  before update of kind on public.accounts
  for each row execute function private.lock_card_kind();

-- -----------------------------------------------------------------------------
-- Datas de fatura (funções puras; espelhadas em src/features/cards/invoice.ts)
-- -----------------------------------------------------------------------------
-- Dia do mês com limite no último dia (31 em fevereiro → 28/29).
create function private.clamped_day(p_month date, p_day int)
returns date
language sql
immutable
set search_path = ''
as $$
  select (date_trunc('month', p_month::timestamp)::date
    + (least(p_day, extract(day from date_trunc('month', p_month::timestamp)
        + interval '1 month' - interval '1 day')::int) - 1))
$$;

-- Vencimento da fatura que fecha em p_closing.
create function private.card_due_for_closing(p_closing date, p_closing_day int, p_due_day int)
returns date
language sql
immutable
set search_path = ''
as $$
  select private.clamped_day(
    case when p_due_day > p_closing_day then p_closing
         else (date_trunc('month', p_closing::timestamp) + interval '1 month')::date end,
    p_due_day)
$$;

-- Fatura (vencimento) de uma compra feita em p_on.
create function private.card_invoice_for_purchase(p_on date, p_closing_day int, p_due_day int)
returns date
language sql
immutable
set search_path = ''
as $$
  select private.card_due_for_closing(
    case when p_on < private.clamped_day(p_on, p_closing_day)
         then private.clamped_day(p_on, p_closing_day)
         else private.clamped_day((date_trunc('month', p_on::timestamp) + interval '1 month')::date, p_closing_day)
    end,
    p_closing_day, p_due_day)
$$;

-- Fatura que um pagamento em p_on quita por padrão: a última que já fechou.
create function private.card_invoice_for_payment(p_on date, p_closing_day int, p_due_day int)
returns date
language sql
immutable
set search_path = ''
as $$
  select private.card_due_for_closing(
    case when p_on >= private.clamped_day(p_on, p_closing_day)
         then private.clamped_day(p_on, p_closing_day)
         else private.clamped_day((date_trunc('month', p_on::timestamp) - interval '1 month')::date, p_closing_day)
    end,
    p_closing_day, p_due_day)
$$;

-- -----------------------------------------------------------------------------
-- Movimentações: fatura e parcelas
-- -----------------------------------------------------------------------------
alter table public.transactions
  add column invoice_on date check (invoice_on between '1900-01-01' and '9999-12-31'),
  add column installment_group uuid,
  add column installment_number smallint,
  add column installment_count smallint,
  add constraint transactions_installments check (
    (installment_group is null and installment_number is null and installment_count is null)
    or (installment_group is not null
        and installment_count between 2 and 48
        and installment_number between 1 and installment_count)
  );

comment on column public.transactions.invoice_on is 'Cartão: vencimento da fatura da compra (calculado pelo banco) ou da fatura que o pagamento quita.';
comment on column public.transactions.installment_group is 'Compra parcelada: mesmo valor para todas as parcelas.';

create index transactions_card_invoice_idx on public.transactions (account_id, invoice_on)
  where invoice_on is not null;
create index transactions_card_payment_idx on public.transactions (destination_account_id, invoice_on)
  where invoice_on is not null;
create index transactions_installment_group_idx on public.transactions (installment_group)
  where installment_group is not null;

-- Roda antes de transactions_validate (ordem alfabética dos triggers).
create function private.apply_card_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_origin public.accounts;
  v_dest public.accounts;
begin
  -- Cancelada é imutável: o erro vem de transactions_validate.
  if tg_op = 'UPDATE' and old.status = 'canceled' then
    return new;
  end if;

  select * into v_origin from public.accounts a where a.id = new.account_id;
  if new.destination_account_id is not null then
    select * into v_dest from public.accounts a where a.id = new.destination_account_id;
  end if;

  if v_origin.kind = 'credit_card' then
    if new.type = 'income' then
      raise exception 'Cartão de crédito não recebe receitas. Para pagar a fatura, faça uma transferência da conta para o cartão.'
        using errcode = '22023';
    elsif new.type = 'transfer' then
      raise exception 'O cartão de crédito não pode ser a origem de uma transferência.'
        using errcode = '22023';
    end if;

    -- Compra no cartão: realizada na data da compra (regra 2).
    if new.status <> 'canceled' then
      new.status := 'paid';
      new.paid_on := new.occurred_on;
      new.due_on := null;
    end if;
    if tg_op = 'INSERT'
       or new.occurred_on is distinct from old.occurred_on
       or new.account_id is distinct from old.account_id then
      new.invoice_on := private.card_invoice_for_purchase(
        new.occurred_on, v_origin.card_closing_day, v_origin.card_due_day);
    else
      new.invoice_on := old.invoice_on;
    end if;
  elsif v_dest.kind = 'credit_card' then
    -- Pagamento de fatura: usa a fatura informada ou a última que fechou até a data.
    if new.invoice_on is null then
      new.invoice_on := private.card_invoice_for_payment(
        coalesce(new.paid_on, new.due_on, new.occurred_on), v_dest.card_closing_day, v_dest.card_due_day);
    end if;
  else
    new.invoice_on := null;
  end if;

  if new.installment_group is not null and not (v_origin.kind = 'credit_card' and new.type = 'expense') then
    raise exception 'Parcelamento só existe em compras no cartão de crédito.' using errcode = '22023';
  end if;

  return new;
end;
$$;

create trigger transactions_card_rules
  before insert or update on public.transactions
  for each row execute function private.apply_card_rules();

-- Recorrência no cartão: só despesa (assinaturas); senão a geração falharia.
create function private.apply_recurrence_card_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.accounts a where a.id = new.account_id and a.kind = 'credit_card')
     and new.type <> 'expense' then
    raise exception 'No cartão de crédito, a recorrência só pode ser de despesa.' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger recurrences_card_rules
  before insert or update on public.recurrences
  for each row execute function private.apply_recurrence_card_rules();

-- -----------------------------------------------------------------------------
-- Compra parcelada (atômica: todas as parcelas ou nenhuma)
-- -----------------------------------------------------------------------------
create function public.create_installment_purchase(
  p_workspace_id uuid,
  p_account_id uuid,
  p_category_id uuid,
  p_description text,
  p_total_cents bigint,
  p_installments int,
  p_purchase_on date,
  p_notes text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_group uuid := gen_random_uuid();
  v_base bigint;
  v_rest bigint;
begin
  if p_installments is null or p_installments not between 2 and 48 then
    raise exception 'O parcelamento vai de 2 a 48 vezes.' using errcode = '22023';
  end if;
  if p_total_cents is null or p_total_cents < p_installments or p_total_cents > 10000000000000 then
    raise exception 'Valor inválido para esse número de parcelas.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.accounts a
    where a.id = p_account_id and a.workspace_id = p_workspace_id and a.kind = 'credit_card'
  ) then
    raise exception 'Parcelamento só existe em compras no cartão de crédito.' using errcode = '22023';
  end if;

  v_base := p_total_cents / p_installments;
  v_rest := p_total_cents - v_base * p_installments;

  -- RLS e grants valem normalmente (security invoker); os triggers calculam a fatura.
  insert into public.transactions (
    workspace_id, type, status, description, amount_cents, account_id, category_id,
    occurred_on, notes, installment_group, installment_number, installment_count
  )
  select
    p_workspace_id, 'expense', 'paid', p_description,
    v_base + case when n = 1 then v_rest else 0 end,
    p_account_id, p_category_id,
    -- Sempre a partir da data original (31/01 → 28/02 → 31/03).
    (p_purchase_on + make_interval(months => n - 1))::date,
    p_notes, v_group, n, p_installments
  from generate_series(1, p_installments) as n;

  return v_group;
end;
$$;

comment on function public.create_installment_purchase(uuid, uuid, uuid, text, bigint, int, date, text) is
  'Cria as N parcelas de uma compra no cartão, uma por mês, com centavos exatos. Retorna o grupo.';

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
revoke all on function private.lock_card_kind() from public;
revoke all on function private.clamped_day(date, int) from public;
revoke all on function private.card_due_for_closing(date, int, int) from public;
revoke all on function private.card_invoice_for_purchase(date, int, int) from public;
revoke all on function private.card_invoice_for_payment(date, int, int) from public;
revoke all on function private.apply_card_rules() from public;
revoke all on function private.apply_recurrence_card_rules() from public;
-- Chamadas pelos triggers, que rodam como o usuário logado.
grant execute on function private.clamped_day(date, int) to authenticated;
grant execute on function private.card_due_for_closing(date, int, int) to authenticated;
grant execute on function private.card_invoice_for_purchase(date, int, int) to authenticated;
grant execute on function private.card_invoice_for_payment(date, int, int) to authenticated;

revoke all on function public.create_installment_purchase(uuid, uuid, uuid, text, bigint, int, date, text) from public, anon;
grant execute on function public.create_installment_purchase(uuid, uuid, uuid, text, bigint, int, date, text) to authenticated;

grant insert (card_closing_day, card_due_day, card_limit_cents) on public.accounts to authenticated;
grant update (card_closing_day, card_due_day, card_limit_cents) on public.accounts to authenticated;
grant insert (invoice_on, installment_group, installment_number, installment_count)
  on public.transactions to authenticated;
grant update (invoice_on) on public.transactions to authenticated;

-- =============================================================================
-- ROLLBACK (manual)
-- -----------------------------------------------------------------------------
-- drop function if exists public.create_installment_purchase(uuid, uuid, uuid, text, bigint, int, date, text);
-- drop trigger if exists recurrences_card_rules on public.recurrences;
-- drop trigger if exists transactions_card_rules on public.transactions;
-- drop function if exists private.apply_recurrence_card_rules();
-- drop function if exists private.apply_card_rules();
-- alter table public.transactions drop constraint if exists transactions_installments,
--   drop column if exists installment_count, drop column if exists installment_number,
--   drop column if exists installment_group, drop column if exists invoice_on;
-- drop function if exists private.card_invoice_for_payment(date, int, int);
-- drop function if exists private.card_invoice_for_purchase(date, int, int);
-- drop function if exists private.card_due_for_closing(date, int, int);
-- drop function if exists private.clamped_day(date, int);
-- drop trigger if exists accounts_lock_card_kind on public.accounts;
-- drop function if exists private.lock_card_kind();
-- (cartões existentes precisam ser arquivados/convertidos antes de remover as colunas)
-- alter table public.accounts drop constraint if exists accounts_card_settings,
--   drop column if exists card_limit_cents, drop column if exists card_due_day,
--   drop column if exists card_closing_day;
-- =============================================================================
