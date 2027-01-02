import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { toIsoDate, toYearMonth } from '@/lib/finance/dates'
import {
  budgetAlerts,
  budgetStatus,
  buildMonthBudget,
  limitFor,
  percentUsed,
} from '@/features/planning/budget'
import type { BudgetEntry } from '@/features/planning/types'
import type { Category, Transaction } from '@/features/transactions/types'

const ym = toYearMonth
const c = toCents
let seq = 0

function tx(overrides: Partial<Transaction>): Transaction {
  seq += 1
  return {
    id: `t${seq}`,
    workspaceId: 'ws',
    type: 'expense',
    status: 'paid',
    description: `T${seq}`,
    amount: c(1000),
    accountId: 'a',
    destinationAccountId: null,
    categoryId: 'food',
    occurredOn: toIsoDate('2026-12-05'),
    dueOn: null,
    paidOn: toIsoDate('2026-12-05'),
    referenceOn: toIsoDate('2026-12-05'),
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

const categories: Category[] = [
  { id: 'food', kind: 'expense', name: 'Alimentação', archived: false },
  { id: 'fun', kind: 'expense', name: 'Lazer', archived: false },
  { id: 'home', kind: 'expense', name: 'Moradia', archived: false },
  { id: 'salary', kind: 'income', name: 'Salário', archived: false },
]

describe('limitFor (vale do mês em diante)', () => {
  const entries: BudgetEntry[] = [
    { categoryId: 'food', from: ym('2026-12'), limit: c(80000) },
    { categoryId: 'food', from: ym('2027-02'), limit: c(100000) },
    { categoryId: 'food', from: ym('2027-04'), limit: null },
  ]
  it('usa a última alteração até o mês; antes da primeira e depois de remover, sem limite', () => {
    expect(limitFor(entries, 'food', ym('2026-11'))).toBeNull()
    expect(limitFor(entries, 'food', ym('2026-12'))).toBe(80000)
    expect(limitFor(entries, 'food', ym('2027-01'))).toBe(80000)
    expect(limitFor(entries, 'food', ym('2027-03'))).toBe(100000)
    expect(limitFor(entries, 'food', ym('2027-05'))).toBeNull()
    expect(limitFor(entries, 'fun', ym('2027-01'))).toBeNull()
  })
})

describe('budgetStatus e percentUsed', () => {
  it('até 80% no limite; de 80% a 100% perto; acima de 100% estourou', () => {
    expect(budgetStatus(c(63999), c(80000))).toBe('ok')
    expect(budgetStatus(c(64000), c(80000))).toBe('near')
    expect(budgetStatus(c(80000), c(80000))).toBe('near')
    expect(budgetStatus(c(80001), c(80000))).toBe('over')
  })
  it('percentual arredonda para baixo', () => {
    expect(percentUsed(c(65000), c(80000))).toBe(81)
    expect(percentUsed(c(79999), c(80000))).toBe(99)
    expect(percentUsed(c(120000), c(80000))).toBe(150)
  })
})

describe('buildMonthBudget', () => {
  it('exemplo aprovado: Alimentação R$ 800, R$ 650 pagos e R$ 100 pendentes', () => {
    const budget = buildMonthBudget(
      ym('2026-12'),
      [{ categoryId: 'food', from: ym('2026-12'), limit: c(80000) }],
      categories,
      [
        tx({ amount: c(50000) }),
        tx({ amount: c(15000) }),
        tx({ amount: c(10000), status: 'pending', paidOn: null, dueOn: toIsoDate('2026-12-20') }),
      ],
    )
    expect(budget.lines).toHaveLength(1)
    expect(budget.lines[0]).toMatchObject({
      name: 'Alimentação',
      limit: 80000,
      spent: 65000,
      pending: 10000,
      left: 15000,
      leftAfterPending: 5000,
      percent: 81,
      status: 'near',
    })
  })

  it('ignora transferências, canceladas e receitas; separa o que não tem limite', () => {
    const budget = buildMonthBudget(
      ym('2026-12'),
      [{ categoryId: 'food', from: ym('2026-11'), limit: c(50000) }],
      categories,
      [
        tx({ amount: c(20000) }),
        tx({ amount: c(99900), status: 'canceled' }),
        tx({ type: 'transfer', categoryId: null, amount: c(150000) }),
        tx({ type: 'income', categoryId: 'salary', amount: c(500000) }),
        tx({ categoryId: 'fun', amount: c(30000) }),
        tx({ categoryId: 'home', amount: c(120000) }),
      ],
    )
    expect(budget.lines.map((l) => [l.name, l.spent])).toEqual([['Alimentação', 20000]])
    expect(budget.unbudgeted).toEqual({ spent: 150000, categories: 2 })
    expect(budget.totals).toEqual({ limit: 50000, spent: 20000, pending: 0 })
  })

  it('ordena estouradas, perto do limite e depois pelo nome; alertas só com as duas primeiras', () => {
    const entries: BudgetEntry[] = [
      { categoryId: 'food', from: ym('2026-12'), limit: c(10000) },
      { categoryId: 'fun', from: ym('2026-12'), limit: c(10000) },
      { categoryId: 'home', from: ym('2026-12'), limit: c(10000) },
    ]
    const budget = buildMonthBudget(ym('2026-12'), entries, categories, [
      tx({ categoryId: 'food', amount: c(1000) }),
      tx({ categoryId: 'fun', amount: c(9000) }),
      tx({ categoryId: 'home', amount: c(12000) }),
    ])
    expect(budget.lines.map((l) => [l.name, l.status])).toEqual([
      ['Moradia', 'over'],
      ['Lazer', 'near'],
      ['Alimentação', 'ok'],
    ])
    expect(budget.lines[0].left).toBe(-2000)
    expect(budgetAlerts(budget).map((l) => l.name)).toEqual(['Moradia', 'Lazer'])
  })
})
