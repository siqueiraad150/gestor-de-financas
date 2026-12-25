-- =============================================================================
-- Recorrências (14 verificações). Datas fixas na função pura; geração relativa a "hoje".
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
  mor uuid;
  rec uuid;
  rec2 uuid;
  t date;
  n integer;
begin
  create extension if not exists pgtap with schema extensions;
  perform set_config('search_path', 'public, extensions', true);

  out := out || plan(14);

  -- ---------------------------------------------------------------- datas fixas
  out := out || results_eq(
    $$ select * from private.recurrence_dates('monthly', 31::smallint, null, '2027-01-01', '2027-04-30', null) $$,
    $$ values ('2027-01-31'::date), ('2027-02-28'), ('2027-03-31'), ('2027-04-30') $$,
    'mensal dia 31: fevereiro e abril caem no último dia do mês'
  );
  out := out || results_eq(
    $$ select * from private.recurrence_dates('monthly', 30::smallint, null, '2028-02-01', '2028-02-29', null) $$,
    $$ values ('2028-02-29'::date) $$,
    'ano bissexto: dia 30 em fevereiro de 2028 vira 29/02'
  );
  out := out || results_eq(
    $$ select * from private.recurrence_dates('yearly', 20::smallint, 1::smallint, '2026-12-25', '2028-12-31', null) $$,
    $$ values ('2027-01-20'::date), ('2028-01-20') $$,
    'anual 20/01: uma vez por ano'
  );
  out := out || results_eq(
    $$ select * from private.recurrence_dates('monthly', 10::smallint, null, '2026-12-25', '2027-03-31', '2027-02-15') $$,
    $$ values ('2027-01-10'::date), ('2027-02-10') $$,
    'começa no dia 25 → pula o dia 10 do mês corrente; respeita a data final'
  );

  -- ---------------------------------------------------------------- geração
  insert into auth.users (id, email, aud, role) values
    (ua, 'usuario-a@teste.invalid', 'authenticated', 'authenticated'),
    (ub, 'usuario-b@teste.invalid', 'authenticated', 'authenticated');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);

  select id into ws from public.create_workspace('personal', 'Pessoal');
  select id into mor from public.categories where workspace_id = ws and name = 'Moradia';
  insert into public.accounts (workspace_id, name) values (ws, 'Corrente') returning id into acc;
  insert into public.accounts (workspace_id, name) values (ws, 'Poupança') returning id into acc2;
  t := (now() at time zone 'America/Sao_Paulo')::date;

  -- Vence daqui a 10 dias: exatamente uma ocorrência na janela de 31 dias.
  insert into public.recurrences (workspace_id, type, description, amount_cents, account_id, category_id, day_of_month, start_on)
    values (ws, 'expense', ' Aluguel ', 150000, acc, mor, extract(day from t + 10)::smallint, t)
    returning id into rec;

  out := out || is(public.generate_recurring_transactions(ws), 1, 'gera a ocorrência dos próximos 31 dias');
  out := out || results_eq(
    format($$ select status::text, due_on, occurred_on, recurrence_on, description, amount_cents, paid_on is null
              from public.transactions where recurrence_id = %L $$, rec),
    format($$ values ('pending', %L::date, %L::date, %L::date, 'Aluguel', 150000::bigint, true) $$, t + 10, t + 10, t + 10),
    'ocorrência nasce pendente, com vencimento na data agendada'
  );
  out := out || is(public.generate_recurring_transactions(ws), 0, 'rodar de novo não duplica');

  update public.transactions set status = 'canceled' where recurrence_id = rec;
  perform public.generate_recurring_transactions(ws);
  out := out || results_eq(
    format($$ select count(*)::int, min(status::text) from public.transactions where recurrence_id = %L $$, rec),
    $$ values (1, 'canceled') $$,
    'ocorrência cancelada não é recriada'
  );

  -- Trocar o dia não cria uma segunda ocorrência no mesmo mês.
  update public.recurrences set day_of_month = extract(day from t + 12)::smallint where id = rec;
  n := public.generate_recurring_transactions(ws);
  out := out || is(
    n,
    case when date_trunc('month', (t + 12)::timestamp) = date_trunc('month', (t + 10)::timestamp) then 0 else 1 end,
    'mudar o dia não duplica o mês que já tem ocorrência'
  );

  -- Transferência recorrente com conta arquivada: não gera (seria recusada).
  insert into public.recurrences (workspace_id, type, description, amount_cents, account_id, destination_account_id, day_of_month, start_on)
    values (ws, 'transfer', 'Guardar', 50000, acc, acc2, extract(day from t + 5)::smallint, t)
    returning id into rec2;
  update public.accounts set archived_at = now() where id = acc2;
  perform public.generate_recurring_transactions(ws);
  out := out || is_empty(
    format($$ select 1 from public.transactions where recurrence_id = %L $$, rec2),
    'conta arquivada: a recorrência não gera lançamento'
  );

  update public.recurrences set ended_at = now() where id = rec;
  out := out || throws_ok(
    format($$ update public.recurrences set description = 'x' where id = %L $$, rec),
    '55000', null,
    'recorrência encerrada não pode ser alterada'
  );

  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, description, amount_cents, account_id, category_id, occurred_on, recurrence_id, recurrence_on)
              values (%L, 'expense', 'Falsa', 100, %L, %L, current_date, %L, current_date) $$, ws, acc, mor, rec),
    '42501', null,
    'navegador não grava o vínculo com a recorrência'
  );

  out := out || ok(
    exists (select 1 from public.audit_log where entity = 'recurrence' and entity_id = rec and action = 'cancel'),
    'encerrar entra no histórico'
  );

  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  out := out || throws_ok(
    format($$ select public.generate_recurring_transactions(%L) $$, ws),
    '42501', null,
    'usuário de fora não gera lançamentos no ambiente'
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
