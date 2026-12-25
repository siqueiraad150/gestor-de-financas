-- =============================================================================
-- Relatórios: totais realizados (regime de caixa) por mês, tipo e categoria.
--
-- Regra (CLAUDE.md §5, já aprovada para o resumo do mês):
--   - só status 'paid' entra (pendente não é pago; cancelada fica fora);
--   - transferência não é receita nem despesa → fora;
--   - o mês é o da data do pagamento (paid_on).
--
-- Exemplos (ambiente com estes lançamentos):
--   receita  R$ 5.000,00 paga em 05/12/2026  → dez/2026, income, Salário,  500000
--   despesa  R$ 1.500,00 paga em 03/01/2027 (lançada em dez) → jan/2027, expense
--   despesa  R$ 89,90 pendente (vence 30/12)  → não aparece
--   transferência R$ 700,00 paga             → não aparece
--   despesa cancelada                        → não aparece
--
-- security invoker: roda com as permissões de quem chama, então o RLS de
-- transactions continua valendo (usuário de outro ambiente recebe zero linhas).
-- =============================================================================

create function public.report_paid_totals(p_workspace_id uuid, p_from date, p_to date)
returns table (
  month date,
  type public.transaction_type,
  category_id uuid,
  total_cents bigint,
  transaction_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    date_trunc('month', t.paid_on)::date as month,
    t.type,
    t.category_id,
    sum(t.amount_cents)::bigint as total_cents,
    count(*)::bigint as transaction_count
  from public.transactions t
  where t.workspace_id = p_workspace_id
    and t.status = 'paid'
    and t.type in ('income', 'expense')
    and t.paid_on between p_from and p_to
  group by 1, 2, 3
  order by 1, 2, 3
$$;

comment on function public.report_paid_totals(uuid, date, date) is
  'Totais realizados (pagos) por mês do pagamento, tipo e categoria. Exclui pendentes, canceladas e transferências. Respeita RLS (security invoker).';

revoke all on function public.report_paid_totals(uuid, date, date) from public, anon;
grant execute on function public.report_paid_totals(uuid, date, date) to authenticated;

-- Rollback:
-- drop function if exists public.report_paid_totals(uuid, date, date);
