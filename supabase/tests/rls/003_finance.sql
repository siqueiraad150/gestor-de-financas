-- =============================================================================
-- Testes da Fase 2: contas, categorias, movimentações, saldos, histórico e RLS
-- (45 verificações).
--
-- Mesmo formato dos demais: bloco DO que termina com erro proposital (rollback garantido).
-- Executar SOMENTE no projeto DEV:  npm run db:test
-- =============================================================================
do $test$
declare
  out text[] := '{}';
  ua constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  ub constant uuid := 'bbbbbbbb-0000-4000-8000-000000000002';
  ws_a uuid;
  ws_a_mei uuid;
  ws_b uuid;
  acc_corrente uuid;
  acc_poupanca uuid;
  acc_mei uuid;
  acc_arquivada uuid;
  acc_b uuid;
  cat_salario uuid;
  cat_moradia uuid;
  cat_alimentacao uuid;
  cat_b uuid;
  tx_salario uuid;
  tx_mercado uuid;
begin
  create extension if not exists pgtap with schema extensions;
  perform set_config('search_path', 'public, extensions', true);

  out := out || plan(45);

  insert into auth.users (id, email, aud, role, raw_user_meta_data)
  values
    (ua, 'usuario-a@teste.invalid', 'authenticated', 'authenticated', '{"full_name":"Usuária A"}'),
    (ub, 'usuario-b@teste.invalid', 'authenticated', 'authenticated', '{"full_name":"Usuário B"}');

-- =============================================================================
-- Usuário A (owner)
-- =============================================================================
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);

  select id into ws_a from public.create_workspace('personal', 'Pessoal');
  select id into ws_a_mei from public.create_workspace('mei', 'MEI');

-- 1–2: categorias padrão criadas com o ambiente
  out := out || results_eq(
    format($$ select kind::text, count(*)::int from public.categories
              where workspace_id = %L group by kind order by 1 $$, ws_a),
    $$ values ('expense'::text, 9), ('income'::text, 2) $$,
    'Pessoal nasce com 2 categorias de receita e 9 de despesa'
  );
  out := out || results_eq(
    format($$ select kind::text, count(*)::int from public.categories
              where workspace_id = %L group by kind order by 1 $$, ws_a_mei),
    $$ values ('expense'::text, 5), ('income'::text, 3) $$,
    'MEI nasce com 3 categorias de receita e 5 de despesa'
  );

  select id into cat_salario from public.categories where workspace_id = ws_a and name = 'Salário';
  select id into cat_moradia from public.categories where workspace_id = ws_a and name = 'Moradia';
  select id into cat_alimentacao from public.categories where workspace_id = ws_a and name = 'Alimentação';

  insert into public.accounts (workspace_id, name, kind, initial_balance_cents)
    values (ws_a, '  Conta corrente ', 'checking', 100000) returning id into acc_corrente;
  insert into public.accounts (workspace_id, name, kind)
    values (ws_a, 'Poupança', 'savings') returning id into acc_poupanca;
  insert into public.accounts (workspace_id, name, kind)
    values (ws_a, 'Antiga', 'other') returning id into acc_arquivada;
  update public.accounts set archived_at = now() where id = acc_arquivada;
  insert into public.accounts (workspace_id, name)
    values (ws_a_mei, 'Conta PJ') returning id into acc_mei;

-- 3–4: contas
  out := out || results_eq(
    format($$ select name from public.accounts where id = %L $$, acc_corrente),
    $$ values ('Conta corrente'::text) $$,
    'nome da conta é normalizado (trim)'
  );
  out := out || throws_ok(
    format($$ insert into public.accounts (workspace_id, name) values (%L, 'CONTA CORRENTE') $$, ws_a),
    '23505', null,
    'não permite duas contas ativas com o mesmo nome no ambiente'
  );

-- 5: regra 1 — receita recebida soma no saldo
  insert into public.transactions
    (workspace_id, type, status, description, amount_cents, account_id, category_id, occurred_on, paid_on)
    values (ws_a, 'income', 'paid', 'Salário dezembro', 100000, acc_corrente, cat_salario, '2026-12-05', '2026-12-05')
    returning id into tx_salario;

  out := out || results_eq(
    format($$ select current_balance_cents from public.account_balances where account_id = %L $$, acc_corrente),
    $$ values (200000::bigint) $$,
    'regra 1: saldo inicial R$ 1.000,00 + receita recebida R$ 1.000,00 = R$ 2.000,00'
  );

