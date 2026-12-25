-- Cartão de crédito como tipo de conta (regras em 20261226100100_credit_cards.sql).
-- Arquivo separado: o Postgres não permite usar um valor novo de enum na mesma transação.
alter type public.account_kind add value if not exists 'credit_card';

-- ROLLBACK: valores de enum não podem ser removidos com segurança; deixar o valor sem uso.
