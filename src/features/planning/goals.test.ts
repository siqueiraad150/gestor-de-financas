import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { toIsoDate, toYearMonth } from '@/lib/finance/dates'
import { goalPlan, monthsBetween, planSchedule, planSummary } from '@/features/planning/goals'
import type { Contribution, Goal } from '@/features/planning/types'

const ym = toYearMonth
const c = toCents

const goal = (overrides: Partial<Goal> = {}): Goal => ({
  id: 'g1',
  name: 'Viagem',
  target: c(600000),
  targetMonth: ym('2027-12'),
  initial: c(0),
  planStart: ym('2026-12'),
  planTotal: c(600000),
  completedAt: null,
  archivedAt: null,
  ...overrides,
})

let seq = 0
const deposit = (
  amount: number,
  on: string,
  overrides: Partial<Contribution> = {},
): Contribution => {
  seq += 1
  return {
    id: `c${seq}`,
    goalId: 'g1',
    amount: c(amount),
    on: toIsoDate(on),
    transferId: null,
    canceled: false,
    ...overrides,
  }
}

describe('planSchedule (valor igual arredondado para cima; o último ajusta)', () => {
  it('do zero: R$ 6.000 em 13 meses = 12 × R$ 461,54 + R$ 461,52', () => {
    const plan = planSchedule(c(600000), ym('2026-12'), ym('2027-12'))
    expect(plan).toHaveLength(13)
    expect(planSummary(plan)).toEqual({ count: 13, regular: 46154, last: 46152 })
    expect(plan.reduce((s, m) => s + m.planned, 0)).toBe(600000)
    expect(plan[0].month).toBe('2026-12')
    expect(plan[12].month).toBe('2027-12')
  })
  it('já com R$ 1.000: R$ 5.000 = 12 × R$ 384,62 + R$ 384,56', () => {
    expect(planSummary(planSchedule(c(500000), ym('2026-12'), ym('2027-12')))).toEqual({
      count: 13,
      regular: 38462,
      last: 38456,
    })
  })
  it('valores pequenos não ficam negativos: R$ 0,01 em 3 meses', () => {
    expect(planSchedule(c(1), ym('2027-01'), ym('2027-03')).map((m) => m.planned)).toEqual([
      1, 0, 0,
    ])
  })
  it('prazo antes do início: sem plano', () => {
    expect(planSchedule(c(1000), ym('2027-02'), ym('2027-01'))).toEqual([])
    expect(monthsBetween(ym('2026-12'), ym('2027-12'))).toBe(12)
  })
})

describe('goalPlan', () => {
  it('soma valor inicial e depósitos; desfeitos não contam', () => {
    const p = goalPlan(
      goal({ initial: c(100000), planTotal: c(500000) }),
      [deposit(38462, '2026-12-10'), deposit(99999, '2026-12-11', { canceled: true })],
      toIsoDate('2026-12-24'),
    )
    expect(p).toMatchObject({ saved: 138462, remaining: 461538, monthly: 38462, state: 'active' })
    expect(p.current).toMatchObject({
      month: '2026-12',
      planned: 38462,
      saved: 38462,
      status: 'saved',
    })
    expect(p.suggestion).toBeNull()
  })

  it('mês passado com menos vira Atrasado e a sugestão recalcula do mês atual em diante', () => {
    // Plano jan–dez/2027 de R$ 4.800 (12 × R$ 400). Em jan guardou R$ 200; hoje é fevereiro.
    const g = goal({ target: c(480000), planStart: ym('2027-01'), planTotal: c(480000) })
    const p = goalPlan(g, [deposit(20000, '2027-01-15')], toIsoDate('2027-02-05'))
    expect(p.months[0]).toMatchObject({
      month: '2027-01',
      planned: 40000,
      saved: 20000,
      status: 'late',
    })
    expect(p.months[1]).toMatchObject({ month: '2027-02', status: 'pending' })
    expect(p.monthsLeft).toBe(11)
    // Faltam R$ 4.600 em 11 meses (fev a dez) → R$ 418,19 (arredondado para cima).
    expect(p.suggestion).toBe(41819)
  })

  it('depósito do mês atual não reduz a sugestão do próprio mês', () => {
    const g = goal({ target: c(480000), planStart: ym('2027-01'), planTotal: c(480000) })
    const p = goalPlan(
      g,
      [deposit(20000, '2027-01-15'), deposit(10000, '2027-02-03')],
      toIsoDate('2027-02-05'),
    )
    expect(p.suggestion).toBe(41819)
    expect(p.current).toMatchObject({ saved: 10000, status: 'partial' })
  })

  it('alcançada, prazo vencido, concluída e arquivada', () => {
    const today = toIsoDate('2026-12-24')
    expect(goalPlan(goal({ initial: c(600000), planTotal: c(0) }), [], today).state).toBe('reached')
    expect(goalPlan(goal({ targetMonth: ym('2026-11') }), [], today).state).toBe('late')
    expect(goalPlan(goal({ completedAt: '2026-12-01' }), [], today).state).toBe('completed')
    expect(goalPlan(goal({ archivedAt: '2026-12-01' }), [], today).state).toBe('archived')
  })
})
