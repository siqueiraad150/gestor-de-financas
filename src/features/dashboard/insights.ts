import { effectiveAmount } from '@/features/transactions/rules'
import { addCents, sumCents, ZERO_CENTS, type Cents } from '@/lib/finance/money'
import { addDays, type IsoDate } from '@/lib/finance/dates'
import type { Category, Transaction } from '@/features/transactions/types'
import type { Account, CardSettings } from '@/features/accounts/types'
import { cardOverview, type Invoice } from '@/features/cards/invoice'

/** Janela da agenda de vencimentos: hoje + 7 dias. */
export const DUE_SOON_DAYS = 7

export interface DueAgenda {
  /** Pendentes com vencimento antes de hoje (de qualquer mês). */
  overdue: Transaction[]
  /** Pendentes que vencem hoje. */
  dueToday: Transaction[]
  /** Pendentes que vencem de amanhã até hoje + DUE_SOON_DAYS. */
  upcoming: Transaction[]
}

/** Fatura fechada com valor a pagar, para a agenda de vencimentos. */
export interface InvoiceDue {
  cardId: string
  cardName: string
  invoice: Invoice
}

export interface InvoiceAgenda {
  overdue: InvoiceDue[]
  dueToday: InvoiceDue[]
  upcoming: InvoiceDue[]
}

/**
 * Faturas fechadas ainda a pagar, por urgência (mesma janela das pendências).
 * Aberta ainda não entra: o valor pode mudar até o fechamento.
 */
export function invoiceAgenda(
  accounts: readonly Account[],
  cardTransactions: readonly Transaction[],
  today: IsoDate,
): InvoiceAgenda {
  const end = dueWindowEnd(today)
  const dues: InvoiceDue[] = []
  for (const a of accounts) {
    if (!a.card || a.archivedAt) continue
    const card = a as Account & { card: CardSettings }
    for (const invoice of cardOverview(card, cardTransactions, today).invoices) {
      if ((invoice.status === 'closed' || invoice.status === 'overdue') && invoice.remaining > 0) {
        dues.push({ cardId: a.id, cardName: a.name, invoice })
      }
    }
  }
  dues.sort((x, y) => (x.invoice.dueOn < y.invoice.dueOn ? -1 : 1))
  return {
    overdue: dues.filter((d) => d.invoice.dueOn < today),
    dueToday: dues.filter((d) => d.invoice.dueOn === today),
    upcoming: dues.filter((d) => d.invoice.dueOn > today && d.invoice.dueOn <= end),
  }
}

/** Último dia da janela da agenda (inclusivo), para a consulta ao banco. */
export function dueWindowEnd(today: IsoDate): IsoDate {
  return addDays(today, DUE_SOON_DAYS)
}

/**
 * Separa pendências por urgência. Só entram pendentes com vencimento (sem vencimento não há
 * "vencida"); pagas e canceladas ficam fora. Ordem: vencimento mais próximo primeiro.
 */
export function dueAgenda(transactions: readonly Transaction[], today: IsoDate): DueAgenda {
  const end = dueWindowEnd(today)
  const pending = transactions
    .filter((t): t is Transaction & { dueOn: IsoDate } => t.status === 'pending' && !!t.dueOn)
    .sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0))
  return {
    overdue: pending.filter((t) => t.dueOn < today),
    dueToday: pending.filter((t) => t.dueOn === today),
    upcoming: pending.filter((t) => t.dueOn > today && t.dueOn <= end),
  }
}

export interface CategorySlice {
  /** id da categoria, ou null para o grupo "Outras". */
  categoryId: string | null
  name: string
  total: Cents
  /** Fração do total de despesas pagas (0–1). */
  share: number
}

/**
 * Despesas PAGAS do mês por categoria, maiores primeiro (regime de caixa, como o resumo do mês).
 * Pendentes, canceladas, receitas e transferências não entram. Acima de `maxItems`, as menores
 * são somadas em "Outras (n)".
 */
export function expensesByCategory(
  transactions: readonly Transaction[],
  categories: readonly Category[],
  maxItems = 4,
): { total: Cents; slices: CategorySlice[] } {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  const totals = new Map<string, Cents>()
  for (const t of transactions) {
    if (t.type !== 'expense' || t.status !== 'paid') continue
    const key = t.categoryId ?? ''
    totals.set(key, addCents(totals.get(key) ?? ZERO_CENTS, effectiveAmount(t)))
  }
  const total = sumCents(totals.values())
  const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1])
  const share = (value: Cents) => (total > 0 ? value / total : 0)

  const slices: CategorySlice[] = sorted.slice(0, maxItems).map(([id, value]) => ({
    categoryId: id || null,
    name: names.get(id) ?? 'Sem categoria',
    total: value,
    share: share(value),
  }))
  const rest = sorted.slice(maxItems)
  if (rest.length > 0) {
    const value = sumCents(rest.map(([, v]) => v))
    slices.push({
      categoryId: null,
      name: `Outras (${rest.length})`,
      total: value,
      share: share(value),
    })
  }
  return { total, slices }
}
