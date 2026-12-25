-- =============================================================================
-- Relatórios: report_paid_totals (6 verificações).
-- Formato e execução: ver 001_workspaces.sql  ·  npm run db:test
-- =============================================================================
do $test$
declare
  out text[] := '{}';
  ua constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  ub constant uuid := 'bbbbbbbb-0000-4000-8000-000000000002';
  ws uuid;
  acc uuid;
  acc2 uuid;
  sal uuid;
  mor uuid;
  ali uuid;
begin
  create extension if not exists pgtap with schema extensions;
  perform set_config('search_path', 'public, extensions', true);

  out := out || plan(6);

  insert into auth.users (id, email, aud, role) values
    (ua, 'usuario-a@teste.invalid', 'authenticated', 'authenticated'),
    (ub, 'usuario-b@teste.invalid', 'authenticated', 'authenticated');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);

  select id into ws from public.create_workspace('personal', 'Pessoal');
  select id into sal from public.categories where workspace_id = ws and name = 'Salário';
  select id into mor from public.categories where workspace_id = ws and name = 'Moradia';
  select id into ali from public.categories where workspace_id = ws and name = 'Alimentação';
  insert into public.accounts (workspace_id, name) values (ws, 'Corrente') returning id into acc;
  insert into public.accounts (workspace_id, name) values (ws, 'Carteira') returning id into acc2;

  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id, occurred_on, paid_on, due_on) values
    (ws, 'income',  'paid',    'Salário',          500000, acc, sal, '2026-12-05', '2026-12-05', null),
    (ws, 'expense', 'paid',    'Mercado',           35025, acc, ali, '2026-12-10', '2026-12-10', null),
    (ws, 'expense', 'paid',    'Feira',             14975, acc, ali, '2026-12-12', '2026-12-12', null),
    -- lançada em dezembro, paga em janeiro: entra em janeiro
    (ws, 'expense', 'paid',    'Aluguel',          150000, acc, mor, '2026-12-28', '2027-01-03', null),
    -- pendente: fora
    (ws, 'expense', 'pending', 'Luz',                8990, acc, mor, '2026-12-20', null, '2026-12-30');
  -- cancelada: fora
  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id, occurred_on, paid_on)
    values (ws, 'expense', 'canceled', 'Cinema', 8000, acc, ali, '2026-12-18', '2026-12-18');
  -- transferência: fora
  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, destination_account_id, occurred_on, paid_on)
    values (ws, 'transfer', 'paid', 'Saque', 70000, acc, acc2, '2026-12-11', '2026-12-11');

  out := out || results_eq(
    format($$ select month, type::text, sum(total_cents)::bigint
              from public.report_paid_totals(%L, '2026-12-01', '2027-01-31')
              group by 1, 2 order by 1, 2 $$, ws),
    $$ values ('2026-12-01'::date, 'expense', 50000::bigint),
              ('2026-12-01'::date, 'income', 500000::bigint),
              ('2027-01-01'::date, 'expense', 150000::bigint) $$,
    'totais por mês do pagamento: pendente, cancelada e transferência ficam fora'
  );
  out := out || results_eq(
    format($$ select total_cents, transaction_count from public.report_paid_totals(%L, '2026-12-01', '2026-12-31')
              where category_id = %L $$, ws, ali),
    $$ values (50000::bigint, 2::bigint) $$,
    'por categoria: Alimentação soma as duas despesas pagas (a cancelada não entra)'
  );
  out := out || is_empty(
    format($$ select * from public.report_paid_totals(%L, '2026-12-01', '2026-12-31') where type = 'transfer' $$, ws),
    'transferência nunca aparece como receita ou despesa'
  );
  out := out || is_empty(
    format($$ select * from public.report_paid_totals(%L, '2026-11-01', '2026-11-30') $$, ws),
    'período sem pagamentos devolve vazio'
  );

  -- Outro usuário não vê os totais (RLS vale dentro da função)
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  out := out || is_empty(
    format($$ select * from public.report_paid_totals(%L, '2026-01-01', '2027-12-31') $$, ws),
    'usuário de fora do ambiente recebe zero linhas'
  );

  set local role anon;
  out := out || throws_ok(
    format($$ select * from public.report_paid_totals(%L, '2026-01-01', '2027-12-31') $$, ws),
    '42501', null,
    'anônimo não executa a função'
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
