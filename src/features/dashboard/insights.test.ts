import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { toIsoDate, type IsoDate } from '@/lib/finance/dates'
import { dueAgenda, dueWindowEnd, expensesByCategory } from '@/features/dashboard/insights'
import type { Category, Transaction } from '@/features/transactions/types'

const today = toIsoDate('2026-12-24')
let seq = 0

function tx(overrides: Partial<Transaction>): Transaction {
  seq += 1
  return {
    id: `t${seq}`,
    workspaceId: 'ws',
    type: 'expense',
    status: 'pending',
    description: `T${seq}`,
    amount: toCents(1000),
    accountId: 'a',
    destinationAccountId: null,
    categoryId: null,
    occurredOn: toIsoDate('2026-12-01'),
    dueOn: null,
    paidOn: null,
    referenceOn: toIsoDate('2026-12-01'),
    notes: null,
    recurrenceId: null,
    invoiceOn: null,
    installment: null,
    clientId: null,
    paymentMethod: null,
    revenueKind: null,
    reversalOf: null,
    crossTransfer: null,
    importRef: null,
    createdAt: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}
const d = (s: string): IsoDate => toIsoDate(s)

describe('dueAgenda (janela de 7 dias)', () => {
  it('separa vencidas, de hoje e próximas; ignora pagas, canceladas, sem vencimento e além de 7 dias', () => {
    const agenda = dueAgenda(
      [
        tx({ description: 'Luz (vence 31/12)', dueOn: d('2026-12-31') }), // hoje + 7: entra
        tx({ description: 'Internet (vence 01/01)', dueOn: d('2027-01-01') }), // hoje + 8: fora
        tx({ description: 'Cartão (venceu em novembro)', dueOn: d('2026-11-28') }),
        tx({ description: 'Aluguel (venceu ontem)', dueOn: d('2026-12-23') }),
        tx({ description: 'Água (hoje)', dueOn: today }),
        tx({ description: 'Paga', status: 'paid', dueOn: d('2026-12-20'), paidOn: today }),
        tx({ description: 'Cancelada', status: 'canceled', dueOn: d('2026-12-20') }),
        tx({ description: 'Sem vencimento' }),
        tx({ description: 'Cliente (receita amanhã)', type: 'income', dueOn: d('2026-12-25') }),
      ],
      today,
    )
    expect(agenda.overdue.map((t) => t.description)).toEqual([
      'Cartão (venceu em novembro)',
      'Aluguel (venceu ontem)',
    ])
    expect(agenda.dueToday.map((t) => t.description)).toEqual(['Água (hoje)'])
    expect(agenda.upcoming.map((t) => t.description)).toEqual([
      'Cliente (receita amanhã)',
      'Luz (vence 31/12)',
    ])
  })

  it('a janela termina em hoje + 7 dias, atravessando o ano', () => {
    expect(dueWindowEnd(today)).toBe('2026-12-31')
    expect(dueWindowEnd(d('2026-12-28'))).toBe('2027-01-04')
  })
})

describe('expensesByCategory', () => {
  const categories: Category[] = [
    { id: 'mor', kind: 'expense', name: 'Moradia', archived: false },
    { id: 'ali', kind: 'expense', name: 'Alimentação', archived: false },
    { id: 'tra', kind: 'expense', name: 'Transporte', archived: false },
  ]

  it('soma só despesas pagas, maiores primeiro, com fração do total', () => {
    const result = expensesByCategory(
      [
        tx({ status: 'paid', categoryId: 'ali', amount: toCents(35025) }),
        tx({ status: 'paid', categoryId: 'mor', amount: toCents(150000) }),
        tx({ status: 'paid', categoryId: 'ali', amount: toCents(14975) }),
        tx({ status: 'pending', categoryId: 'tra', amount: toCents(99999) }), // pendente: fora
        tx({ status: 'canceled', categoryId: 'tra', amount: toCents(5000) }), // cancelada: fora
        tx({ status: 'paid', type: 'income', categoryId: null, amount: toCents(500000) }),
        tx({ status: 'paid', type: 'transfer', amount: toCents(20000) }),
      ],
      categories,
    )
    expect(result.total).toBe(200000)
    expect(result.slices).toEqual([
      { categoryId: 'mor', name: 'Moradia', total: 150000, share: 0.75 },
      { categoryId: 'ali', name: 'Alimentação', total: 50000, share: 0.25 },
    ])
  })

  it('agrupa as menores em "Outras (n)" acima do limite', () => {
    const result = expensesByCategory(
      [
        tx({ status: 'paid', categoryId: 'mor', amount: toCents(300) }),
        tx({ status: 'paid', categoryId: 'ali', amount: toCents(200) }),
        tx({ status: 'paid', categoryId: 'tra', amount: toCents(100) }),
        tx({ status: 'paid', categoryId: 'x', amount: toCents(50) }),
      ],
      categories,
      2,
    )
    expect(result.slices.map((s) => [s.name, s.total])).toEqual([
      ['Moradia', 300],
      ['Alimentação', 200],
      ['Outras (2)', 150],
    ])
  })

  it('sem despesas pagas, total zero e nenhuma fatia', () => {
    expect(expensesByCategory([], categories)).toEqual({ total: 0, slices: [] })
  })
})
