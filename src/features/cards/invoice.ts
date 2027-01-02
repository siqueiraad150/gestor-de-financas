import { effectiveAmount } from '@/features/transactions/rules'
import { addCents, subtractCents, sumCents, ZERO_CENTS, type Cents } from '@/lib/finance/money'
import {
  addYearMonths,
  daysInMonth,
  toIsoDate,
  yearMonthOf,
  type IsoDate,
  type YearMonth,
} from '@/lib/finance/dates'
import type { CardSettings } from '@/features/accounts/types'
import type { Transaction } from '@/features/transactions/types'

/**
 * Datas de fatura. Espelham as funções do banco (migration 20261226100100_credit_cards):
 * private.card_invoice_for_purchase / card_invoice_for_payment / card_due_for_closing.
 * A fatura é identificada pela data de vencimento.
 */

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Dia do mês com limite no último dia (31 em fevereiro → 28 ou 29). */
export function clampedDay(month: YearMonth, day: number): IsoDate {
  const [y, m] = month.split('-').map(Number)
  return toIsoDate(`${month}-${pad2(Math.min(day, daysInMonth(y, m)))}`)
}

/** Vencimento da fatura que fecha em `closing`. Vencimento ≤ fechamento = mês seguinte. */
export function dueForClosing(closing: IsoDate, card: Pick<CardSettings, 'closingDay' | 'dueDay'>) {
  const month = yearMonthOf(closing)
  return clampedDay(card.dueDay > card.closingDay ? month : addYearMonths(month, 1), card.dueDay)
}

/** Fechamento da fatura que vence em `due` (inverso de dueForClosing). */
export function closingForDue(due: IsoDate, card: Pick<CardSettings, 'closingDay' | 'dueDay'>) {
  const month = yearMonthOf(due)
  return clampedDay(
    card.dueDay > card.closingDay ? month : addYearMonths(month, -1),
    card.closingDay,
  )
}

/**
 * Fatura de uma compra: antes do dia de fechamento, a fatura que fecha no mês;
 * no dia do fechamento ou depois, a seguinte.
 * Ex. (fecha 3, vence 10): 15/12 → 10/01 · 02/01 → 10/01 · 03/01 → 10/02.
 */
export function invoiceForPurchase(on: IsoDate, card: Pick<CardSettings, 'closingDay' | 'dueDay'>) {
  const month = yearMonthOf(on)
  const closingThisMonth = clampedDay(month, card.closingDay)
  const closing =
    on < closingThisMonth ? closingThisMonth : clampedDay(addYearMonths(month, 1), card.closingDay)
  return dueForClosing(closing, card)
}

/** Fatura que um pagamento quita por padrão: a última que fechou até a data. */
export function invoiceForPayment(on: IsoDate, card: Pick<CardSettings, 'closingDay' | 'dueDay'>) {
  const month = yearMonthOf(on)
  const closingThisMonth = clampedDay(month, card.closingDay)
  const closing =
    on >= closingThisMonth
      ? closingThisMonth
      : clampedDay(addYearMonths(month, -1), card.closingDay)
  return dueForClosing(closing, card)
}

export type InvoiceStatus = 'open' | 'closed' | 'overdue' | 'paid'

export const invoiceStatusLabels: Record<InvoiceStatus, string> = {
  open: 'Aberta',
  closed: 'Fechada',
  overdue: 'Vencida',
  paid: 'Paga',
}

export interface Invoice {
  /** Vencimento: identifica a fatura. */
  dueOn: IsoDate
  closingOn: IsoDate
  /** Compras (despesas não canceladas) desta fatura, mais antigas primeiro. */
  purchases: Transaction[]
  /** Pagamentos realizados (transferências pagas para o cartão) desta fatura. */
  payments: Transaction[]
  total: Cents
  paid: Cents
  /** Crédito que sobrou de faturas anteriores (pagamento maior que o total) e abate esta. */
  creditApplied: Cents
  /** Quanto falta pagar (nunca negativo). */
  remaining: Cents
  status: InvoiceStatus
}

const byDate = (a: Transaction, b: Transaction) =>
  a.occurredOn < b.occurredOn ? -1 : a.occurredOn > b.occurredOn ? 1 : 0

/**
 * Faturas de um cartão a partir das movimentações dele, da mais antiga para a mais nova.
 * - total = compras não canceladas; pago = transferências pagas para o cartão naquela fatura;
 * - pagamento a mais (ex.: compra cancelada depois de paga) vira crédito que abate a próxima;
 * - pagamento a menos continua devido NA PRÓPRIA fatura ("faltam R$ X"), sem juros automáticos.
 */
