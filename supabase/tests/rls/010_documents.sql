-- =============================================================================
-- Documentos e bucket privado (13 verificações).
-- Formato e execução: ver 001_workspaces.sql  ·  npm run db:test
-- =============================================================================
do $test$
declare
  out text[] := '{}';
  ua constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  ub constant uuid := 'bbbbbbbb-0000-4000-8000-000000000002';
  ws_a uuid;
  ws_b uuid;
  bank_a uuid;
  bank_b uuid;
  tx_a uuid;
  tx_b uuid;
  path_a text;
  doc uuid := gen_random_uuid();
begin
  create extension if not exists pgtap with schema extensions;
  perform set_config('search_path', 'public, extensions', true);

  out := out || plan(13);

  out := out || results_eq(
    $$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'documents' $$,
    $$ values (false, 10485760::bigint, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']) $$,
    'bucket privado, 10 MB, só PDF/JPG/PNG/WEBP'
  );

  insert into auth.users (id, email, aud, role) values
    (ua, 'usuario-a@teste.invalid', 'authenticated', 'authenticated'),
    (ub, 'usuario-b@teste.invalid', 'authenticated', 'authenticated');

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  select id into ws_a from public.create_workspace('personal', 'Pessoal A');
  insert into public.accounts (workspace_id, name) values (ws_a, 'Corrente') returning id into bank_a;
  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id,
    category_id, occurred_on, paid_on)
    values (ws_a, 'expense', 'paid', 'Mercado', 1000, bank_a,
      (select id from public.categories where workspace_id = ws_a and kind = 'expense' limit 1),
      current_date, current_date)
    returning id into tx_a;

  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  select id into ws_b from public.create_workspace('personal', 'Pessoal B');
  insert into public.accounts (workspace_id, name) values (ws_b, 'Conta B') returning id into bank_b;
  insert into public.transactions (workspace_id, type, status, description, amount_cents, account_id,
    category_id, occurred_on, paid_on)
    values (ws_b, 'expense', 'paid', 'Outra', 1000, bank_b,
      (select id from public.categories where workspace_id = ws_b and kind = 'expense' limit 1),
      current_date, current_date)
    returning id into tx_b;

  -- Arquivo "enviado" (o que a Storage API grava em storage.objects).
  path_a := ws_a || '/' || doc || '.pdf';
  reset role;
  insert into storage.objects (bucket_id, name, owner, metadata)
    values ('documents', path_a, ua, '{"size": 12345, "mimetype": "application/pdf"}');
  set local role authenticated;

  -- ---------------------------------------------------------------- isolamento do arquivo
  out := out || is(
    (select count(*)::int from storage.objects where bucket_id = 'documents'), 0,
    'usuário de outro ambiente não enxerga o arquivo'
  );
  out := out || throws_ok(
    format($$ insert into storage.objects (bucket_id, name, owner, metadata)
              values ('documents', %L, %L, '{}') $$, ws_a || '/invasao.pdf', ub),
    '42501', null, 'usuário de fora não envia arquivo para a pasta do ambiente alheio'
  );

  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  out := out || is(
    (select count(*)::int from storage.objects where bucket_id = 'documents'), 1,
    'membro do ambiente enxerga o próprio arquivo'
  );

  -- ---------------------------------------------------------------- documentos
  insert into public.documents (id, workspace_id, name, kind, document_on, storage_path, transaction_id)
    values (doc, ws_a, '  Nota do mercado  ', 'receipt', current_date, path_a, tx_a);
  out := out || results_eq(
    format($$ select name, mime_type, size_bytes, created_by from public.documents where id = %L $$, doc),
    format($$ values ('Nota do mercado'::text, 'application/pdf'::text, 12345::bigint, %L::uuid) $$, ua),
    'tamanho e tipo vêm do Storage (não do navegador); nome aparado'
  );

  out := out || throws_ok(
    format($$ insert into public.documents (workspace_id, name, document_on, storage_path)
              values (%L, 'Torto', current_date, %L) $$, ws_a, ws_b || '/x.pdf'),
    '22023', null, 'caminho fora da pasta do ambiente é recusado'
  );
  out := out || throws_ok(
    format($$ insert into public.documents (workspace_id, name, document_on, storage_path)
              values (%L, 'Sumido', current_date, %L) $$, ws_a, ws_a || '/nao-existe.pdf'),
    '22023', null, 'documento sem arquivo enviado é recusado'
  );
  out := out || throws_ok(
    format($$ update public.documents set transaction_id = %L where id = %L $$, tx_b, doc),
    '22023', null, 'não liga a movimentação de outro ambiente'
  );

  update public.documents set name = 'Cupom mercado', kind = 'invoice' where id = doc;
  out := out || results_eq(
    format($$ select name, kind::text from public.documents where id = %L $$, doc),
    $$ values ('Cupom mercado'::text, 'invoice'::text) $$,
    'renomear e trocar o tipo'
  );

  -- ---------------------------------------------------------------- outro usuário
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  out := out || is((select count(*)::int from public.documents), 0, 'usuário de fora não vê documentos');
  delete from public.documents where id = doc;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  out := out || is(
    (select count(*)::int from public.documents where id = doc), 1,
    'usuário de fora não exclui documento alheio'
  );

  -- ---------------------------------------------------------------- excluir
  delete from public.documents where id = doc;
  out := out || is((select count(*)::int from public.documents where id = doc), 0, 'excluir apaga a linha');
  out := out || results_eq(
    format($$ select action, old_data ->> 'name', (old_data ->> 'size_bytes')::bigint, actor_id
              from public.audit_log where entity = 'document' and entity_id = %L and action = 'delete' $$, doc),
    format($$ values ('delete'::text, 'Cupom mercado'::text, 12345::bigint, %L::uuid) $$, ua),
    'o histórico guarda só nome, tamanho, quem e quando'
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
