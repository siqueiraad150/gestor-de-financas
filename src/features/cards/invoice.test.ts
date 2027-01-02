import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { toIsoDate } from '@/lib/finance/dates'
import {
  buildInvoices,
  closingForDue,
  invoiceForPayment,
  invoiceForPurchase,
  limitUsage,
} from '@/features/cards/invoice'
import type { Transaction } from '@/features/transactions/types'

const d = (s: string) => toIsoDate(s)
const nubank = { closingDay: 3, dueDay: 10 }

let seq = 0
function tx(overrides: Partial<Transaction>): Transaction {
  seq += 1
  return {
    id: `t${seq}`,
    workspaceId: 'ws',
    type: 'expense',
    status: 'paid',
    description: `T${seq}`,
    amount: toCents(1000),
    accountId: 'card',
    destinationAccountId: null,
    categoryId: 'cat',
    occurredOn: d('2026-12-15'),
    dueOn: null,
    paidOn: d('2026-12-15'),
    referenceOn: d('2026-12-15'),
    notes: null,
    recurrenceId: null,
    invoiceOn: d('2027-01-10'),
    installment: null,
    clientId: null,
    paymentMethod: null,
    revenueKind: null,
    reversalOf: null,
    crossTransfer: null,
    importRef: null,
    createdAt: '2026-12-15T00:00:00Z',
    ...overrides,
  }
}

describe('datas de fatura (mesma regra do banco)', () => {
  it('fecha 3, vence 10: antes do fechamento fica no mês; no dia do fechamento vai para a seguinte', () => {
    expect(invoiceForPurchase(d('2026-12-15'), nubank)).toBe('2027-01-10')
    expect(invoiceForPurchase(d('2027-01-02'), nubank)).toBe('2027-01-10')
    expect(invoiceForPurchase(d('2027-01-03'), nubank)).toBe('2027-02-10')
  })

  it('vencimento menor que o fechamento: vence no mês seguinte', () => {
    const card = { closingDay: 25, dueDay: 5 }
    expect(invoiceForPurchase(d('2026-12-10'), card)).toBe('2027-01-05')
    expect(invoiceForPurchase(d('2026-12-26'), card)).toBe('2027-02-05')
    expect(closingForDue(d('2027-01-05'), card)).toBe('2026-12-25')
  })

  it('fechamento dia 31 em fevereiro = dia 28', () => {
    expect(invoiceForPurchase(d('2027-02-27'), { closingDay: 31, dueDay: 7 })).toBe('2027-03-07')
  })

  it('pagamento sem fatura informada quita a última que fechou', () => {
    expect(invoiceForPayment(d('2027-01-08'), nubank)).toBe('2027-01-10')
    expect(invoiceForPayment(d('2027-01-12'), nubank)).toBe('2027-01-10')
    expect(invoiceForPayment(d('2027-01-02'), nubank)).toBe('2026-12-10')
  })
})

describe('buildInvoices', () => {
  it('total, situação e pagamento: transferência quita sem virar despesa', () => {
    const list = [
      tx({ amount: toCents(30000) }),
      tx({ amount: toCents(20000), status: 'canceled' }),
      tx({
        type: 'transfer',
        accountId: 'bank',
        destinationAccountId: 'card',
        categoryId: null,
        amount: toCents(30000),
        invoiceOn: d('2027-01-10'),
      }),
    ]
    const [jan] = buildInvoices('card', nubank, list, d('2027-01-04'))
    expect(jan).toMatchObject({
      dueOn: '2027-01-10',
      closingOn: '2027-01-03',
      total: 30000,
      paid: 30000,
      remaining: 0,
      status: 'paid',
    })
  })

  it('aberta antes do fechamento; fechada até o vencimento; vencida depois', () => {
    const list = [tx({ amount: toCents(5000) })]
    expect(buildInvoices('card', nubank, list, d('2026-12-20'))[0].status).toBe('open')
    expect(buildInvoices('card', nubank, list, d('2027-01-10'))[0].status).toBe('closed')
    expect(buildInvoices('card', nubank, list, d('2027-01-11'))[0].status).toBe('overdue')
  })

  it('pagamento parcial: faltam R$ 500 na própria fatura', () => {
    const list = [
      tx({ amount: toCents(150000) }),
      tx({
        type: 'transfer',
        accountId: 'bank',
        destinationAccountId: 'card',
        categoryId: null,
        amount: toCents(100000),
      }),
    ]
    const [jan] = buildInvoices('card', nubank, list, d('2027-01-12'))
    expect(jan.remaining).toBe(50000)
    expect(jan.status).toBe('overdue')
  })

  it('compra cancelada depois de paga: sobra crédito que abate a próxima fatura', () => {
    const list = [
      tx({ amount: toCents(30000), status: 'canceled' }),
      tx({ amount: toCents(10000) }),
      tx({
        type: 'transfer',
        accountId: 'bank',
        destinationAccountId: 'card',
        categoryId: null,
        amount: toCents(40000),
      }),
      tx({ amount: toCents(50000), invoiceOn: d('2027-02-10'), occurredOn: d('2027-01-05') }),
    ]
    const [jan, feb] = buildInvoices('card', nubank, list, d('2027-01-20'))
    expect(jan).toMatchObject({ total: 10000, paid: 40000, remaining: 0 })
    expect(feb).toMatchObject({ total: 50000, creditApplied: 30000, remaining: 20000 })
  })

  it('pagamento pendente (agendado) ainda não conta como pago', () => {
    const list = [
      tx({ amount: toCents(10000) }),
      tx({
        type: 'transfer',
        status: 'pending',
        accountId: 'bank',
        destinationAccountId: 'card',
        categoryId: null,
        amount: toCents(10000),
        paidOn: null,
      }),
    ]
    expect(buildInvoices('card', nubank, list, d('2027-01-05'))[0].remaining).toBe(10000)
  })
})

describe('limitUsage', () => {
  it('usado = o que se deve (inclui parcelas futuras); disponível = limite − usado', () => {
    expect(limitUsage(toCents(-120000), toCents(500000))).toEqual({
      used: 120000,
      available: 380000,
      share: 0.24,
    })
    expect(limitUsage(toCents(2000), null)).toEqual({ used: 0, available: null, share: null })
  })
})
