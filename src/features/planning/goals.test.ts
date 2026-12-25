import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { toIsoDate, toYearMonth } from '@/lib/finance/dates'
import { goalProgress, monthsUntil } from '@/features/planning/goals'
import type { Goal } from '@/features/planning/types'

const today = toIsoDate('2026-12-25')
const goal = (overrides: Partial<Goal> = {}): Goal => ({
  id: 'g1',
  name: 'Viagem',
  target: toCents(600000),
  targetMonth: toYearMonth('2027-12'),
  accountId: 'acc',
  completedAt: null,
  archivedAt: null,
  ...overrides,
})

describe('monthsUntil (conta o mês atual)', () => {
  it('dez/2026 → dez/2027 = 13; mesmo mês = 1; mês passado = 0', () => {
    expect(monthsUntil(today, toYearMonth('2027-12'))).toBe(13)
    expect(monthsUntil(today, toYearMonth('2026-12'))).toBe(1)
    expect(monthsUntil(today, toYearMonth('2026-11'))).toBe(0)
  })
})

describe('goalProgress', () => {
  it('exemplo aprovado: R$ 6.000 até dez/2027 com R$ 1.500 → R$ 346,16 por mês', () => {
    const p = goalProgress(goal(), toCents(150000), today)
    expect(p).toMatchObject({
      saved: 150000,
      remaining: 450000,
      share: 0.25,
      monthsLeft: 13,
      monthly: 34616,
      state: 'active',
    })
  })

  it('sem prazo: sem valor mensal; saldo negativo conta como zero guardado', () => {
    const p = goalProgress(goal({ targetMonth: null }), toCents(-5000), today)
    expect(p).toMatchObject({ saved: 0, remaining: 600000, monthly: null, state: 'active' })
  })

  it('alcançada quando o saldo chega no alvo (barra limitada a 100%)', () => {
    const p = goalProgress(goal(), toCents(650000), today)
    expect(p).toMatchObject({ remaining: 0, share: 1, monthly: null, state: 'reached' })
  })

  it('prazo vencido sem alcançar; concluída e arquivada têm precedência', () => {
    expect(
      goalProgress(goal({ targetMonth: toYearMonth('2026-11') }), toCents(0), today).state,
    ).toBe('late')
    expect(goalProgress(goal({ completedAt: '2026-12-01' }), toCents(0), today).state).toBe(
      'completed',
    )
    expect(goalProgress(goal({ archivedAt: '2026-12-01' }), toCents(0), today).state).toBe(
      'archived',
    )
  })
})
