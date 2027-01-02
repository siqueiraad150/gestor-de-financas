import { sumCents, type Cents } from '@/lib/finance/money'
import { daysBetween, type IsoDate } from '@/lib/finance/dates'
import type { Transaction } from '@/features/transactions/types'

export type PayableGroupKey = 'overdue' | 'today' | 'week' | 'later' | 'no_due'

export const payableGroupLabels: Record<PayableGroupKey, string> = {
  overdue: 'Vencidas',
  today: 'Vencem hoje',
  week: 'Próximos 7 dias',
  later: 'Mais adiante',
  no_due: 'Sem vencimento',
}

export interface PayableGroup {
  key: PayableGroupKey
  items: Transaction[]
  total: Cents
}

/**
 * Pendências de um tipo agrupadas por urgência (pendente não é pago — CLAUDE.md §5.5).
 * Vencida = vencimento antes de hoje (no dia seguinte ao vencimento, regra já aprovada).
 */
export function groupPayables(
  pending: readonly Transaction[],
  type: 'expense' | 'income',
  today: IsoDate,
): PayableGroup[] {
  const buckets: Record<PayableGroupKey, Transaction[]> = {
    overdue: [],
    today: [],
    week: [],
    later: [],
    no_due: [],
  }
  for (const t of pending) {
    if (t.type !== type || t.status !== 'pending') continue
    if (!t.dueOn) {
      buckets.no_due.push(t)
      continue
    }
    const days = daysBetween(today, t.dueOn)
    buckets[days < 0 ? 'overdue' : days === 0 ? 'today' : days <= 7 ? 'week' : 'later'].push(t)
  }
  const order: PayableGroupKey[] = ['overdue', 'today', 'week', 'later', 'no_due']
  return order
    .filter((k) => buckets[k].length > 0)
    .map((key) => {
      const items = [...buckets[key]].sort(
        (a, b) =>
          (a.dueOn ?? a.occurredOn).localeCompare(b.dueOn ?? b.occurredOn) ||
          a.description.localeCompare(b.description, 'pt-BR'),
      )
      return { key, items, total: sumCents(items.map((t) => t.amount)) }
    })
}
