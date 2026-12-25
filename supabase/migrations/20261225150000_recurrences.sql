-- =============================================================================
-- Recorrências (Fase 3) — regras aprovadas em 2026-12-25:
--   1. Frequências: mensal (dia do mês) e anual (dia + mês).
--   2. Gera ocorrências que vencem até HOJE + 31 DIAS (hoje no fuso do ambiente).
--   3. Sem duplicar: cada ocorrência é (recurrence_id, recurrence_on) único.
--   4. Ocorrência nasce PENDENTE, com vencimento na data (pendente não é pago).
--   5. Editar vale para as próximas; as já geradas ficam como estão.
--   6. Encerrar para de gerar; nada é apagado.
--   7. Ocorrência cancelada não é recriada (a linha continua existindo).
--   Transferências recorrentes são permitidas (continuam fora de receita/despesa).
--
-- Exemplos (testados em supabase/tests/rls/006_recurrences.sql):
--   Aluguel mensal dia 10, desde 10/01/2027, hoje 25/12/2026 → gera 10/01/2027 (≤ 25/01).
--   Rodar a geração duas vezes → continua uma ocorrência por data.
--   Dia 31 em fevereiro → 28/02 (29/02 em ano bissexto).
--   Ocorrência cancelada → não é gerada de novo.
--   Recorrência criada no dia 25 com vencimento dia 10 → começa no mês seguinte
--   (não gera datas passadas: o que já passou foi lançado à mão ou já foi pago).
--   Trocar o dia de 10 para 15 num mês já gerado → não cria segunda ocorrência no mesmo mês.
-- =============================================================================

create type public.recurrence_frequency as enum ('monthly', 'yearly');

create table public.recurrences (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  type public.transaction_type not null,
  description text not null check (char_length(description) between 1 and 140),
  amount_cents bigint not null check (amount_cents between 1 and 10000000000000),
  account_id uuid not null,
  destination_account_id uuid,
  category_id uuid,
  frequency public.recurrence_frequency not null default 'monthly',
  day_of_month smallint not null check (day_of_month between 1 and 31),
  -- Só para anual.
  month_of_year smallint check (month_of_year between 1 and 12),
  start_on date not null check (start_on between '1900-01-01' and '9999-12-31'),
  -- Opcional: última data possível de uma ocorrência.
  end_on date check (end_on between '1900-01-01' and '9999-12-31'),
  notes text check (notes is null or char_length(notes) <= 1000),
  -- Primeira data que a geração pode usar (controlada pelo banco; ver trigger).
  generate_from date not null,
  paused_at timestamptz,
  ended_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint recurrences_workspace_id_id_key unique (workspace_id, id),
  constraint recurrences_account_fk
    foreign key (workspace_id, account_id) references public.accounts (workspace_id, id),
  constraint recurrences_destination_account_fk
    foreign key (workspace_id, destination_account_id) references public.accounts (workspace_id, id),
  constraint recurrences_category_fk
    foreign key (workspace_id, category_id) references public.categories (workspace_id, id),
  constraint recurrences_transfer_shape check (
    (type = 'transfer'
      and destination_account_id is not null
      and destination_account_id <> account_id
      and category_id is null)
    or
    (type <> 'transfer'
      and destination_account_id is null
      and category_id is not null)
  ),
  constraint recurrences_yearly_month check (
    (frequency = 'yearly' and month_of_year is not null)
    or (frequency = 'monthly' and month_of_year is null)
  ),
  constraint recurrences_end_after_start check (end_on is null or end_on >= start_on)
);

comment on table public.recurrences is 'Modelos de lançamentos que se repetem. Geram movimentações pendentes via generate_recurring_transactions. Nunca excluídos: encerrados ficam no histórico.';

create index recurrences_workspace_idx on public.recurrences (workspace_id)
  where ended_at is null;

alter table public.recurrences enable row level security;

create trigger recurrences_set_updated_at
  before update on public.recurrences
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Vínculo ocorrência → recorrência
-- -----------------------------------------------------------------------------
alter table public.transactions
  add column recurrence_id uuid,
  add column recurrence_on date,
  add constraint transactions_recurrence_fk
    foreign key (workspace_id, recurrence_id) references public.recurrences (workspace_id, id),
  add constraint transactions_recurrence_pair
    check ((recurrence_id is null) = (recurrence_on is null)),
  -- Regra 3: uma ocorrência por recorrência e data. NULLs (lançamentos avulsos) não conflitam.
  add constraint transactions_recurrence_unique unique (recurrence_id, recurrence_on);