-- 6: regra 2 — pendente não altera o saldo atual, só o previsto
  insert into public.transactions
    (workspace_id, type, status, description, amount_cents, account_id, category_id, occurred_on, due_on)
    values (ws_a, 'expense', 'pending', 'Aluguel', 20000, acc_corrente, cat_moradia, '2026-12-01', '2026-12-10');

  out := out || results_eq(
    format($$ select current_balance_cents, projected_balance_cents
              from public.account_balances where account_id = %L $$, acc_corrente),
    $$ values (200000::bigint, 180000::bigint) $$,
    'regra 2: despesa pendente de R$ 200,00 não altera o saldo atual; previsto = R$ 1.800,00'
  );

-- 7–8: regra 3 — transferência move saldo e não altera o total
  insert into public.transactions
    (workspace_id, type, status, description, amount_cents, account_id, destination_account_id, occurred_on, paid_on)
    values (ws_a, 'transfer', 'paid', 'Reserva', 50000, acc_corrente, acc_poupanca, '2026-12-06', '2026-12-06');

  out := out || results_eq(
    format($$ select current_balance_cents from public.account_balances
              where account_id in (%L, %L) order by current_balance_cents desc $$, acc_corrente, acc_poupanca),
    $$ values (150000::bigint), (50000::bigint) $$,
    'regra 3: transferência de R$ 500,00 tira da corrente e põe na poupança'
  );
  out := out || results_eq(
    format($$ select sum(current_balance_cents)::bigint from public.account_balances where workspace_id = %L $$, ws_a),
    $$ values (200000::bigint) $$,
    'regra 3: o total das contas continua R$ 2.000,00 após a transferência'
  );

-- 9–13: regra 4 — cancelar em vez de excluir
  insert into public.transactions
    (workspace_id, type, status, description, amount_cents, account_id, category_id, occurred_on, paid_on)
    values (ws_a, 'expense', 'paid', 'Mercado', 8000, acc_corrente, cat_alimentacao, '2026-12-06', '2026-12-06')
    returning id into tx_mercado;

  out := out || results_eq(
    format($$ select current_balance_cents from public.account_balances where account_id = %L $$, acc_corrente),
    $$ values (142000::bigint) $$,
    'despesa paga de R$ 80,00 reduz o saldo'
  );

  update public.transactions set status = 'canceled' where id = tx_mercado;

  out := out || results_eq(
    format($$ select current_balance_cents from public.account_balances where account_id = %L $$, acc_corrente),
    $$ values (150000::bigint) $$,
    'regra 4: despesa cancelada sai do saldo'
  );
  out := out || results_eq(
    format($$ select status::text, canceled_at is not null, paid_on from public.transactions where id = %L $$, tx_mercado),
    $$ values ('canceled'::text, true, '2026-12-06'::date) $$,
    'regra 4: cancelada continua registrada, com data de cancelamento e pagamento original'
  );
  out := out || throws_ok(
    format($$ update public.transactions set description = 'editada' where id = %L $$, tx_mercado),
    '55000', null,
    'movimentação cancelada não pode ser alterada'
  );
  out := out || results_eq(
    format($$ select action, actor_id from public.audit_log where entity_id = %L order by id $$, tx_mercado),
    format($$ values ('insert'::text, %L::uuid), ('cancel'::text, %L::uuid) $$, ua, ua),
    'histórico registra criação e cancelamento, com o autor'
  );

-- 14–15: edição de lançamento pago fica no histórico
  update public.transactions set amount_cents = 110000 where id = tx_salario;
  update public.transactions set description = description where id = tx_salario;

  out := out || results_eq(
    format($$ select (old_data ->> 'amount_cents')::bigint, (new_data ->> 'amount_cents')::bigint
              from public.audit_log where entity_id = %L and action = 'update' $$, tx_salario),
    $$ values (100000::bigint, 110000::bigint) $$,
    'edição de valor guarda o antes e o depois'
  );
  out := out || results_eq(
    format($$ select count(*)::int from public.audit_log where entity_id = %L $$, tx_salario),
    $$ values (2) $$,
    'atualização sem mudança real não gera histórico'
  );

