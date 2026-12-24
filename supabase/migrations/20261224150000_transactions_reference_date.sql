-- =============================================================================
-- Data de referência da movimentação (em qual mês ela aparece).
--
-- Regra (decisão aprovada: totais do mês pela data do pagamento, regime de caixa):
--   paga/recebida           → paid_on   (lançada em 28/11, paga em 05/12 → dezembro)
--   pendente com vencimento → due_on    (vence 10/01, ainda não paga → janeiro)
--   pendente sem vencimento → occurred_on
--   cancelada               → a data que teria se não fosse cancelada (paid_on, due_on, occurred_on)
--
-- Coluna gerada pelo banco: nunca fica desatualizada e não pode ser escrita pelo navegador.
-- Rollback: alter table public.transactions drop column reference_on;
-- =============================================================================

alter table public.transactions
  -- Sem NOT NULL: a constraint transactions_status_paid_on já garante a data e explica o erro.
  add column reference_on date generated always as (
    case
      when status = 'paid' then paid_on
      when status = 'pending' then coalesce(due_on, occurred_on)
      else coalesce(paid_on, due_on, occurred_on)
    end
  ) stored;

comment on column public.transactions.reference_on is
  'Mês de exibição/total: pagamento (pagas), vencimento ou lançamento (pendentes). Gerada pelo banco.';

create index transactions_reference_on_idx on public.transactions (workspace_id, reference_on desc);
