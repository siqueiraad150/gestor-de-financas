-- =============================================================================
-- Data de referência das movimentações (7 verificações).
-- Formato e execução: ver 001_workspaces.sql  ·  npm run db:test
-- =============================================================================
do $test$
declare
  out text[] := '{}';
  ua constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  ws uuid;
  acc uuid;
  cat uuid;
  tx_paid uuid;
  tx_due uuid;
  tx_nodue uuid;
begin
  create extension if not exists pgtap with schema extensions;
  perform set_config('search_path', 'public, extensions', true);

  out := out || plan(7);

  insert into auth.users (id, email, aud, role) values (ua, 'usuario-a@teste.invalid', 'authenticated', 'authenticated');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);

  select id into ws from public.create_workspace('personal', 'Pessoal');
  select id into cat from public.categories where workspace_id = ws and name = 'Moradia';
  insert into public.accounts (workspace_id, name) values (ws, 'Corrente') returning id into acc;

  -- Lançada em 28/11, paga em 05/12
  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id, occurred_on, paid_on)
    values (ws, 'expense', 'paid', 'Aluguel', 150000, acc, cat, '2026-11-28', '2026-12-05') returning id into tx_paid;
  -- Pendente com vencimento em 10/01
  insert into public.transactions (workspace_id, type, description, amount_cents, account_id, category_id, occurred_on, due_on)
    values (ws, 'expense', 'Luz', 20000, acc, cat, '2026-12-20', '2027-01-10') returning id into tx_due;
  -- Pendente sem vencimento
  insert into public.transactions (workspace_id, type, description, amount_cents, account_id, category_id, occurred_on)
    values (ws, 'expense', 'Reembolso', 5000, acc, cat, '2026-12-15') returning id into tx_nodue;

  out := out || results_eq(
    format($$ select reference_on from public.transactions where id = %L $$, tx_paid),
    $$ values ('2026-12-05'::date) $$,
    'paga: referência é a data do pagamento (lançada em novembro, entra em dezembro)'
  );
  out := out || results_eq(
    format($$ select reference_on from public.transactions where id = %L $$, tx_due),
    $$ values ('2027-01-10'::date) $$,
    'pendente com vencimento: referência é o vencimento'
  );
  out := out || results_eq(
    format($$ select reference_on from public.transactions where id = %L $$, tx_nodue),
    $$ values ('2026-12-15'::date) $$,
    'pendente sem vencimento: referência é a data do lançamento'
  );

  -- Pagar a pendente muda o mês de referência para o do pagamento
  update public.transactions set status = 'paid', paid_on = '2026-12-28' where id = tx_due;
  out := out || results_eq(
    format($$ select reference_on from public.transactions where id = %L $$, tx_due),
    $$ values ('2026-12-28'::date) $$,
    'ao pagar, a referência passa a ser a data do pagamento'
  );

  -- Cancelar mantém a data que tinha
  update public.transactions set status = 'canceled' where id = tx_paid;
  out := out || results_eq(
    format($$ select reference_on from public.transactions where id = %L $$, tx_paid),
    $$ values ('2026-12-05'::date) $$,
    'cancelada mantém a referência (continua no mesmo mês, marcada como cancelada)'
  );

  out := out || throws_ok(
    format($$ update public.transactions set reference_on = '2020-01-01' where id = %L $$, tx_nodue),
    '428C9', null,
    'navegador não escreve a data de referência (coluna gerada pelo banco)'
  );
  out := out || results_eq(
    format($$ select count(*)::int from public.transactions
              where workspace_id = %L and reference_on between '2026-12-01' and '2026-12-31' $$, ws),
    $$ values (3) $$,
    'consulta de dezembro traz as três movimentações de dezembro'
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