comment on column public.transactions.recurrence_id is 'Recorrência que gerou esta ocorrência (null = lançamento avulso). Gravado só pelo banco.';
comment on column public.transactions.recurrence_on is 'Data agendada da ocorrência (não muda se o vencimento for editado).';

-- -----------------------------------------------------------------------------
-- Validação
-- -----------------------------------------------------------------------------
create function private.workspace_today(p_workspace_id uuid)
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone w.time_zone)::date from public.workspaces w where w.id = p_workspace_id
$$;

create function private.validate_recurrence()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_category public.categories;
  v_today date := private.workspace_today(new.workspace_id);
begin
  if tg_op = 'UPDATE' and old.ended_at is not null then
    raise exception 'Recorrência encerrada não pode ser alterada.' using errcode = '55000';
  end if;

  new.description := trim(new.description);

  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
    new.paused_at := null;
    new.ended_at := null;
    -- Regra: não gera datas passadas.
    new.generate_from := greatest(new.start_on, v_today);
  else
    -- Datas de pausa/encerramento controladas pelo banco.
    if new.paused_at is not null and old.paused_at is null then new.paused_at := now(); end if;
    if new.ended_at is not null then new.ended_at := now(); end if;

    -- Retomar, mudar início ou agenda: recomeça de hoje (não preenche o passado).
    if (old.paused_at is not null and new.paused_at is null)
       or new.start_on is distinct from old.start_on
       or new.frequency is distinct from old.frequency
       or new.day_of_month is distinct from old.day_of_month
       or new.month_of_year is distinct from old.month_of_year then
      new.generate_from := greatest(new.start_on, v_today);
    else
      new.generate_from := old.generate_from;
    end if;
  end if;

  if new.category_id is not null and new.type <> 'transfer' then
    select * into v_category from public.categories c where c.id = new.category_id;
    if v_category.kind::text <> new.type::text then
      raise exception 'A categoria escolhida não é do tipo deste lançamento.' using errcode = '22023';
    end if;
    if v_category.archived_at is not null
       and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id) then
      raise exception 'A categoria escolhida está arquivada.' using errcode = '22023';
    end if;
  end if;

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

create trigger recurrences_validate
  before insert or update on public.recurrences
  for each row execute function private.validate_recurrence();

-- -----------------------------------------------------------------------------
-- Histórico: recorrências também entram no audit_log
-- -----------------------------------------------------------------------------
alter table public.audit_log drop constraint audit_log_entity_check;
alter table public.audit_log add constraint audit_log_entity_check
  check (entity in ('transaction', 'account', 'recurrence'));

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
    elsif v_entity = 'account' and (v_old ->> 'archived_at') is null and (v_new ->> 'archived_at') is not null then
      v_action := 'archive';
    elsif v_entity = 'account' and (v_old ->> 'archived_at') is not null and (v_new ->> 'archived_at') is null then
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

create trigger recurrences_audit
  after insert or update on public.recurrences
  for each row execute function private.write_audit_log();

-- -----------------------------------------------------------------------------
-- Datas de ocorrência (função pura, testável com datas fixas)
-- -----------------------------------------------------------------------------
create function private.recurrence_dates(
  p_frequency public.recurrence_frequency,
  p_day smallint,
  p_month smallint,
  p_from date,
  p_until date,
  p_end date
)
returns setof date
language sql
immutable
set search_path = ''
as $$
  select d
  -- timestamp sem fuso: o cálculo de datas não depende do timezone da sessão.
  from generate_series(date_trunc('month', p_from::timestamp), p_until::timestamp, interval '1 month') as m(month_start)
  cross join lateral (
    -- Dia que não existe no mês (31 em abril, 29–31 em fevereiro) → último dia do mês.
    select (m.month_start::date + (least(
      p_day::int,
      extract(day from (m.month_start + interval '1 month' - interval '1 day'))::int
    ) - 1))::date as d
  ) x
  where (p_frequency = 'monthly' or extract(month from m.month_start)::int = p_month)
    and d >= p_from
    and d <= p_until
    and (p_end is null or d <= p_end)
  order by d
$$;