-- 16–25: regras de formato da movimentação
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, description, amount_cents, account_id, category_id, occurred_on)
              values (%L, 'expense', 'x', 0, %L, %L, '2026-12-01') $$, ws_a, acc_corrente, cat_moradia),
    '23514', null,
    'valor zero é rejeitado'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, description, amount_cents, account_id, category_id, occurred_on)
              values (%L, 'expense', 'x', -500, %L, %L, '2026-12-01') $$, ws_a, acc_corrente, cat_moradia),
    '23514', null,
    'valor negativo é rejeitado (a direção vem do tipo)'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, description, amount_cents, account_id, destination_account_id, occurred_on)
              values (%L, 'transfer', 'x', 100, %L, %L, '2026-12-01') $$, ws_a, acc_corrente, acc_corrente),
    '23514', null,
    'transferência para a mesma conta é rejeitada'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, description, amount_cents, account_id, destination_account_id, category_id, occurred_on)
              values (%L, 'transfer', 'x', 100, %L, %L, %L, '2026-12-01') $$, ws_a, acc_corrente, acc_poupanca, cat_moradia),
    '23514', null,
    'transferência não aceita categoria (não é receita nem despesa)'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, description, amount_cents, account_id, occurred_on)
              values (%L, 'income', 'x', 100, %L, '2026-12-01') $$, ws_a, acc_corrente),
    '23514', null,
    'receita exige categoria'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, description, amount_cents, account_id, category_id, occurred_on)
              values (%L, 'income', 'x', 100, %L, %L, '2026-12-01') $$, ws_a, acc_corrente, cat_moradia),
    '22023', null,
    'receita não aceita categoria de despesa'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id, occurred_on)
              values (%L, 'expense', 'paid', 'x', 100, %L, %L, '2026-12-01') $$, ws_a, acc_corrente, cat_moradia),
    '23514', null,
    'pago exige data de pagamento'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id, occurred_on, paid_on)
              values (%L, 'expense', 'pending', 'x', 100, %L, %L, '2026-12-01', '2026-12-01') $$, ws_a, acc_corrente, cat_moradia),
    '23514', null,
    'pendente não pode ter data de pagamento'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, description, amount_cents, account_id, category_id, occurred_on)
              values (%L, 'expense', 'x', 100, %L, %L, '2026-12-01') $$, ws_a, acc_mei, cat_moradia),
    '23503', null,
    'conta do ambiente MEI não pode ser usada no Pessoal'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, description, amount_cents, account_id, category_id, occurred_on)
              values (%L, 'expense', 'x', 100, %L, %L, '2026-12-01') $$, ws_a, acc_arquivada, cat_moradia),
    '22023', null,
    'conta arquivada não recebe novas movimentações'
  );

-- 26–31: operações bloqueadas por privilégio
  out := out || throws_ok(
    format($$ delete from public.transactions where id = %L $$, tx_salario),
    '42501', null,
    'movimentações não podem ser excluídas'
  );
  out := out || throws_ok(
    format($$ delete from public.accounts where id = %L $$, acc_poupanca),
    '42501', null,
    'contas não podem ser excluídas (só arquivadas)'
  );
  out := out || throws_ok(
    format($$ update public.transactions set workspace_id = %L where id = %L $$, ws_a_mei, tx_salario),
    '42501', null,
    'movimentação não muda de ambiente'
  );
  out := out || throws_ok(
    format($$ update public.transactions set type = 'expense' where id = %L $$, tx_salario),
    '42501', null,
    'tipo da movimentação não pode ser alterado'
  );
  out := out || throws_ok(
    format($$ update public.transactions set created_by = %L where id = %L $$, ub, tx_salario),
    '42501', null,
    'autor da movimentação não pode ser alterado'
  );
  out := out || throws_ok(
    format($$ insert into public.audit_log (workspace_id, entity, entity_id, action)
              values (%L, 'transaction', %L, 'insert') $$, ws_a, tx_salario),
    '42501', null,
    'usuário não grava no histórico diretamente'
  );

