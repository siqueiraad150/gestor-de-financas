import { effectiveAmount } from '@/features/transactions/rules'
import { addCents, subtractCents, sumCents, ZERO_CENTS, type Cents } from '@/lib/finance/money'
import type { YearMonth } from '@/lib/finance/dates'
import type { Category, Transaction } from '@/features/transactions/types'
import type { BudgetEntry } from '@/features/planning/types'

/**
 * Orçamento por categoria — regras aprovadas em 2026-12-25 (banco: migration 20261226120000):
 * - o limite vale do mês em que foi definido em diante, até a próxima alteração;
 * - gasto = despesas PAGAS no mês (pela data do pagamento; compra no cartão já é paga na data da compra);
 * - pendentes do mês aparecem à parte ("a pagar") e não somam no gasto;
 * - transferências (inclusive pagamento de fatura) e canceladas não entram.
 */

/** Limite da categoria no mês: a última alteração com início até o mês (null = sem limite). */
export function limitFor(
  entries: readonly BudgetEntry[],
  categoryId: string,
  month: YearMonth,
): Cents | null {
  let found: BudgetEntry | null = null
  for (const e of entries) {
    if (e.categoryId !== categoryId || e.from > month) continue
    if (!found || e.from > found.from) found = e
  }
  return found?.limit ?? null
}

export type BudgetStatus = 'ok' | 'near' | 'over'

export const budgetStatusLabels: Record<BudgetStatus, string> = {
  ok: 'No limite',
  near: 'Perto do limite',
  over: 'Estourou',
}

/** Até 80%: no limite; de 80% a 100% (inclusive): perto; acima de 100%: estourou. Só inteiros. */
export function budgetStatus(spent: Cents, limit: Cents): BudgetStatus {
  if (spent > limit) return 'over'
  if (spent * 100 >= limit * 80) return 'near'
  return 'ok'
}

/** Percentual usado, arredondado para baixo (99,6% mostra 99%, nunca um falso 100%). */
export function percentUsed(spent: Cents, limit: Cents): number {
  return Math.floor((spent * 100) / limit)
}

export interface BudgetLine {
  categoryId: string
  name: string
  archived: boolean
  limit: Cents
  spent: Cents
  pending: Cents
  /** limite − gasto (negativo = passou do limite). */
  left: Cents
  /** limite − gasto − pendente. */
  leftAfterPending: Cents
  percent: number
  status: BudgetStatus
}

export interface MonthBudget {
  lines: BudgetLine[]
  totals: { limit: Cents; spent: Cents; pending: Cents }
  /** Despesas pagas em categorias sem limite no mês. */
  unbudgeted: { spent: Cents; categories: number }
}

const severity: Record<BudgetStatus, number> = { over: 0, near: 1, ok: 2 }

/**
 * Orçamento do mês. `transactions` = movimentações com referência no mês (pagas pela data do
 * pagamento, pendentes pelo vencimento), como as carregadas por listTransactions(monthRange).
 * Linhas: estouradas primeiro, depois perto do limite, depois pelo nome.
 */
export function buildMonthBudget(
  month: YearMonth,
  entries: readonly BudgetEntry[],
  categories: readonly Category[],
  transactions: readonly Transaction[],
): MonthBudget {
  const spent = new Map<string, Cents>()
  const pending = new Map<string, Cents>()
  for (const t of transactions) {
    if (t.type !== 'expense' || !t.categoryId) continue
    if (t.status === 'paid')
      spent.set(t.categoryId, addCents(spent.get(t.categoryId) ?? ZERO_CENTS, effectiveAmount(t)))
    else if (t.status === 'pending')
      pending.set(t.categoryId, addCents(pending.get(t.categoryId) ?? ZERO_CENTS, t.amount))
  }

  const lines: BudgetLine[] = []
  for (const category of categories) {
    if (category.kind !== 'expense') continue
    const limit = limitFor(entries, category.id, month)
    if (limit === null) continue
    const s = spent.get(category.id) ?? ZERO_CENTS
    const p = pending.get(category.id) ?? ZERO_CENTS
    const left = subtractCents(limit, s)
    lines.push({
      categoryId: category.id,
      name: category.name,
      archived: category.archived,
      limit,
      spent: s,
      pending: p,
      left,
      leftAfterPending: subtractCents(left, p),
      percent: percentUsed(s, limit),
      status: budgetStatus(s, limit),
    })
  }
  lines.sort(
    (a, b) => severity[a.status] - severity[b.status] || a.name.localeCompare(b.name, 'pt-BR'),
  )

  const budgeted = new Set(lines.map((l) => l.categoryId))
  const unbudgetedIds = [...spent.keys()].filter((id) => !budgeted.has(id))
  return {
    lines,
    totals: {
      limit: sumCents(lines.map((l) => l.limit)),
      spent: sumCents(lines.map((l) => l.spent)),
      pending: sumCents(lines.map((l) => l.pending)),
    },
    unbudgeted: {
      spent: sumCents(unbudgetedIds.map((id) => spent.get(id)!)),
      categories: unbudgetedIds.length,
    },
  }
}

/** Categorias estouradas ou perto do limite (para o alerta da Visão geral). */
export function budgetAlerts(budget: MonthBudget): BudgetLine[] {
  return budget.lines.filter((l) => l.status !== 'ok')
}
