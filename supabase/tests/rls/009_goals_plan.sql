-- =============================================================================
-- Metas com plano mês a mês e depósitos (16 verificações).
-- Formato e execução: ver 001_workspaces.sql  ·  npm run db:test
-- =============================================================================
do $test$
declare
  out text[] := '{}';
  ua constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  ub constant uuid := 'bbbbbbbb-0000-4000-8000-000000000002';
  ws uuid;
  bank uuid;
  savings uuid;
  card uuid;
  trip uuid;
  car uuid;
  c1 uuid;
  c2 uuid;
  v_today date;
  v_month date;
  v_deadline date;
begin
  create extension if not exists pgtap with schema extensions;
  perform set_config('search_path', 'public, extensions', true);

  out := out || plan(16);

  insert into auth.users (id, email, aud, role) values
    (ua, 'usuario-a@teste.invalid', 'authenticated', 'authenticated'),
    (ub, 'usuario-b@teste.invalid', 'authenticated', 'authenticated');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);

  select id into ws from public.create_workspace('personal', 'Pessoal');
  v_today := private.workspace_today(ws);
  v_month := date_trunc('month', v_today)::date;
  v_deadline := (v_month + interval '12 months')::date;  -- 13 meses contando o atual
  insert into public.accounts (workspace_id, name, initial_balance_cents) values (ws, 'Corrente', 300000)
    returning id into bank;
  insert into public.accounts (workspace_id, name, kind) values (ws, 'Poupança', 'savings')
    returning id into savings;
  insert into public.accounts (workspace_id, name, kind, card_closing_day, card_due_day)
    values (ws, 'Nubank', 'credit_card', 3, 10) returning id into card;

  -- ---------------------------------------------------------------- criar
  insert into public.goals (workspace_id, name, target_cents, target_month)
    values (ws, 'Viagem', 600000, v_deadline) returning id into trip;
  out := out || results_eq(
    format($$ select initial_cents, plan_start_month, plan_total_cents from public.goals where id = %L $$, trip),
    format($$ values (0::bigint, %L::date, 600000::bigint) $$, v_month),
    'do zero: plano começa no mês atual e distribui o valor inteiro'
  );

  insert into public.goals (workspace_id, name, target_cents, target_month, initial_cents)
    values (ws, 'Carro', 600000, v_deadline, 100000) returning id into car;
  out := out || is(
    (select plan_total_cents from public.goals where id = car), 500000::bigint,
    'com valor inicial: o plano distribui só o que falta'
  );

  out := out || throws_ok(
    format($$ insert into public.goals (workspace_id, name, target_cents, target_month, initial_cents)
              values (%L, 'Errada', 1000, %L, 2000) $$, ws, v_deadline),
    '22023', null, 'valor inicial maior que a meta é recusado'
  );
  out := out || throws_ok(
    format($$ insert into public.goals (workspace_id, name, target_cents, target_month)
              values (%L, 'Atrasada', 1000, %L) $$, ws, (v_month - interval '1 month')::date),
    '22023', null, 'prazo no passado é recusado'
  );

  -- ---------------------------------------------------------------- depósitos
  c1 := public.add_goal_contribution(trip, 20000, (v_month - 1));
  out := out || results_eq(
    format($$ select amount_cents, transfer_id is null, created_by from public.goal_contributions where id = %L $$, c1),
    format($$ values (20000::bigint, true, %L::uuid) $$, ua),
    'depósito só na meta: não lança movimentação'
  );

  c2 := public.add_goal_contribution(trip, 46154, v_today, bank, savings);
  out := out || results_eq(
    format($$ select t.type::text, t.status::text, t.description, t.amount_cents
              from public.goal_contributions c join public.transactions t on t.id = c.transfer_id
              where c.id = %L $$, c2),
    $$ values ('transfer'::text, 'paid'::text, 'Meta: Viagem'::text, 46154::bigint) $$,
    'depósito com transferência: lança transferência paga entre as contas'
  );
  out := out || results_eq(
    format($$ select account_id, current_balance_cents from public.account_balances
              where account_id in (%L, %L) order by account_id = %L desc $$, bank, savings, bank),
    format($$ values (%L::uuid, 253846::bigint), (%L::uuid, 46154::bigint) $$, bank, savings),
    'a transferência move saldo da corrente para a poupança'
  );
  out := out || is(
    (select coalesce(sum(total_cents), 0)::bigint
     from public.report_paid_totals(ws, '1900-01-01', '9999-12-31')),
    0::bigint,
    'guardar para a meta não é receita nem despesa'
  );

  out := out || throws_ok(
    format($$ select public.add_goal_contribution(%L, 1000, %L) $$, trip, v_today + 1),
    '22023', null, 'depósito com data futura é recusado'
  );
  out := out || throws_ok(
    format($$ select public.add_goal_contribution(%L, 1000, %L, %L, null) $$, trip, v_today, bank),
    '22023', null, 'transferência exige as duas contas'
  );
  out := out || throws_ok(
    format($$ select public.add_goal_contribution(%L, 1000, %L, %L, %L) $$, trip, v_today, card, savings),
    '22023', null, 'cartão não entra na transferência da meta'
  );

  perform public.cancel_goal_contribution(c2);
  out := out || results_eq(
    format($$ select c.canceled_at is not null, t.status::text
              from public.goal_contributions c join public.transactions t on t.id = c.transfer_id
              where c.id = %L $$, c2),
    $$ values (true, 'canceled'::text) $$,
    'desfazer depósito cancela junto a transferência (nada é apagado)'
  );

  -- ---------------------------------------------------------------- refazer plano
  update public.goals set name = 'Viagem 2027' where id = trip;
  update public.goals set target_cents = 500000 where id = trip;
  out := out || results_eq(
    format($$ select plan_start_month, plan_total_cents from public.goals where id = %L $$, trip),
    format($$ values (%L::date, 480000::bigint) $$, v_month),
    'mudar o valor refaz o plano a partir deste mês, descontando o guardado antes (R$ 200)'
  );

  update public.goals set completed_at = now() where id = car;
  out := out || throws_ok(
    format($$ select public.add_goal_contribution(%L, 1000, %L) $$, car, v_today),
    '55000', null, 'meta concluída não recebe depósitos'
  );

  out := out || results_eq(
    $$ select action, count(*)::int from public.audit_log
       where entity = 'goal_contribution' group by action order by action $$,
    $$ values ('cancel'::text, 1), ('insert', 2) $$,
    'depósitos e desfazer ficam no histórico'
  );

  -- ---------------------------------------------------------------- outro usuário
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  out := out || throws_ok(
    format($$ select public.add_goal_contribution(%L, 1000, current_date) $$, trip),
    '22023', null, 'usuário de fora não enxerga a meta (nem deposita nela)'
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
