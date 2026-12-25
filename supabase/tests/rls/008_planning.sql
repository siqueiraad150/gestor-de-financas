-- =============================================================================
-- Planejamento: orçamento por categoria e metas (16 verificações).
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
  old_acc uuid;
  card uuid;
  food uuid;
  salary uuid;
  goal uuid;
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
  select id into food from public.categories where workspace_id = ws and name = 'Alimentação';
  select id into salary from public.categories where workspace_id = ws and name = 'Salário';
  insert into public.accounts (workspace_id, name, initial_balance_cents) values (ws, 'Corrente', 300000)
    returning id into bank;
  insert into public.accounts (workspace_id, name, kind, initial_balance_cents) values (ws, 'Reserva viagem', 'savings', 150000)
    returning id into savings;
  insert into public.accounts (workspace_id, name) values (ws, 'Antiga') returning id into old_acc;
  update public.accounts set archived_at = now() where id = old_acc;
  insert into public.accounts (workspace_id, name, kind, card_closing_day, card_due_day)
    values (ws, 'Nubank', 'credit_card', 3, 10) returning id into card;

  -- ---------------------------------------------------------------- orçamento
  perform public.set_category_budget(ws, food, '2026-12-15', 80000);
  perform public.set_category_budget(ws, food, '2027-02-01', 100000);
  out := out || results_eq(
    format($$ select effective_from, limit_cents from public.category_budgets
              where category_id = %L order by effective_from $$, food),
    $$ values ('2026-12-01'::date, 80000::bigint), ('2027-02-01', 100000) $$,
    'limite vale a partir do 1º dia do mês informado; cada alteração é uma linha'
  );

  out := out || results_eq(
    format($$ select m::date, (select b.limit_cents from public.category_budgets b
                               where b.category_id = %L and b.effective_from <= m
                               order by b.effective_from desc limit 1)
              from unnest(array['2026-11-01', '2027-01-01', '2027-03-01']::date[]) as m $$, food),
    $$ values ('2026-11-01'::date, null::bigint), ('2027-01-01', 80000), ('2027-03-01', 100000) $$,
    'limite do mês = última alteração até ele (antes da primeira: sem limite)'
  );

  perform public.set_category_budget(ws, food, '2027-02-20', 120000);
  out := out || results_eq(
    format($$ select count(*)::int, max(limit_cents) filter (where effective_from = '2027-02-01')
              from public.category_budgets where category_id = %L $$, food),
    $$ values (2, 120000::bigint) $$,
    'definir de novo no mesmo mês atualiza a linha (não duplica)'
  );

  perform public.set_category_budget(ws, food, '2027-04-01', null);
  out := out || is(
    (select limit_cents from public.category_budgets where category_id = food and effective_from = '2027-04-01'),
    null::bigint,
    'remover limite grava nulo a partir do mês, preservando os meses anteriores'
  );

  out := out || throws_ok(
    format($$ select public.set_category_budget(%L, %L, '2027-01-01', 5000) $$, ws, salary),
    '22023', null, 'categoria de receita não tem orçamento'
  );
  out := out || throws_ok(
    format($$ insert into public.category_budgets (workspace_id, category_id, effective_from, limit_cents)
              values (%L, %L, '2027-05-10', 1000) $$, ws, food),
    '23514', null, 'início fora do 1º dia do mês é recusado'
  );

  -- ---------------------------------------------------------------- metas
  insert into public.goals (workspace_id, name, target_cents, target_month, account_id)
    values (ws, '  Viagem  ', 600000, '2027-12-01', savings) returning id into goal;
  out := out || results_eq(
    format($$ select name, created_by from public.goals where id = %L $$, goal),
    format($$ values ('Viagem'::text, %L::uuid) $$, ua),
    'meta criada com nome aparado e autor registrado pelo banco'
  );

  out := out || throws_ok(
    format($$ insert into public.goals (workspace_id, name, target_cents, account_id)
              values (%L, 'Outra', 1000, %L) $$, ws, savings),
    '23505', null, 'uma conta só pode ter uma meta ativa'
  );
  out := out || throws_ok(
    format($$ insert into public.goals (workspace_id, name, target_cents, account_id)
              values (%L, 'No cartão', 1000, %L) $$, ws, card),
    '22023', null, 'cartão de crédito não pode ser a conta da meta'
  );
  out := out || throws_ok(
    format($$ insert into public.goals (workspace_id, name, target_cents, account_id)
              values (%L, 'Na antiga', 1000, %L) $$, ws, old_acc),
    '22023', null, 'conta arquivada não pode receber meta nova'
  );
  out := out || throws_ok(
    format($$ insert into public.goals (workspace_id, name, target_cents, target_month, account_id)
              values (%L, 'Prazo torto', 1000, '2027-06-15', %L) $$, ws, bank),
    '23514', null, 'prazo fora do 1º dia do mês é recusado'
  );

  update public.goals set completed_at = '2000-01-01' where id = goal;
  out := out || ok(
    (select completed_at > now() - interval '1 minute' from public.goals where id = goal),
    'concluir grava a data atual (o banco ignora a data enviada)'
  );
  out := out || lives_ok(
    format($$ insert into public.goals (workspace_id, name, target_cents, account_id)
              values (%L, 'Reserva de emergência', 1000000, %L) $$, ws, savings),
    'depois de concluída, a conta pode ter uma nova meta'
  );

  out := out || results_eq(
    $$ select entity, count(*)::int from public.audit_log
       where entity in ('budget', 'goal') group by entity order by entity $$,
    $$ values ('budget'::text, 4), ('goal', 3) $$,
    'orçamentos e metas ficam no histórico (audit_log)'
  );

  -- ---------------------------------------------------------------- outro usuário
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  out := out || results_eq(
    $$ select (select count(*) from public.category_budgets)::int, (select count(*) from public.goals)::int $$,
    $$ values (0, 0) $$,
    'usuário de fora não vê orçamentos nem metas'
  );
  out := out || throws_ok(
    format($$ select public.set_category_budget(%L, %L, '2027-01-01', 1) $$, ws, food),
    '22023', null, 'usuário de fora não define orçamento no ambiente alheio (nem enxerga a categoria)'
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
