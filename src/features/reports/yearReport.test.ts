import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { toYearMonth } from '@/lib/finance/dates'
import { buildYearReport, niceAxisMax, type PaidTotalRow } from '@/features/reports/yearReport'
import type { Category } from '@/features/transactions/types'

const categories: Category[] = [
  { id: 'sal', kind: 'income', name: 'Salário', archived: false },
  { id: 'mor', kind: 'expense', name: 'Moradia', archived: false },
  { id: 'ali', kind: 'expense', name: 'Alimentação', archived: true },
]

const row = (
  month: string,
  type: 'income' | 'expense',
  categoryId: string | null,
  total: number,
  count = 1,
): PaidTotalRow => ({ month, type, categoryId, total: toCents(total), count })

describe('buildYearReport', () => {
  const rows = [
    row('2026-01-01', 'income', 'sal', 500000),
    row('2026-01-01', 'expense', 'mor', 150000),
    row('2026-01-01', 'expense', 'ali', 50000, 3),
    row('2026-02-01', 'income', 'sal', 500000),
    row('2026-02-01', 'expense', 'mor', 600000),
    row('2026-03-01', 'expense', null, 10000),
  ]
  const report = buildYearReport(rows, 2026, categories, toYearMonth('2026-03'))

  it('12 meses com resultado e acumulado; meses depois do atual marcados como futuros', () => {
    expect(report.months).toHaveLength(12)
    expect(report.months.slice(0, 3)).toEqual([
      {
        month: '2026-01',
        income: 500000,
        expense: 200000,
        result: 300000,
        cumulative: 300000,
        future: false,
      },
      {
        month: '2026-02',
        income: 500000,
        expense: 600000,
        result: -100000,
        cumulative: 200000,
        future: false,
      },
      {
        month: '2026-03',
        income: 0,
        expense: 10000,
        result: -10000,
        cumulative: 190000,
        future: false,
      },
    ])
    expect(report.months[3]).toMatchObject({ month: '2026-04', income: 0, future: true })
  })

  it('totais do ano batem com a soma dos meses', () => {
    expect(report.income).toBe(1000000)
    expect(report.expense).toBe(810000)
    expect(report.result).toBe(190000)
    expect(report.hasData).toBe(true)
  })

  it('por categoria: soma o ano, maior primeiro; arquivada mantém o nome; sem categoria nomeada', () => {
    expect(report.expenseByCategory.map((c) => [c.name, c.total, c.count])).toEqual([
      ['Moradia', 750000, 2],
      ['Alimentação', 50000, 3],
      ['Sem categoria', 10000, 1],
    ])
    expect(report.incomeByCategory).toEqual([
      { categoryId: 'sal', name: 'Salário', total: 1000000, count: 2, share: 1 },
    ])
  })

  it('ano sem pagamentos', () => {
    const empty = buildYearReport([], 2025, categories, toYearMonth('2026-12'))
    expect(empty.hasData).toBe(false)
    expect(empty.result).toBe(0)
    expect(empty.months.every((m) => !m.future)).toBe(true)
  })
})

describe('niceAxisMax', () => {
  it('arredonda para 1, 2, 2,5 ou 5 × 10ⁿ', () => {
    expect(niceAxisMax(600000)).toBe(1000000) // R$ 6.000 → R$ 10.000
    expect(niceAxisMax(180000)).toBe(200000)
    expect(niceAxisMax(230000)).toBe(250000)
    expect(niceAxisMax(500000)).toBe(500000)
    expect(niceAxisMax(0)).toBe(100000)
  })
})
