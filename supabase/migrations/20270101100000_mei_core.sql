-- =============================================================================
-- Fase 4 — Gestão MEI
--
-- O sistema ORGANIZA informações; não emite nota, não calcula imposto e não
-- substitui contador nem portal do governo (CLAUDE.md §6, README §6).
--
-- 1. fiscal_parameters — parâmetros legais versionados, com fonte e data de
--    verificação. Só leitura para usuários; mudam por migration revisável.
--    Verificado em 2027-01-01:
--      - Teto de receita bruta anual do MEI: R$ 81 mil até 2026; R$ 110 mil em
--        2027; R$ 140 mil em 2028 — Lei Complementar nº 238, de 21/10/2026,
--        conforme https://www.gov.br/memp/pt-br/prospera-mei/teto-do-mei
--        (página "Modificado em 18/11/2026").
--      - DAS: pagamento até o dia 20 de cada mês (Receita Federal / Simples
--        Nacional). Aqui: competência M vence no dia 20 de M+1.
--      - DASN-SIMEI: entrega até 31 de maio do ano seguinte
--        (https://www.gov.br/empresas-e-negocios/pt-br/empreendedor/perguntas-frequentes/dasn-simei-declaracao/qual-e-o-prazo-de).
--    NÃO codificado (não confirmado na página oficial): tolerância de 20% de
--    excesso e limite proporcional no ano de abertura. A interface só alerta e
--    manda confirmar com o contador.
--
-- 2. business_profiles — dados do negócio (um por ambiente MEI).
-- 3. clients — clientes do MEI (CPF/CNPJ opcional, validado).
-- 4. transactions: client_id, payment_method, revenue_kind.
--    Regra (CLAUDE.md §5.7 e README §6): o meio (PIX etc.) não define a
--    natureza. Só recebimentos classificados como comércio, indústria ou
--    serviços contam como faturamento; transferência própria/aporte, empréstimo,
--    estorno recebido e "outra origem" não contam. Sem classificação = fora do
--    faturamento, com aviso na tela (nada é presumido).
--      ex.: PIX R$ 500 "services"     → faturamento de serviços
--           PIX R$ 2.000 "own_funds"  → não é faturamento
--           PIX R$ 300 sem classificar → fora, aparece em "a classificar"
-- 5. fiscal_notes — CONTROLE de notas emitidas em outro sistema (número, data,
--    cliente, valor, situação). Cancelar não apaga. Recebimento com nota ativa
--    vinculada conta como "com documento fiscal" no relatório mensal.
-- 6. mei_obligations — DAS, DASN-SIMEI e lembretes próprios; o vencimento de
--    DAS/DASN é calculado pelo banco a partir dos parâmetros.
-- 7. mei_revenue_totals() — receita bruta por mês de RECEBIMENTO (paid_on),
--    natureza e com/sem documento. Pendentes e cancelados ficam fora.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Parâmetros fiscais
-- -----------------------------------------------------------------------------
create table public.fiscal_parameters (
  id uuid primary key default gen_random_uuid(),
  key text not null check (key in ('mei_annual_revenue_limit', 'das_due_day', 'dasn_simei_due_month_day')),
  valid_from date not null,
  value bigint not null check (value >= 0),
  unit text not null check (unit in ('cents', 'day_of_month', 'month_day')),
  legal_basis text not null check (char_length(legal_basis) between 1 and 300),
  source_url text not null check (source_url ~ '^https://'),
  verified_on date not null,
  notes text check (notes is null or char_length(notes) <= 500),
  unique (key, valid_from)
);

comment on table public.fiscal_parameters is
  'Parâmetros legais versionados (valor vale a partir de valid_from). Cada linha registra a base legal, a fonte oficial e a data de verificação. Só leitura para usuários.';

alter table public.fiscal_parameters enable row level security;
create policy "fiscal_parameters_read" on public.fiscal_parameters for select to authenticated using (true);
revoke all on public.fiscal_parameters from anon, authenticated;
grant select on public.fiscal_parameters to authenticated;
grant all on public.fiscal_parameters to service_role;

insert into public.fiscal_parameters (key, valid_from, value, unit, legal_basis, source_url, verified_on, notes) values
  ('mei_annual_revenue_limit', '2018-01-01', 8100000, 'cents',
   'LC 123/2006, art. 18-A, §1º (redação da LC 155/2016)',
   'https://www.gov.br/memp/pt-br/prospera-mei/teto-do-mei', '2027-01-01',
   'Teto anterior de R$ 81 mil, citado pela página oficial.'),
  ('mei_annual_revenue_limit', '2027-01-01', 11000000, 'cents',
   'Lei Complementar nº 238, de 21 de outubro de 2026',
   'https://www.gov.br/memp/pt-br/prospera-mei/teto-do-mei', '2027-01-01',
   'Página oficial (modificada em 18/11/2026): teto de R$ 110 mil em 2027.'),
  ('mei_annual_revenue_limit', '2028-01-01', 14000000, 'cents',
   'Lei Complementar nº 238, de 21 de outubro de 2026',
   'https://www.gov.br/memp/pt-br/prospera-mei/teto-do-mei', '2027-01-01',
   'Página oficial (modificada em 18/11/2026): teto de R$ 140 mil em 2028.'),
  ('das_due_day', '2018-01-01', 20, 'day_of_month',
   'Resolução CGSN nº 140/2018 (pagamento do DAS até o dia 20 do mês seguinte)',
   'https://www8.receita.fazenda.gov.br/simplesnacional/noticias/NoticiaCompleta.aspx?id=20c032af-6c37-4dd1-b1f6-b08d6b2fbd48',
   '2027-01-01', 'Se o dia 20 não for dia útil, confira a data no PGMEI.'),
  ('dasn_simei_due_month_day', '2018-01-01', 531, 'month_day',
   'Resolução CGSN nº 140/2018 (DASN-SIMEI até 31 de maio do ano seguinte)',
   'https://www.gov.br/empresas-e-negocios/pt-br/empreendedor/perguntas-frequentes/dasn-simei-declaracao/qual-e-o-prazo-de',
   '2027-01-01', 'Prazo até 23h59 de 31 de maio.');

-- Valor vigente numa data (o mais recente com valid_from <= data).
create function private.fiscal_parameter(p_key text, p_on date)
returns bigint
language sql
stable
set search_path = ''
as $$
  select f.value from public.fiscal_parameters f
  where f.key = p_key and f.valid_from <= p_on
  order by f.valid_from desc
  limit 1
$$;

-- -----------------------------------------------------------------------------
-- Validação de CPF/CNPJ (dígitos verificadores)
-- -----------------------------------------------------------------------------
create function private.valid_cpf(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  d int[];
  s int;
  r int;
  i int;
begin
  if p is null or p !~ '^\d{11}$' or p ~ '^(\d)\1{10}$' then
    return false;
  end if;
  d := array(select substr(p, g, 1)::int from generate_series(1, 11) g);
  s := 0;
  for i in 1..9 loop s := s + d[i] * (11 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  if r <> d[10] then return false; end if;
  s := 0;
  for i in 1..10 loop s := s + d[i] * (12 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  return r = d[11];
end;
$$;

create function private.valid_cnpj(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  d int[];
  w1 int[] := array[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  w2 int[] := array[6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  s int;
  r int;
  i int;
begin
  if p is null or p !~ '^\d{14}$' or p ~ '^(\d)\1{13}$' then
    return false;
  end if;
  d := array(select substr(p, g, 1)::int from generate_series(1, 14) g);
  s := 0;
  for i in 1..12 loop s := s + d[i] * w1[i]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end;
  if r <> d[13] then return false; end if;
  s := 0;
  for i in 1..13 loop s := s + d[i] * w2[i]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end;
  return r = d[14];
end;
$$;

-- Bloqueia uso fora do ambiente MEI.
create function private.assert_mei_workspace(p_workspace_id uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not exists (select 1 from public.workspaces w where w.id = p_workspace_id and w.kind = 'mei') then
    raise exception 'Disponível apenas no ambiente MEI.' using errcode = '22023';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Perfil do negócio
-- -----------------------------------------------------------------------------
create table public.business_profiles (
  id uuid not null default gen_random_uuid() unique,
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  legal_name text check (legal_name is null or char_length(legal_name) between 1 and 150),
  trade_name text check (trade_name is null or char_length(trade_name) between 1 and 150),
  cnpj text check (cnpj is null or private.valid_cnpj(cnpj)),
  opened_on date check (opened_on between '1900-01-01' and '9999-12-31'),
  activity text check (activity is null or char_length(activity) between 1 and 300),
  does_commerce boolean not null default false,
  does_industry boolean not null default false,
  does_services boolean not null default false,
  city text check (city is null or char_length(city) between 1 and 100),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  has_employee boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.business_profiles is 'Dados do negócio informados pelo usuário (um por ambiente MEI). A elegibilidade da atividade não é validada pelo sistema.';

alter table public.business_profiles enable row level security;

create trigger business_profiles_set_updated_at
  before update on public.business_profiles
  for each row execute function private.set_updated_at();

create function private.validate_business_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.assert_mei_workspace(new.workspace_id);
  new.legal_name := nullif(trim(new.legal_name), '');
  new.trade_name := nullif(trim(new.trade_name), '');
  new.activity := nullif(trim(new.activity), '');
  new.city := nullif(trim(new.city), '');
  return new;
end;
$$;

create trigger business_profiles_validate
  before insert or update on public.business_profiles
  for each row execute function private.validate_business_profile();

-- -----------------------------------------------------------------------------
-- 3. Clientes
-- -----------------------------------------------------------------------------
create type public.client_kind as enum ('person', 'company');

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind public.client_kind not null default 'person',
  name text not null check (char_length(name) between 1 and 150),
  document text check (document is null or document ~ '^\d{11}$|^\d{14}$'),
  email text check (email is null or (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  phone text check (phone is null or char_length(phone) between 1 and 30),
  notes text check (notes is null or char_length(notes) <= 1000),
  archived_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  constraint clients_document_kind check (
    document is null
    or (kind = 'person' and private.valid_cpf(document))
    or (kind = 'company' and private.valid_cnpj(document))
  )
);

comment on table public.clients is 'Clientes do MEI. Nunca excluídos: arquivados saem das listas de escolha.';

create unique index clients_document_unique on public.clients (workspace_id, document)
  where document is not null and archived_at is null;
create index clients_workspace_idx on public.clients (workspace_id, name);

alter table public.clients enable row level security;

create trigger clients_set_updated_at
  before update on public.clients
  for each row execute function private.set_updated_at();

create function private.validate_client()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.assert_mei_workspace(new.workspace_id);
    new.created_by := (select auth.uid());
  end if;
  new.name := trim(new.name);
  new.email := nullif(lower(trim(new.email)), '');
  new.phone := nullif(trim(new.phone), '');
  return new;
end;
$$;

create trigger clients_validate
  before insert or update on public.clients
  for each row execute function private.validate_client();

-- -----------------------------------------------------------------------------
-- 4. Recebimentos: cliente, meio e natureza
-- -----------------------------------------------------------------------------
create type public.payment_method as enum ('pix', 'cash', 'bank_transfer', 'card', 'boleto', 'other');
create type public.revenue_kind as enum (
  'commerce', 'industry', 'services',            -- faturamento (receita bruta)
  'own_funds', 'loan', 'refund', 'other_non_revenue' -- não é faturamento
);

alter table public.transactions
  add column client_id uuid,
  add column payment_method public.payment_method,
  add column revenue_kind public.revenue_kind,
  add constraint transactions_client_fk
    foreign key (workspace_id, client_id) references public.clients (workspace_id, id);

create index transactions_client_idx on public.transactions (workspace_id, client_id) where client_id is not null;

comment on column public.transactions.revenue_kind is
  'MEI: natureza do recebimento. commerce/industry/services contam como faturamento; os demais não. Nulo = não classificado (fora do faturamento).';

create function private.validate_transaction_mei()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind public.workspace_kind;
begin
  if new.client_id is null and new.revenue_kind is null then
    return new;
  end if;
  select w.kind into v_kind from public.workspaces w where w.id = new.workspace_id;
  if v_kind <> 'mei' then
    raise exception 'Cliente e natureza do recebimento existem só no ambiente MEI.' using errcode = '22023';
  end if;
  if new.type <> 'income' then
    raise exception 'Cliente e natureza valem só para recebimentos.' using errcode = '22023';
  end if;
  if new.client_id is not null
     and (tg_op = 'INSERT' or new.client_id is distinct from old.client_id)
     and exists (select 1 from public.clients c where c.id = new.client_id and c.archived_at is not null) then
    raise exception 'O cliente escolhido está arquivado.' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger transactions_validate_mei
  before insert or update on public.transactions
  for each row execute function private.validate_transaction_mei();

grant insert (client_id, payment_method, revenue_kind) on public.transactions to authenticated;
grant update (client_id, payment_method, revenue_kind) on public.transactions to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Notas fiscais (controle)
-- -----------------------------------------------------------------------------
create type public.fiscal_note_kind as enum ('nfse', 'nfe', 'nfce', 'other');
create type public.fiscal_note_status as enum ('issued', 'canceled');

create table public.fiscal_notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind public.fiscal_note_kind not null default 'nfse',
  number text not null check (char_length(number) between 1 and 60),
  series text check (series is null or char_length(series) between 1 and 20),
  issued_on date not null check (issued_on between '1900-01-01' and '9999-12-31'),
  client_id uuid,
  amount_cents bigint not null check (amount_cents between 1 and 10000000000000),
  revenue_kind public.revenue_kind check (revenue_kind is null or revenue_kind in ('commerce', 'industry', 'services')),
  description text check (description is null or char_length(description) <= 300),
  verification_code text check (verification_code is null or char_length(verification_code) <= 100),
  status public.fiscal_note_status not null default 'issued',
  canceled_at timestamptz,
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 300),
  transaction_id uuid references public.transactions (id),
  document_id uuid references public.documents (id) on delete set null,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fiscal_notes_client_fk foreign key (workspace_id, client_id) references public.clients (workspace_id, id),
  constraint fiscal_notes_canceled check ((status = 'canceled') = (canceled_at is not null))
);

comment on table public.fiscal_notes is
  'Controle de notas emitidas fora do sistema (emissor oficial). O sistema não emite nota. Canceladas ficam no histórico.';

create unique index fiscal_notes_number_unique
  on public.fiscal_notes (workspace_id, kind, coalesce(series, ''), number);
create index fiscal_notes_issued_idx on public.fiscal_notes (workspace_id, issued_on);
create index fiscal_notes_transaction_idx on public.fiscal_notes (transaction_id) where transaction_id is not null;

alter table public.fiscal_notes enable row level security;

create trigger fiscal_notes_set_updated_at
  before update on public.fiscal_notes
  for each row execute function private.set_updated_at();

create function private.validate_fiscal_note()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_tx public.transactions;
begin
  if tg_op = 'INSERT' then
    perform private.assert_mei_workspace(new.workspace_id);
    new.created_by := (select auth.uid());
    if new.status = 'canceled' then
      raise exception 'Registre a nota como emitida; depois, se for o caso, cancele.' using errcode = '22023';
    end if;
  elsif old.status = 'canceled' then
    raise exception 'Nota cancelada não pode ser alterada.' using errcode = '55000';
  end if;

  new.number := trim(new.number);
  new.series := nullif(trim(new.series), '');

  if new.status = 'canceled' and (tg_op = 'INSERT' or old.status <> 'canceled') then
    new.canceled_at := now();
  end if;

  if new.transaction_id is not null
     and (tg_op = 'INSERT' or new.transaction_id is distinct from old.transaction_id) then
    select * into v_tx from public.transactions t where t.id = new.transaction_id;
    if v_tx.workspace_id is distinct from new.workspace_id or v_tx.type <> 'income' or v_tx.status = 'canceled' then
      raise exception 'Escolha um recebimento deste ambiente que não esteja cancelado.' using errcode = '22023';
    end if;
  end if;

  if new.document_id is not null
     and (tg_op = 'INSERT' or new.document_id is distinct from old.document_id)
     and not exists (select 1 from public.documents d where d.id = new.document_id and d.workspace_id = new.workspace_id) then
    raise exception 'O arquivo escolhido não é deste ambiente.' using errcode = '22023';
  end if;

  return new;
end;
$$;

create trigger fiscal_notes_validate
  before insert or update on public.fiscal_notes
  for each row execute function private.validate_fiscal_note();

-- -----------------------------------------------------------------------------
-- 6. Obrigações
-- -----------------------------------------------------------------------------
create type public.obligation_kind as enum ('das', 'dasn_simei', 'custom');

create table public.mei_obligations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind public.obligation_kind not null,
  -- DAS: 1º dia do mês de competência. DASN-SIMEI: 1º de janeiro do ano declarado.
  -- Lembrete próprio: data de vencimento.
  reference_on date not null check (reference_on between '1900-01-01' and '9999-12-31'),
  title text check (title is null or char_length(title) between 1 and 120),
  due_on date not null default current_date,
  done_on date check (done_on between '1900-01-01' and '9999-12-31'),
  amount_cents bigint check (amount_cents is null or amount_cents between 1 and 10000000000000),
  transaction_id uuid references public.transactions (id),
  notes text check (notes is null or char_length(notes) <= 500),
  canceled_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mei_obligations_title check ((kind = 'custom') = (title is not null))
);

comment on table public.mei_obligations is
  'Obrigações do MEI marcadas pelo usuário (DAS, DASN-SIMEI) e lembretes próprios. Vencimento de DAS/DASN calculado pelos fiscal_parameters.';

create unique index mei_obligations_unique on public.mei_obligations (workspace_id, kind, reference_on)
  where kind <> 'custom';
create index mei_obligations_due_idx on public.mei_obligations (workspace_id, due_on);

alter table public.mei_obligations enable row level security;

create trigger mei_obligations_set_updated_at
  before update on public.mei_obligations
  for each row execute function private.set_updated_at();

create function private.validate_mei_obligation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_md bigint;
begin
  if tg_op = 'INSERT' then
    perform private.assert_mei_workspace(new.workspace_id);
    new.created_by := (select auth.uid());
  elsif old.canceled_at is not null then
    raise exception 'Lembrete cancelado não pode ser alterado.' using errcode = '55000';
  end if;

  if new.kind <> 'custom' and new.canceled_at is not null then
    raise exception 'DAS e DASN-SIMEI não são cancelados; desmarque se registrou por engano.' using errcode = '22023';
  end if;

  new.title := nullif(trim(new.title), '');

  if new.kind = 'das' then
    new.reference_on := date_trunc('month', new.reference_on)::date;
    new.due_on := (new.reference_on + interval '1 month')::date
      + (private.fiscal_parameter('das_due_day', new.reference_on)::int - 1);
  elsif new.kind = 'dasn_simei' then
    new.reference_on := date_trunc('year', new.reference_on)::date;
    v_md := private.fiscal_parameter('dasn_simei_due_month_day', new.reference_on);
    new.due_on := make_date(extract(year from new.reference_on)::int + 1, (v_md / 100)::int, (v_md % 100)::int);
  else
    new.due_on := new.reference_on;
  end if;

  if new.transaction_id is not null
     and (tg_op = 'INSERT' or new.transaction_id is distinct from old.transaction_id)
     and not exists (
       select 1 from public.transactions t
       where t.id = new.transaction_id and t.workspace_id = new.workspace_id and t.type = 'expense'
     ) then
    raise exception 'Escolha uma despesa deste ambiente.' using errcode = '22023';
  end if;

  return new;
end;
$$;

create trigger mei_obligations_validate
  before insert or update on public.mei_obligations
  for each row execute function private.validate_mei_obligation();

-- -----------------------------------------------------------------------------
-- 7. Faturamento
-- -----------------------------------------------------------------------------
create function public.mei_revenue_totals(p_workspace_id uuid, p_from date, p_to date)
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
      select 1 from public.fiscal_notes n where n.transaction_id = t.id and n.status = 'issued'
    ) as with_document,
    sum(t.amount_cents)::bigint,
    count(*)::bigint
  from public.transactions t
  where t.workspace_id = p_workspace_id
    and t.type = 'income'
    and t.status = 'paid'
    and t.paid_on between p_from and p_to
  group by 1, 2, 3
  order by 1, 2, 3
$$;

comment on function public.mei_revenue_totals(uuid, date, date) is
  'Recebimentos pagos por mês do recebimento, natureza (nulo = não classificado) e com/sem nota ativa vinculada. Respeita RLS.';

-- -----------------------------------------------------------------------------
-- Histórico
-- -----------------------------------------------------------------------------
alter table public.audit_log drop constraint audit_log_entity_check;
alter table public.audit_log add constraint audit_log_entity_check
  check (entity in ('transaction', 'account', 'recurrence', 'budget', 'goal', 'goal_contribution', 'document',
                    'business_profile', 'client', 'fiscal_note', 'obligation'));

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
    when 'business_profiles' then 'business_profile'
    when 'clients' then 'client'
    when 'fiscal_notes' then 'fiscal_note'
    when 'mei_obligations' then 'obligation'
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

    if v_entity in ('transaction', 'fiscal_note') and (v_new ->> 'status') = 'canceled' and (v_old ->> 'status') <> 'canceled' then
      v_action := 'cancel';
    elsif v_entity in ('account', 'goal', 'client') and (v_old ->> 'archived_at') is null and (v_new ->> 'archived_at') is not null then
      v_action := 'archive';
    elsif v_entity in ('account', 'goal', 'client') and (v_old ->> 'archived_at') is not null and (v_new ->> 'archived_at') is null then
      v_action := 'unarchive';
    elsif v_entity = 'recurrence' and (v_old ->> 'ended_at') is null and (v_new ->> 'ended_at') is not null then
      v_action := 'cancel';
    elsif v_entity in ('goal_contribution', 'obligation') and (v_old ->> 'canceled_at') is null and (v_new ->> 'canceled_at') is not null then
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

create trigger business_profiles_audit after insert or update on public.business_profiles
  for each row execute function private.write_audit_log();
create trigger clients_audit after insert or update on public.clients
  for each row execute function private.write_audit_log();
create trigger fiscal_notes_audit after insert or update on public.fiscal_notes
  for each row execute function private.write_audit_log();
create trigger mei_obligations_audit after insert or update on public.mei_obligations
  for each row execute function private.write_audit_log();

-- -----------------------------------------------------------------------------
-- Privilégios e RLS
-- -----------------------------------------------------------------------------
revoke all on function private.fiscal_parameter(text, date) from public;
revoke all on function private.valid_cpf(text) from public;
revoke all on function private.valid_cnpj(text) from public;
revoke all on function private.assert_mei_workspace(uuid) from public;
revoke all on function private.validate_business_profile() from public;
revoke all on function private.validate_client() from public;
revoke all on function private.validate_transaction_mei() from public;
revoke all on function private.validate_fiscal_note() from public;
revoke all on function private.validate_mei_obligation() from public;
grant execute on function private.fiscal_parameter(text, date) to authenticated;
grant execute on function private.valid_cpf(text) to authenticated;
grant execute on function private.valid_cnpj(text) to authenticated;
grant execute on function private.assert_mei_workspace(uuid) to authenticated;

revoke all on function public.mei_revenue_totals(uuid, date, date) from public, anon;
grant execute on function public.mei_revenue_totals(uuid, date, date) to authenticated;

revoke all on public.business_profiles from anon, authenticated;
grant select on public.business_profiles to authenticated;
grant insert (workspace_id, legal_name, trade_name, cnpj, opened_on, activity, does_commerce, does_industry,
  does_services, city, state, has_employee) on public.business_profiles to authenticated;
grant update (legal_name, trade_name, cnpj, opened_on, activity, does_commerce, does_industry,
  does_services, city, state, has_employee) on public.business_profiles to authenticated;
grant all on public.business_profiles to service_role;

revoke all on public.clients from anon, authenticated;
grant select on public.clients to authenticated;
grant insert (workspace_id, kind, name, document, email, phone, notes) on public.clients to authenticated;
grant update (kind, name, document, email, phone, notes, archived_at) on public.clients to authenticated;
grant all on public.clients to service_role;

revoke all on public.fiscal_notes from anon, authenticated;
grant select on public.fiscal_notes to authenticated;
grant insert (workspace_id, kind, number, series, issued_on, client_id, amount_cents, revenue_kind, description,
  verification_code, transaction_id, document_id, notes) on public.fiscal_notes to authenticated;
grant update (kind, number, series, issued_on, client_id, amount_cents, revenue_kind, description,
  verification_code, status, cancel_reason, transaction_id, document_id, notes) on public.fiscal_notes to authenticated;
grant all on public.fiscal_notes to service_role;

revoke all on public.mei_obligations from anon, authenticated;
grant select on public.mei_obligations to authenticated;
grant insert (workspace_id, kind, reference_on, title, done_on, amount_cents, transaction_id, notes)
  on public.mei_obligations to authenticated;
grant update (reference_on, title, done_on, amount_cents, transaction_id, notes, canceled_at)
  on public.mei_obligations to authenticated;
grant all on public.mei_obligations to service_role;

do $$
declare
  t text;
begin
  foreach t in array array['business_profiles', 'clients', 'fiscal_notes', 'mei_obligations'] loop
    execute format('create policy %I on public.%I for select to authenticated using (private.is_workspace_member(workspace_id))',
      t || '_select_member', t);
    execute format($p$create policy %I on public.%I for insert to authenticated
      with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]))$p$,
      t || '_insert_editor', t);
    execute format($p$create policy %I on public.%I for update to authenticated
      using (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]))
      with check (private.has_workspace_role(workspace_id, array['owner', 'editor']::public.workspace_role[]))$p$,
      t || '_update_editor', t);
  end loop;
end
$$;

-- =============================================================================
-- ROLLBACK (manual; perde clientes, notas, obrigações e classificações)
-- -----------------------------------------------------------------------------
-- drop function if exists public.mei_revenue_totals(uuid, date, date);
-- drop table if exists public.mei_obligations, public.fiscal_notes;
-- alter table public.transactions drop constraint transactions_client_fk,
--   drop column client_id, drop column payment_method, drop column revenue_kind;
-- drop table if exists public.clients, public.business_profiles, public.fiscal_parameters;
-- drop type if exists public.obligation_kind, public.fiscal_note_status, public.fiscal_note_kind,
--   public.revenue_kind, public.payment_method, public.client_kind;
-- drop function if exists private.validate_mei_obligation(), private.validate_fiscal_note(),
--   private.validate_transaction_mei(), private.validate_client(), private.validate_business_profile(),
--   private.assert_mei_workspace(uuid), private.valid_cnpj(text), private.valid_cpf(text),
--   private.fiscal_parameter(text, date);
-- delete from public.audit_log where entity in ('business_profile', 'client', 'fiscal_note', 'obligation');
-- restaurar audit_log_entity_check e private.write_audit_log de 20261226140000_goals_plan.sql.
