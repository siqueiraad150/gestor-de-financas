-- =============================================================================
-- Cartões de crédito e faturas (20 verificações).
-- Formato e execução: ver 001_workspaces.sql  ·  npm run db:test
-- =============================================================================
do $test$
declare
  out text[] := '{}';
  ua constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  ub constant uuid := 'bbbbbbbb-0000-4000-8000-000000000002';
  ws uuid;
  bank uuid;
  card uuid;
  food uuid;
  salary uuid;
  tx uuid;
  grp uuid;
begin
  create extension if not exists pgtap with schema extensions;
  perform set_config('search_path', 'public, extensions', true);

  out := out || plan(20);

  -- ---------------------------------------------------------------- datas (fecha 3, vence 10)
  out := out || results_eq(
    $$ select private.card_invoice_for_purchase(d, 3, 10)
       from unnest(array['2026-12-15', '2027-01-02', '2027-01-03']::date[]) as d $$,
    $$ values ('2027-01-10'::date), ('2027-01-10'), ('2027-02-10') $$,
    'compra antes do fechamento fica na fatura do mês; no dia do fechamento vai para a seguinte'
  );
  out := out || results_eq(
    $$ select private.card_invoice_for_purchase(d, 25, 5)
       from unnest(array['2026-12-10', '2026-12-26']::date[]) as d $$,
    $$ values ('2027-01-05'::date), ('2027-02-05') $$,
    'vencimento menor que o fechamento: vence no mês seguinte ao fechamento'
  );
  out := out || is(
    private.card_invoice_for_purchase('2027-02-27', 31, 7), '2027-03-07'::date,
    'fechamento dia 31 em fevereiro = dia 28'
  );
  out := out || results_eq(
    $$ select private.card_invoice_for_payment(d, 3, 10)
       from unnest(array['2027-01-08', '2027-01-12', '2027-01-02']::date[]) as d $$,
    $$ values ('2027-01-10'::date), ('2027-01-10'), ('2026-12-10') $$,
    'pagamento sem fatura informada quita a última fatura que fechou'
  );

  -- ---------------------------------------------------------------- dados
  insert into auth.users (id, email, aud, role) values
    (ua, 'usuario-a@teste.invalid', 'authenticated', 'authenticated'),
    (ub, 'usuario-b@teste.invalid', 'authenticated', 'authenticated');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);

  select id into ws from public.create_workspace('personal', 'Pessoal');
  select id into food from public.categories where workspace_id = ws and name = 'Alimentação';
  select id into salary from public.categories where workspace_id = ws and name = 'Salário';
  insert into public.accounts (workspace_id, name, initial_balance_cents) values (ws, 'Corrente', 300000)
    returning id into bank;
  insert into public.accounts (workspace_id, name, kind, card_closing_day, card_due_day, card_limit_cents)
    values (ws, 'Nubank', 'credit_card', 3, 10, 500000) returning id into card;

  out := out || throws_ok(
    format($$ insert into public.accounts (workspace_id, name, kind) values (%L, 'Sem dias', 'credit_card') $$, ws),
    '23514', null, 'cartão exige dia de fechamento e de vencimento'
  );
  out := out || throws_ok(
    format($$ insert into public.accounts (workspace_id, name, card_closing_day, card_due_day) values (%L, 'Conta', 3, 10) $$, ws),
    '23514', null, 'conta comum não tem dias de cartão'
  );
  out := out || throws_ok(
    format($$ insert into public.accounts (workspace_id, name, kind, card_closing_day, card_due_day, initial_balance_cents)
              values (%L, 'Com saldo', 'credit_card', 3, 10, -1000) $$, ws),
    '23514', null, 'saldo inicial do cartão é zero'
  );
  out := out || throws_ok(
    format($$ update public.accounts set kind = 'checking', card_closing_day = null, card_due_day = null where id = %L $$, card),
    '22023', null, 'o tipo cartão não pode ser trocado'
  );

  -- ---------------------------------------------------------------- compra
  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id, occurred_on, due_on)
    values (ws, 'expense', 'pending', 'Mercado', 30000, card, food, '2026-12-15', '2026-12-20')
    returning id into tx;
  out := out || results_eq(
    format($$ select status::text, paid_on, due_on, invoice_on from public.transactions where id = %L $$, tx),
    $$ values ('paid', '2026-12-15'::date, null::date, '2027-01-10'::date) $$,
    'compra no cartão é realizada na data da compra e cai na fatura 10/01'
  );

  update public.transactions set occurred_on = '2027-01-05' where id = tx;
  out := out || is(
    (select invoice_on from public.transactions where id = tx), '2027-02-10'::date,
    'mudar a data da compra recalcula a fatura'
  );
  update public.transactions set occurred_on = '2026-12-15' where id = tx;

  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id, occurred_on, paid_on)
              values (%L, 'income', 'paid', 'Estorno', 100, %L, %L, current_date, current_date) $$, ws, card, salary),
    '22023', null, 'cartão não recebe receita'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, destination_account_id, occurred_on, paid_on)
              values (%L, 'transfer', 'paid', 'Saque', 100, %L, %L, current_date, current_date) $$, ws, card, bank),
    '22023', null, 'cartão não é origem de transferência'
  );

  -- ---------------------------------------------------------------- parcelas
  grp := public.create_installment_purchase(ws, card, food, 'Geladeira', 10000, 3, '2027-01-31', null);
  out := out || results_eq(
    format($$ select installment_number::int, amount_cents, occurred_on, invoice_on
              from public.transactions where installment_group = %L order by installment_number $$, grp),
    $$ values (1, 3334::bigint, '2027-01-31'::date, '2027-02-10'::date),
              (2, 3333::bigint, '2027-02-28'::date, '2027-03-10'::date),
              (3, 3333::bigint, '2027-03-31'::date, '2027-04-10'::date) $$,
    'R$ 100,00 em 3x: centavos exatos, uma parcela por mês a partir da data original'
  );
  out := out || throws_ok(
    format($$ select public.create_installment_purchase(%L, %L, %L, 'X', 10000, 3, current_date) $$, ws, bank, food),
    '22023', null, 'parcelamento só no cartão'
  );
  out := out || throws_ok(
    format($$ select public.create_installment_purchase(%L, %L, %L, 'X', 2, 3, current_date) $$, ws, card, food),
    '22023', null, 'cada parcela precisa ter pelo menos 1 centavo'
  );

  -- ---------------------------------------------------------------- pagamento
  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, destination_account_id, occurred_on, paid_on)
    values (ws, 'transfer', 'paid', 'Fatura', 30000, bank, card, '2027-01-12', '2027-01-12')
    returning id into tx;
  out := out || is(
    (select invoice_on from public.transactions where id = tx), '2027-01-10'::date,
    'pagamento em 12/01 quita a fatura de 10/01'
  );
  out := out || results_eq(
    format($$ select account_id, current_balance_cents from public.account_balances
              where account_id in (%L, %L) order by account_id = %L desc $$, card, bank, card),
    format($$ values (%L::uuid, -10000::bigint), (%L::uuid, 270000::bigint) $$, card, bank),
    'saldos: cartão deve só as parcelas; conta perdeu o valor da fatura'
  );
  out := out || results_eq(
    $$ select coalesce(sum(total_cents), 0)::bigint from public.report_paid_totals(
         (select id from public.workspaces limit 1), '2026-01-01', '2027-12-31') where type = 'expense' $$,
    $$ values (40000::bigint) $$,
    'pagamento da fatura não duplica a despesa (só compras: 300 + 100)'
  );

  out := out || throws_ok(
    format($$ insert into public.recurrences (workspace_id, type, description, amount_cents, account_id, category_id, day_of_month, start_on)
              values (%L, 'income', 'Errada', 100, %L, %L, 5, current_date) $$, ws, card, salary),
    '22023', null, 'recorrência no cartão só de despesa'
  );

  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  out := out || throws_ok(
    format($$ select public.create_installment_purchase(%L, %L, %L, 'Invasão', 10000, 2, current_date) $$, ws, card, food),
    '22023', null, 'usuário de fora não enxerga o cartão (nem cria parcelas)'
  );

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
