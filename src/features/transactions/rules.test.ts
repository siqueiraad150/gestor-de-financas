import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { toIsoDate } from '@/lib/finance/dates'
import {
  displayStatus,
  groupByDay,
  referenceDate,
  signedAmountFor,
  summarizeMonth,
} from '@/features/transactions/rules'
import type { Transaction } from '@/features/transactions/types'

let seq = 0
function tx(overrides: Partial<Transaction> & Pick<Transaction, 'type' | 'amount'>): Transaction {
  seq += 1
  const base: Transaction = {
    id: `t${seq}`,
    workspaceId: 'ws',
    status: 'paid',
    description: 'x',
    accountId: 'corrente',
    destinationAccountId: null,
    categoryId: overrides.type === 'transfer' ? null : 'cat',
    occurredOn: toIsoDate('2026-12-05'),
    dueOn: null,
    paidOn: toIsoDate('2026-12-05'),
    referenceOn: toIsoDate('2026-12-05'),
    notes: null,
    createdAt: `2026-12-05T10:00:0${seq % 10}Z`,
    ...overrides,
  }
  return base
}
const d = toIsoDate

describe('referenceDate (mês em que aparece; espelha a coluna do banco)', () => {
  it('paga usa a data do pagamento: lançada em 28/11 e paga em 05/12 entra em dezembro', () => {
    expect(
      referenceDate({
        status: 'paid',
        occurredOn: d('2026-11-28'),
        dueOn: null,
        paidOn: d('2026-12-05'),
      }),
    ).toBe('2026-12-05')
  })
  it('pendente usa o vencimento; sem vencimento, a data do lançamento', () => {
    expect(
      referenceDate({
        status: 'pending',
        occurredOn: d('2026-12-20'),
        dueOn: d('2027-01-10'),
        paidOn: null,
      }),
    ).toBe('2027-01-10')
    expect(
      referenceDate({ status: 'pending', occurredOn: d('2026-12-15'), dueOn: null, paidOn: null }),
    ).toBe('2026-12-15')
  })
  it('cancelada mantém a data que tinha', () => {
    expect(
      referenceDate({
        status: 'canceled',
        occurredOn: d('2026-12-01'),
        dueOn: d('2026-12-10'),
        paidOn: d('2026-12-08'),
      }),
    ).toBe('2026-12-08')
  })
})

describe('summarizeMonth (regime de caixa)', () => {
  it('aplica as regras aprovadas com os exemplos da proposta', () => {
    const summary = summarizeMonth([
      // Regra 1: receita recebida de R$ 1.000,00
      tx({ type: 'income', amount: toCents(100000) }),
      // Regra 2: despesa pendente de R$ 200,00 → só em "a pagar"
      tx({
        type: 'expense',
        amount: toCents(20000),
        status: 'pending',
        paidOn: null,
        dueOn: d('2026-12-10'),
      }),
      // Regra 3: transferência de R$ 500,00 → fora de receitas e despesas
      tx({ type: 'transfer', amount: toCents(50000), destinationAccountId: 'poupanca' }),
      // Regra 4: despesa de R$ 80,00 cancelada → fora de tudo
      tx({ type: 'expense', amount: toCents(8000), status: 'canceled' }),
      // Despesa paga de R$ 350,25 e receita pendente de R$ 120,00
      tx({ type: 'expense', amount: toCents(35025) }),
      tx({ type: 'income', amount: toCents(12000), status: 'pending', paidOn: null }),
    ])
    expect(summary).toEqual({
      incomePaid: 100000,
      expensePaid: 35025,
      result: 64975,
      incomePending: 12000,
      expensePending: 20000,
    })
  })

  it('resultado pode ser negativo e soma é exata em centavos', () => {
    const summary = summarizeMonth([
      tx({ type: 'income', amount: toCents(10) }),
      tx({ type: 'income', amount: toCents(20) }),
      tx({ type: 'expense', amount: toCents(35) }),
    ])
    expect(summary.result).toBe(-5)
  })

  it('mês vazio soma zero', () => {
    expect(summarizeMonth([])).toEqual({
      incomePaid: 0,
      expensePaid: 0,
      result: 0,
      incomePending: 0,
      expensePending: 0,
    })
  })
})

describe('signedAmountFor', () => {
  it('receita soma, despesa subtrai; transferência depende da conta', () => {
    expect(signedAmountFor(tx({ type: 'income', amount: toCents(500) }))).toBe(500)
    expect(signedAmountFor(tx({ type: 'expense', amount: toCents(500) }))).toBe(-500)
    const transfer = tx({
      type: 'transfer',
      amount: toCents(500),
      destinationAccountId: 'poupanca',
    })
    expect(signedAmountFor(transfer, 'corrente')).toBe(-500)
    expect(signedAmountFor(transfer, 'poupanca')).toBe(500)
    // Sem conta: a transferência não muda o total.
    expect(signedAmountFor(transfer)).toBe(0)
  })
})

describe('displayStatus', () => {
  const today = d('2026-12-24')
  it('pendente mostra o vencimento em texto (regra confirmada: no dia "Vence hoje", depois "Vencida")', () => {
    const pending = (dueOn: string | null) =>
      displayStatus(
        tx({
          type: 'expense',
          amount: toCents(1),
          status: 'pending',
          paidOn: null,
          dueOn: dueOn ? d(dueOn) : null,
        }),
        today,
      ).label
    expect(pending('2026-12-23')).toBe('Vencida')
    expect(pending('2026-12-24')).toBe('Vence hoje')
    expect(pending('2026-12-25')).toBe('A vencer')
    expect(pending(null)).toBe('Pendente')
  })
  it('pago depende do tipo; cancelada é explícita', () => {
    expect(displayStatus(tx({ type: 'income', amount: toCents(1) }), today).label).toBe('Recebida')
    expect(displayStatus(tx({ type: 'expense', amount: toCents(1) }), today).label).toBe('Paga')
    expect(
      displayStatus(tx({ type: 'transfer', amount: toCents(1), destinationAccountId: 'p' }), today)
        .label,
    ).toBe('Realizada')
    expect(
      displayStatus(tx({ type: 'expense', amount: toCents(1), status: 'canceled' }), today).label,
    ).toBe('Cancelada')
  })
})

describe('groupByDay', () => {
  it('agrupa pela data de referência, do dia mais recente para o mais antigo', () => {
    const groups = groupByDay([
      tx({ type: 'income', amount: toCents(1), referenceOn: d('2026-12-02') }),
      tx({ type: 'income', amount: toCents(1), referenceOn: d('2026-12-20') }),
      tx({ type: 'income', amount: toCents(1), referenceOn: d('2026-12-02') }),
    ])
    expect(groups.map((g) => [g.date, g.transactions.length])).toEqual([
      ['2026-12-20', 1],
      ['2026-12-02', 2],
    ])
  })
})