export function buildInvoices(
  cardId: string,
  card: Pick<CardSettings, 'closingDay' | 'dueDay'>,
  transactions: readonly Transaction[],
  today: IsoDate,
): Invoice[] {
  const groups = new Map<IsoDate, { purchases: Transaction[]; payments: Transaction[] }>()
  const group = (due: IsoDate) => {
    let g = groups.get(due)
    if (!g) groups.set(due, (g = { purchases: [], payments: [] }))
    return g
  }
  for (const t of transactions) {
    if (t.status === 'canceled' || !t.invoiceOn) continue
    if (t.type === 'expense' && t.accountId === cardId) group(t.invoiceOn).purchases.push(t)
    else if (t.type === 'transfer' && t.destinationAccountId === cardId && t.status === 'paid') {
      group(t.invoiceOn).payments.push(t)
    }
  }

  let credit = ZERO_CENTS
  return [...groups.keys()].sort().map((dueOn) => {
    const g = groups.get(dueOn)!
    const total = sumCents(g.purchases.map(effectiveAmount))
    const paid = sumCents(g.payments.map((t) => t.amount))
    const creditApplied = credit
    const balance = subtractCents(total, addCents(paid, creditApplied))
    credit = balance < 0 ? (-balance as Cents) : ZERO_CENTS
    const remaining = balance > 0 ? balance : ZERO_CENTS
    const closingOn = closingForDue(dueOn, card)
    const status: InvoiceStatus =
      today < closingOn ? 'open' : remaining === 0 ? 'paid' : today <= dueOn ? 'closed' : 'overdue'
    return {
      dueOn,
      closingOn,
      purchases: g.purchases.sort(byDate),
      payments: g.payments.sort(byDate),
      total,
      paid,
      creditApplied,
      remaining,
      status,
    }
  })
}

/** Fatura vazia (mês sem compras), para navegar entre meses. */
export function emptyInvoice(
  dueOn: IsoDate,
  card: Pick<CardSettings, 'closingDay' | 'dueDay'>,
  today: IsoDate,
): Invoice {
  const closingOn = closingForDue(dueOn, card)
  return {
    dueOn,
    closingOn,
    purchases: [],
    payments: [],
    total: ZERO_CENTS,
    paid: ZERO_CENTS,
    creditApplied: ZERO_CENTS,
    remaining: ZERO_CENTS,
    status: today < closingOn ? 'open' : 'paid',
  }
}

/** Fatura com vencimento no mês informado (as datas de vencimento identificam a fatura). */
export function invoiceInMonth(
  invoices: readonly Invoice[],
  month: YearMonth,
  card: Pick<CardSettings, 'closingDay' | 'dueDay'>,
  today: IsoDate,
): Invoice {
  return (
    invoices.find((i) => yearMonthOf(i.dueOn) === month) ??
    emptyInvoice(clampedDay(month, card.dueDay), card, today)
  )
}

/** Quanto do limite está em uso: tudo que se deve no cartão (inclui parcelas futuras). */
export function limitUsage(currentBalance: Cents, limit: Cents | null) {
  const used = currentBalance < 0 ? (-currentBalance as Cents) : ZERO_CENTS
  if (limit === null) return { used, available: null, share: null }
  return {
    used,
    available: subtractCents(limit, used),
    share: limit > 0 ? Math.min(1, used / limit) : 1,
  }
}

export interface CardOverview {
  invoices: Invoice[]
  /** Fatura em que caem as compras de hoje. */
  current: Invoice
  /** Fatura fechada mais antiga ainda com valor a pagar (vencida ou a vencer). */
  toPay: Invoice | null
  usage: ReturnType<typeof limitUsage>
}

export function cardOverview(
  card: { id: string; currentBalance: Cents; card: CardSettings },
  transactions: readonly Transaction[],
  today: IsoDate,
): CardOverview {
  const invoices = buildInvoices(card.id, card.card, transactions, today)
  const currentDue = invoiceForPurchase(today, card.card)
  return {
    invoices,
    current:
      invoices.find((i) => i.dueOn === currentDue) ?? emptyInvoice(currentDue, card.card, today),
    toPay:
      invoices.find((i) => (i.status === 'closed' || i.status === 'overdue') && i.remaining > 0) ??
      null,
    usage: limitUsage(card.currentBalance, card.card.limit),
  }
}