-- -----------------------------------------------------------------------------
-- Geração (idempotente)
-- -----------------------------------------------------------------------------
create function public.generate_recurring_transactions(p_workspace_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_until date;
  v_count integer := 0;
  v_rows integer;
  r public.recurrences;
  v_last date;
  v_from date;
begin
  -- security definer: autorização explícita (só quem pode lançar no ambiente).
  if not private.has_workspace_role(p_workspace_id, array['owner', 'editor']::public.workspace_role[]) then
    raise exception 'Sem permissão para gerar lançamentos neste ambiente.' using errcode = '42501';
  end if;

  v_until := private.workspace_today(p_workspace_id) + 31;

  for r in
    select rc.* from public.recurrences rc
    where rc.workspace_id = p_workspace_id
      and rc.paused_at is null
      and rc.ended_at is null
      and rc.generate_from <= v_until
      and (rc.end_on is null or rc.end_on >= rc.generate_from)
      -- Conta/categoria arquivada: não gera (o lançamento seria recusado).
      and not exists (
        select 1 from public.accounts a
        where a.archived_at is not null and a.id in (rc.account_id, rc.destination_account_id)
      )
      and not exists (
        select 1 from public.categories c where c.archived_at is not null and c.id = rc.category_id
      )
  loop
    select max(t.recurrence_on) into v_last from public.transactions t where t.recurrence_id = r.id;

    -- Após a última ocorrência, recomeça no período seguinte (evita duas no mesmo mês/ano
    -- quando o dia é alterado).
    v_from := r.generate_from;
    if v_last is not null then
      v_from := greatest(v_from, case r.frequency
        when 'monthly' then (date_trunc('month', v_last::timestamp) + interval '1 month')::date
        else (date_trunc('year', v_last::timestamp) + interval '1 year')::date
      end);
    end if;

    insert into public.transactions (
      workspace_id, type, status, description, amount_cents, account_id,
      destination_account_id, category_id, occurred_on, due_on, notes,
      recurrence_id, recurrence_on
    )
    select
      r.workspace_id, r.type, 'pending', r.description, r.amount_cents, r.account_id,
      r.destination_account_id, r.category_id, d, d, r.notes,
      r.id, d
    from private.recurrence_dates(r.frequency, r.day_of_month, r.month_of_year, v_from, v_until, r.end_on) as d
    on conflict (recurrence_id, recurrence_on) do nothing;
    get diagnostics v_rows = row_count;
    v_count := v_count + v_rows;
  end loop;

  return v_count;
end;
$$;

comment on function public.generate_recurring_transactions(uuid) is
  'Gera ocorrências pendentes das recorrências ativas que vencem até hoje + 31 dias. Idempotente. Só owner/editor.';

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
revoke all on function private.workspace_today(uuid) from public;
revoke all on function private.recurrence_dates(public.recurrence_frequency, smallint, smallint, date, date, date) from public;
revoke all on function private.validate_recurrence() from public;
revoke all on function public.generate_recurring_transactions(uuid) from public, anon;
grant execute on function public.generate_recurring_transactions(uuid) to authenticated;

revoke all on public.recurrences from anon, authenticated;
grant select on public.recurrences to authenticated;
grant insert (
  workspace_id, type, description, amount_cents, account_id, destination_account_id,
  category_id, frequency, day_of_month, month_of_year, start_on, end_on, notes
) on public.recurrences to authenticated;
grant update (
  description, amount_cents, account_id, destination_account_id, category_id, frequency,
  day_of_month, month_of_year, start_on, end_on, notes, paused_at, ended_at
) on public.recurrences to authenticated;
grant all on public.recurrences to service_role;
-- transactions.recurrence_id/recurrence_on ficam fora dos grants de insert/update: só o banco grava.

create policy "recurrences_select_member"
  on public.recurrences for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy "recurrences_insert_editor"
  on public.recurrences for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));
create policy "recurrences_update_editor"
  on public.recurrences for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]))
  with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]));

-- =============================================================================
-- ROLLBACK (manual; perde o vínculo das ocorrências geradas, que continuam como avulsas)
-- -----------------------------------------------------------------------------
-- drop function if exists public.generate_recurring_transactions(uuid);
-- drop function if exists private.recurrence_dates(public.recurrence_frequency, smallint, smallint, date, date, date);
-- alter table public.transactions drop constraint if exists transactions_recurrence_unique,
--   drop constraint if exists transactions_recurrence_pair,
--   drop constraint if exists transactions_recurrence_fk,
--   drop column if exists recurrence_on, drop column if exists recurrence_id;
-- drop table if exists public.recurrences;
-- drop function if exists private.validate_recurrence();
-- drop function if exists private.workspace_today(uuid);
-- drop type if exists public.recurrence_frequency;
-- (audit_log: restaurar check sem 'recurrence' após remover essas linhas, e a versão
--  anterior de private.write_audit_log de 20261224130000_finance_core.sql)
-- =============================================================================
