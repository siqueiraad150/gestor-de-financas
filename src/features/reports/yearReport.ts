import { addCents, subtractCents, sumCents, ZERO_CENTS, type Cents } from '@/lib/finance/money'
import type { YearMonth } from '@/lib/finance/dates'
import type { Category } from '@/features/transactions/types'

/** Linha devolvida por `report_paid_totals` (já em centavos). */
export interface PaidTotalRow {
  /** Primeiro dia do mês do pagamento, "YYYY-MM-01". */
  month: string
  type: 'income' | 'expense'
  categoryId: string | null
  total: Cents
  count: number
}

export interface MonthReport {
  month: YearMonth
  income: Cents
  expense: Cents
  /** Recebido − pago no mês. */
  result: Cents
  /** Soma dos resultados de janeiro até este mês. */
  cumulative: Cents
  /** Mês ainda não chegou (depois do mês atual). */
  future: boolean
}

export interface CategoryTotal {
  categoryId: string | null
  name: string
  total: Cents
  count: number
  share: number
}

export interface YearReport {
  year: number
  months: MonthReport[]
  income: Cents
  expense: Cents
  result: Cents
  incomeByCategory: CategoryTotal[]
  expenseByCategory: CategoryTotal[]
  /** Algum pagamento no ano. */
  hasData: boolean
}

const pad2 = (n: number) => String(n).padStart(2, '0')

function byCategory(
  rows: readonly PaidTotalRow[],
  type: 'income' | 'expense',
  names: Map<string, string>,
): CategoryTotal[] {
  const acc = new Map<string, { total: Cents; count: number }>()
  for (const row of rows) {
    if (row.type !== type) continue
    const key = row.categoryId ?? ''
    const prev = acc.get(key) ?? { total: ZERO_CENTS, count: 0 }
    acc.set(key, { total: addCents(prev.total, row.total), count: prev.count + row.count })
  }
  const total = sumCents([...acc.values()].map((v) => v.total))
  return [...acc.entries()]
    .map(([id, v]) => ({
      categoryId: id || null,
      name: names.get(id) ?? 'Sem categoria',
      total: v.total,
      count: v.count,
      share: total > 0 ? v.total / total : 0,
    }))
    .sort((a, b) => b.total - a.total)
}

/**
 * Relatório anual em regime de caixa, a partir dos totais pagos do banco.
 * `currentMonth` marca meses futuros (sem dado ainda, não "zero de verdade").
 */
export function buildYearReport(
  rows: readonly PaidTotalRow[],
  year: number,
  categories: readonly Category[],
  currentMonth: YearMonth,
): YearReport {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  let cumulative = ZERO_CENTS
  const months: MonthReport[] = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${pad2(i + 1)}` as YearMonth
    const inMonth = rows.filter((r) => r.month.startsWith(month))
    const income = sumCents(inMonth.filter((r) => r.type === 'income').map((r) => r.total))
    const expense = sumCents(inMonth.filter((r) => r.type === 'expense').map((r) => r.total))
    const result = subtractCents(income, expense)
    cumulative = addCents(cumulative, result)
    return { month, income, expense, result, cumulative, future: month > currentMonth }
  })
  const income = sumCents(months.map((m) => m.income))
  const expense = sumCents(months.map((m) => m.expense))
  return {
    year,
    months,
    income,
    expense,
    result: subtractCents(income, expense),
    incomeByCategory: byCategory(rows, 'income', names),
    expenseByCategory: byCategory(rows, 'expense', names),
    hasData: rows.length > 0,
  }
}

/** Topo "redondo" do eixo Y: 1, 2 ou 5 × 10ⁿ acima do maior valor (em centavos). */
export function niceAxisMax(maxCents: number): number {
  if (maxCents <= 0) return 100000 // R$ 1.000,00 como escala mínima
  const exp = 10 ** Math.floor(Math.log10(maxCents))
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * exp >= maxCents) return step * exp
  }
  return 10 * exp
}
