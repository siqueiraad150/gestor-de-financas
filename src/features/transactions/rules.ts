import { negateCents, subtractCents, sumCents, ZERO_CENTS, type Cents } from '@/lib/finance/money'
import { getDueStatus, type DueStatus, type IsoDate } from '@/lib/finance/dates'
import type { Transaction, TransactionStatus, TransactionType } from '@/features/transactions/types'

/**
 * Data de referência (mês em que a movimentação aparece). Espelha a coluna gerada
 * `transactions.reference_on` (migration 20261224150000), usada aqui só em testes e na interface.
 */
export function referenceDate(t: {
  status: TransactionStatus
  occurredOn: IsoDate
  dueOn: IsoDate | null
  paidOn: IsoDate | null
}): IsoDate {
  if (t.status === 'paid') return t.paidOn ?? t.occurredOn
  if (t.status === 'pending') return t.dueOn ?? t.occurredOn
  return t.paidOn ?? t.dueOn ?? t.occurredOn
}

export interface MonthSummary {
  /** Receitas recebidas no mês (status pago, pela data do pagamento). */
  incomePaid: Cents
  /** Despesas pagas no mês. */
  expensePaid: Cents
  /** Resultado realizado: recebido − pago. Transferências não entram. */
  result: Cents
  /** Receitas pendentes com referência no mês (a receber). */
  incomePending: Cents
  /** Despesas pendentes com referência no mês (a pagar). */
  expensePending: Cents
}

/**
 * Totais do mês (regime de caixa). Regras (CLAUDE.md §5):
 * - transferência não é receita nem despesa → fica fora de todos os totais;
 * - pendente não é pago → aparece separado (a receber / a pagar), nunca no realizado;
 * - cancelada sai de todos os totais.
 * Recebe as movimentações já filtradas pelo mês (reference_on dentro do mês).
 */
/** Valor com o sinal do efeito nos totais: estorno conta ao contrário da original. */
export function effectiveAmount(t: Pick<Transaction, 'amount' | 'reversalOf'>): Cents {
  return t.reversalOf ? negateCents(t.amount) : t.amount
}

export function summarizeMonth(transactions: readonly Transaction[]): MonthSummary {
  const pick = (type: TransactionType, status: TransactionStatus) =>
    sumCents(
      transactions.filter((t) => t.type === type && t.status === status).map(effectiveAmount),
    )
  const incomePaid = pick('income', 'paid')
  const expensePaid = pick('expense', 'paid')
  return {
    incomePaid,
    expensePaid,
    result: subtractCents(incomePaid, expensePaid),
    incomePending: pick('income', 'pending'),
    expensePending: pick('expense', 'pending'),
  }
}

/** Efeito da movimentação numa conta específica (para filtros por conta e extratos). */
export function signedAmountFor(t: Transaction, accountId?: string): Cents {
  if (t.type === 'income') return effectiveAmount(t)
  if (t.type === 'expense') return negateCents(effectiveAmount(t))
  // Transferência entre ambientes: um só lado neste ambiente.
  if (t.crossTransfer) return t.crossTransfer.direction === 'in' ? t.amount : negateCents(t.amount)
  // Transferência: sai da origem, entra no destino; sem conta informada, efeito total é zero.
  if (accountId && t.destinationAccountId === accountId) return t.amount
  if (accountId && t.accountId === accountId) return negateCents(t.amount)
  return ZERO_CENTS
}

export type DisplayStatus =
  | { kind: 'paid'; label: string }
  | { kind: 'canceled'; label: string }
  | { kind: 'pending'; label: string; due: DueStatus | null }

/** Rótulo de status em texto (o estado nunca é comunicado só por cor). */
export function displayStatus(t: Transaction, today: IsoDate): DisplayStatus {
  if (t.status === 'canceled') return { kind: 'canceled', label: 'Cancelada' }
  if (t.status === 'paid') {
    const label = t.type === 'income' ? 'Recebida' : t.type === 'expense' ? 'Paga' : 'Realizada'
    return { kind: 'paid', label }
  }
  if (!t.dueOn) return { kind: 'pending', label: 'Pendente', due: null }
  const due = getDueStatus(t.dueOn, today)
  const label = due === 'overdue' ? 'Vencida' : due === 'due_today' ? 'Vence hoje' : 'A vencer'
  return { kind: 'pending', label, due }
}

export interface DayGroup {
  date: IsoDate
  transactions: Transaction[]
}

/** Agrupa por data de referência, do dia mais recente para o mais antigo. */
export function groupByDay(transactions: readonly Transaction[]): DayGroup[] {
  const map = new Map<IsoDate, Transaction[]>()
  for (const t of transactions) {
    const list = map.get(t.referenceOn) ?? []
    list.push(t)
    map.set(t.referenceOn, list)
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([date, list]) => ({
      date,
      transactions: list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    }))
}

export const transactionTypeLabels: Record<TransactionType, string> = {
  income: 'Receita',
  expense: 'Despesa',
  transfer: 'Transferência',
}

/** Texto comparável: minúsculas e sem acentos ("Água" ≈ "agua"). */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('pt-BR')
    .trim()
}

/**
 * Busca por texto: todas as palavras precisam aparecer na descrição, nas observações,
 * na categoria ou nas contas da movimentação (ordem e acentos não importam).
 */
export function matchesSearch(
  t: Transaction,
  query: string,
  names: { category?: string; accounts: string[] },
): boolean {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const haystack = normalizeSearch(
    [t.description, t.notes ?? '', names.category ?? '', ...names.accounts].join(' '),
  )
  return words.every((w) => haystack.includes(w))
}
