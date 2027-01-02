-- =============================================================================
-- Gestão MEI: parâmetros, clientes, classificação, notas, obrigações (17 verificações).
-- Formato e execução: ver 001_workspaces.sql  ·  npm run db:test
-- =============================================================================
do $test$
declare
  out text[] := '{}';
  ua constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  ub constant uuid := 'bbbbbbbb-0000-4000-8000-000000000002';
  ws_p uuid;
  ws_m uuid;
  bank_p uuid;
  bank_m uuid;
  cat_in_m uuid;
  cat_out_m uuid;
  cli uuid;
  tx_service uuid;
  tx_personal uuid;
  note uuid;
begin
  create extension if not exists pgtap with schema extensions;
  perform set_config('search_path', 'public, extensions', true);

  out := out || plan(17);

  insert into auth.users (id, email, aud, role) values
    (ua, 'usuario-a@teste.invalid', 'authenticated', 'authenticated'),
    (ub, 'usuario-b@teste.invalid', 'authenticated', 'authenticated');

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  select id into ws_p from public.create_workspace('personal', 'Pessoal A');
  select id into ws_m from public.create_workspace('mei', 'MEI A');
  insert into public.accounts (workspace_id, name) values (ws_p, 'Corrente') returning id into bank_p;
  insert into public.accounts (workspace_id, name) values (ws_m, 'Conta PJ') returning id into bank_m;
  select id into cat_in_m from public.categories where workspace_id = ws_m and kind = 'income' limit 1;
  select id into cat_out_m from public.categories where workspace_id = ws_m and kind = 'expense' limit 1;

  -- ---------------------------------------------------------------- parâmetros
  out := out || is(private.fiscal_parameter('mei_annual_revenue_limit', '2026-12-31'), 8100000::bigint,
    'teto de 2026: R$ 81 mil');
  out := out || is(private.fiscal_parameter('mei_annual_revenue_limit', '2027-06-01'), 11000000::bigint,
    'teto de 2027: R$ 110 mil (LC 238/2026)');
  out := out || ok(private.valid_cnpj('11222333000181') and private.valid_cpf('52998224725')
    and not private.valid_cnpj('11222333000182') and not private.valid_cpf('11111111111'),
    'dígitos verificadores de CPF e CNPJ');

  -- ---------------------------------------------------------------- perfil e clientes
  out := out || throws_ok(
    format($$ insert into public.business_profiles (workspace_id, cnpj) values (%L, '11222333000182') $$, ws_m),
    '23514', null, 'perfil recusa CNPJ inválido');
  insert into public.business_profiles (workspace_id, legal_name, cnpj, does_services)
    values (ws_m, '  Ana Souza ME ', '11222333000181', true);
  out := out || is((select legal_name from public.business_profiles where workspace_id = ws_m), 'Ana Souza ME',
    'perfil do negócio salvo (nome sem espaços nas pontas)');

  out := out || throws_ok(
    format($$ insert into public.clients (workspace_id, name) values (%L, 'Cliente') $$, ws_p),
    '22023', null, 'cliente só existe no ambiente MEI');
  out := out || throws_ok(
    format($$ insert into public.clients (workspace_id, kind, name, document) values (%L, 'person', 'João', '52998224720') $$, ws_m),
    '23514', null, 'cliente recusa CPF inválido');
  insert into public.clients (workspace_id, kind, name, document) values (ws_m, 'person', 'João', '52998224725')
    returning id into cli;

  -- ---------------------------------------------------------------- classificação
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id,
               category_id, occurred_on, paid_on, revenue_kind)
             values (%L, 'income', 'paid', 'Salário', 1000, %L,
               (select id from public.categories where workspace_id = %L and kind = 'income' limit 1),
               '2027-01-05', '2027-01-05', 'services') $$, ws_p, bank_p, ws_p),
    '22023', null, 'natureza do recebimento não existe no Pessoal');
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id,
               category_id, occurred_on, paid_on, revenue_kind)
             values (%L, 'expense', 'paid', 'Material', 1000, %L, %L, '2027-01-05', '2027-01-05', 'services') $$,
           ws_m, bank_m, cat_out_m),
    '22023', null, 'natureza vale só para recebimentos');

  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id,
    occurred_on, paid_on, revenue_kind, client_id, payment_method) values
    (ws_m, 'income', 'paid', 'Site João', 50000, bank_m, cat_in_m, '2027-01-10', '2027-01-10', 'services', cli, 'pix')
    returning id into tx_service;
  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id,
    occurred_on, paid_on, due_on, revenue_kind, payment_method) values
    (ws_m, 'income', 'paid', 'Ajuste', 20000, bank_m, cat_in_m, '2027-01-12', '2027-01-12', null, 'services', 'pix'),
    (ws_m, 'income', 'paid', 'PIX da minha conta', 200000, bank_m, cat_in_m, '2027-01-15', '2027-01-15', null, 'own_funds', 'pix'),
    (ws_m, 'income', 'paid', 'PIX sem classificar', 30000, bank_m, cat_in_m, '2027-01-20', '2027-01-20', null, null, 'pix'),
    (ws_m, 'income', 'pending', 'A receber', 10000, bank_m, cat_in_m, '2027-01-25', null, '2027-01-30', 'services', null);

  -- ---------------------------------------------------------------- notas
  insert into public.fiscal_notes (workspace_id, kind, number, issued_on, client_id, amount_cents, revenue_kind, transaction_id)
    values (ws_m, 'nfse', ' 15 ', '2027-01-10', cli, 50000, 'services', tx_service) returning id into note;
  out := out || throws_ok(
    format($$ insert into public.fiscal_notes (workspace_id, kind, number, issued_on, amount_cents)
             values (%L, 'nfse', '15', '2027-01-11', 100) $$, ws_m),
    '23505', null, 'número de nota repetido é recusado');

  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id,
    occurred_on, paid_on) values (ws_p, 'income', 'paid', 'Pix pessoal', 100, bank_p,
    (select id from public.categories where workspace_id = ws_p and kind = 'income' limit 1), '2027-01-10', '2027-01-10')
    returning id into tx_personal;
  out := out || throws_ok(
    format($$ insert into public.fiscal_notes (workspace_id, number, issued_on, amount_cents, transaction_id)
             values (%L, '16', '2027-01-11', 100, %L) $$, ws_m, tx_personal),
    '22023', null, 'nota não se liga a recebimento de outro ambiente');

  out := out || results_eq(
    format($$ select revenue_kind::text, with_document, total_cents from public.mei_revenue_totals(%L, '2027-01-01', '2027-12-31')
              order by revenue_kind nulls last, with_document $$, ws_m),
    $$ values ('services'::text, false, 20000::bigint), ('services', true, 50000), ('own_funds', false, 200000),
              (null, false, 30000) $$,
    'faturamento: por natureza, com/sem nota; pendente fora; PIX próprio e não classificado separados');

  update public.fiscal_notes set status = 'canceled', cancel_reason = 'Valor errado' where id = note;
  out := out || is(
    (select with_document from public.mei_revenue_totals(ws_m, '2027-01-01', '2027-12-31')
      where revenue_kind = 'services' and total_cents = 70000),
    false, 'nota cancelada deixa o recebimento "sem documento"');
  out := out || throws_ok(
    format($$ update public.fiscal_notes set number = '99' where id = %L $$, note),
    '55000', null, 'nota cancelada não pode ser alterada');

  -- ---------------------------------------------------------------- obrigações
  insert into public.mei_obligations (workspace_id, kind, reference_on) values
    (ws_m, 'das', '2027-03-15'), (ws_m, 'dasn_simei', '2026-07-01');
  out := out || results_eq(
    format($$ select kind::text, reference_on, due_on from public.mei_obligations where workspace_id = %L order by kind $$, ws_m),
    $$ values ('das'::text, '2027-03-01'::date, '2027-04-20'::date), ('dasn_simei', '2026-01-01', '2027-05-31') $$,
    'DAS vence dia 20 do mês seguinte; DASN-SIMEI em 31/05 do ano seguinte');

  -- ---------------------------------------------------------------- isolamento
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  out := out || is(
    (select count(*)::int from public.clients) + (select count(*)::int from public.fiscal_notes)
      + (select count(*)::int from public.mei_obligations) + (select count(*)::int from public.business_profiles)
      + (select count(*)::int from public.mei_revenue_totals(ws_m, '2027-01-01', '2027-12-31')),
    0, 'outro usuário não vê clientes, notas, obrigações, perfil nem faturamento');
  out := out || throws_ok(
    format($$ insert into public.clients (workspace_id, name) values (%L, 'Invasor') $$, ws_m),
    '42501', null, 'outro usuário não cria cliente no ambiente alheio');

  out := out || array(select * from finish());

  raise exception using
    message = 'TAP-BEGIN' || chr(10)
      || array_to_string(
           array(select l from unnest(out) as l where l ~ '^(1\.\.|not ok|#)'), chr(10)
         ) || chr(10)
      || 'TAP-OK ' || (select count(*) from unnest(out) as l where l ~ '^ok ')::text || chr(10)
      || 'TAP-END',
    errcode = 'P0001';
end
$test$;