-- =============================================================================
-- Usuário B: acesso cruzado
-- =============================================================================
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);

  select id into ws_b from public.create_workspace('personal', 'Pessoal de B');
  select id into cat_b from public.categories where workspace_id = ws_b and name = 'Salário';
  insert into public.accounts (workspace_id, name) values (ws_b, 'Conta de B') returning id into acc_b;

-- 32–34: leitura
  out := out || results_eq(
    format($$ select (select count(*) from public.accounts where workspace_id = %1$L)
                   + (select count(*) from public.account_balances where workspace_id = %1$L) $$, ws_a),
    $$ values (0::bigint) $$,
    'B não vê contas nem saldos de A'
  );
  out := out || results_eq(
    format($$ select (select count(*) from public.transactions where workspace_id = %1$L)
                   + (select count(*) from public.audit_log where workspace_id = %1$L) $$, ws_a),
    $$ values (0::bigint) $$,
    'B não vê movimentações nem histórico de A'
  );
  out := out || results_eq(
    format($$ select count(*)::int from public.categories where workspace_id = %L $$, ws_a),
    $$ values (0) $$,
    'B não vê categorias de A'
  );

-- 35–38: escrita
  out := out || throws_ok(
    format($$ insert into public.accounts (workspace_id, name) values (%L, 'invasão') $$, ws_a),
    '42501', null,
    'B não cria contas no ambiente de A'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id, category_id, occurred_on, paid_on)
              values (%L, 'income', 'paid', 'invasão', 999, %L, %L, '2026-12-01', '2026-12-01') $$, ws_a, acc_corrente, cat_salario),
    '42501', null,
    'B não lança movimentações no ambiente de A'
  );
  out := out || lives_ok(
    format($$ update public.transactions set description = 'invadido' where id = %L $$, tx_salario),
    'update de B em movimentação de A não gera erro (mas não afeta linhas)'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, description, amount_cents, account_id, category_id, occurred_on)
              values (%L, 'income', 'x', 100, %L, %L, '2026-12-01') $$, ws_b, acc_corrente, cat_b),
    '23503', null,
    'B não usa conta de A no próprio ambiente'
  );

-- =============================================================================
-- B como visualizador (viewer) do ambiente de A
-- =============================================================================
  reset role;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws_a, ub, 'viewer');
  set local role authenticated;

-- 39–41
  out := out || results_eq(
    format($$ select count(*)::int from public.accounts where workspace_id = %L $$, ws_a),
    $$ values (3) $$,
    'viewer lê as contas do ambiente'
  );
  out := out || throws_ok(
    format($$ insert into public.transactions (workspace_id, type, description, amount_cents, account_id, category_id, occurred_on)
              values (%L, 'expense', 'x', 100, %L, %L, '2026-12-01') $$, ws_a, acc_corrente, cat_moradia),
    '42501', null,
    'viewer não lança movimentações'
  );
  out := out || lives_ok(
    format($$ update public.accounts set name = 'invadida' where id = %L $$, acc_corrente),
    'update de viewer não gera erro (mas não afeta linhas)'
  );

-- =============================================================================
-- Visitante não autenticado (anon)
-- =============================================================================
  reset role;
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);

-- 42–43
  out := out || throws_ok(
    $$ select 1 from public.transactions $$,
    '42501', null,
    'anon não lê movimentações'
  );
  out := out || throws_ok(
    $$ select 1 from public.account_balances $$,
    '42501', null,
    'anon não lê saldos'
  );

-- =============================================================================
-- Verificação final como administrador
-- =============================================================================
  reset role;

-- 44–45
  out := out || results_eq(
    format($$ select description, amount_cents from public.transactions where id = %L $$, tx_salario),
    $$ values ('Salário dezembro'::text, 110000::bigint) $$,
    'movimentação de A não foi alterada por B'
  );
  out := out || results_eq(
    format($$ select name from public.accounts where id = %L $$, acc_corrente),
    $$ values ('Conta corrente'::text) $$,
    'conta de A não foi alterada pelo viewer'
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
