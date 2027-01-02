-- =============================================================================
-- Estorno, transferência entre ambientes, importação e exclusão de conta (15 verificações).
-- Formato e execução: ver 001_workspaces.sql  ·  npm run db:test
-- =============================================================================
do $test$
declare
  out text[] := '{}';
  ua constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  ub constant uuid := 'bbbbbbbb-0000-4000-8000-000000000002';
  ws_p uuid;
  ws_m uuid;
  ws_b uuid;
  bank_p uuid;
  bank_m uuid;
  bank_b uuid;
  cat uuid;
  buy uuid;
  rev uuid;
  grp uuid;
begin
  create extension if not exists pgtap with schema extensions;
  perform set_config('search_path', 'public, extensions', true);

  out := out || plan(15);

  insert into auth.users (id, email, aud, role) values
    (ua, 'usuario-a@teste.invalid', 'authenticated', 'authenticated'),
    (ub, 'usuario-b@teste.invalid', 'authenticated', 'authenticated');

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  select id into ws_b from public.create_workspace('personal', 'Pessoal B');
  insert into public.accounts (workspace_id, name) values (ws_b, 'Conta B') returning id into bank_b;

  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  select id into ws_p from public.create_workspace('personal', 'Pessoal A');
  select id into ws_m from public.create_workspace('mei', 'MEI A');
  insert into public.accounts (workspace_id, name, initial_balance_cents) values (ws_p, 'Corrente', 100000) returning id into bank_p;
  insert into public.accounts (workspace_id, name) values (ws_m, 'Conta PJ') returning id into bank_m;
  select id into cat from public.categories where workspace_id = ws_p and kind = 'expense' and name = 'Compras';

  -- ---------------------------------------------------------------- estorno
  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id,
    occurred_on, paid_on) values (ws_p, 'expense', 'paid', 'Tênis', 30000, bank_p, cat, '2026-11-10', '2026-11-10')
    returning id into buy;
  select id into rev from public.create_reversal(buy, 10000, '2026-12-15');

  out := out || results_eq(
    format($$ select type::text, description, category_id, reversal_of_id from public.transactions where id = %L $$, rev),
    format($$ values ('expense'::text, 'Estorno: Tênis'::text, %L::uuid, %L::uuid) $$, cat, buy),
    'estorno é nova movimentação ligada, mesmo tipo e categoria');
  out := out || is(
    (select current_balance_cents from public.account_balances where account_id = bank_p), 80000::bigint,
    'saldo: 1.000 − 300 + 100 de estorno = 800');
  out := out || results_eq(
    format($$ select month, total_cents from public.report_paid_totals(%L, '2026-11-01', '2026-12-31') where category_id = %L $$, ws_p, cat),
    $$ values ('2026-11-01'::date, 30000::bigint), ('2026-12-01', -10000) $$,
    'relatório: despesa de 300 em nov e −100 em dez (mês do estorno)');
  out := out || throws_ok(
    format($$ select public.create_reversal(%L, 20001, '2026-12-16') $$, buy),
    '22023', null, 'estornos não passam do valor original (restam 200,00)');
  out := out || throws_ok(
    format($$ select public.create_reversal(%L, 100, '2026-12-16') $$, rev),
    '22023', null, 'não se estorna um estorno');
  out := out || throws_ok(
    format($$ update public.transactions set status = 'canceled' where id = %L $$, buy),
    '55000', null, 'original com estorno ativo não é cancelada');
  update public.transactions set status = 'canceled' where id = rev;
  update public.transactions set status = 'canceled' where id = buy;
  out := out || is((select status::text from public.transactions where id = buy), 'canceled',
    'cancelando o estorno, a original pode ser cancelada');

  -- ---------------------------------------------------------------- transferência entre ambientes
  grp := public.create_workspace_transfer(bank_p, bank_m, 25000, '2026-12-20', 'Aporte no MEI');
  out := out || results_eq(
    format($$ select workspace_id, transfer_direction::text, amount_cents from public.transactions
              where transfer_group = %L order by transfer_direction $$, grp),
    format($$ values (%L::uuid, 'in'::text, 25000::bigint), (%L::uuid, 'out', 25000) $$, ws_m, ws_p),
    'dois lados ligados, um em cada ambiente');
  out := out || is(
    (select current_balance_cents from public.account_balances where account_id = bank_p)
      || ' / ' || (select current_balance_cents from public.account_balances where account_id = bank_m),
    '75000 / 25000', 'saldos: sai do Pessoal, entra no MEI');
  out := out || is(
    (select count(*)::int from public.report_paid_totals(ws_m, '2026-12-01', '2026-12-31'))
      + (select count(*)::int from public.mei_revenue_totals(ws_m, '2026-12-01', '2026-12-31')),
    0, 'não vira receita nem faturamento no MEI');
  out := out || throws_ok(
    format($$ update public.transactions set amount_cents = 1 where transfer_group = %L and transfer_direction = 'in' $$, grp),
    '55000', null, 'valor da transferência entre ambientes não muda');
  update public.transactions set status = 'canceled' where transfer_group = grp and transfer_direction = 'in';
  out := out || is(
    (select count(*)::int from public.transactions where transfer_group = grp and status = 'canceled'), 2,
    'cancelar um lado cancela os dois');
  out := out || throws_ok(
    format($$ select public.create_workspace_transfer(%L, %L, 100, '2026-12-20', 'Invasão') $$, bank_p, bank_b),
    '42501', null, 'não transfere para ambiente de outra pessoa');

  -- ---------------------------------------------------------------- importação
  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id,
    occurred_on, paid_on, import_ref) values (ws_p, 'expense', 'paid', 'Padaria', 1200, bank_p, cat, '2026-12-21', '2026-12-21', 'FIT-1');
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id,
               occurred_on, paid_on, import_ref) values (%L, 'expense', 'paid', 'Padaria', 1200, %L, %L, '2026-12-21', '2026-12-21', 'FIT-1') $$,
           ws_p, bank_p, cat),
    '23505', null, 'a mesma linha de extrato não entra duas vezes');

  -- ---------------------------------------------------------------- exclusão de conta
  perform public.delete_my_account('EXCLUIR');
  reset role;
  out := out || is(
    (select count(*)::int from public.workspaces where id in (ws_p, ws_m))
      + (select count(*)::int from auth.users where id = ua)
      + (select count(*)::int from public.transactions where workspace_id in (ws_p, ws_m)),
    0, 'excluir a conta apaga ambientes, movimentações e o usuário; o outro usuário fica');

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
