import { subtractCents, toCents, ZERO_CENTS, type Cents } from '@/lib/finance/money'
import { yearMonthOf, type IsoDate, type YearMonth } from '@/lib/finance/dates'
import type { Goal } from '@/features/planning/types'

/**
 * Metas — regras aprovadas em 2026-12-25 (banco: migration 20261226120000):
 * - progresso = saldo atual (só pagos) da conta vinculada; guardar = transferir para ela;
 * - por mês = o que falta ÷ meses até o prazo, contando o mês atual, arredondado para cima no centavo.
 * Exemplo: R$ 6.000 até dez/2027, conta com R$ 1.500 em dez/2026 → 13 meses → R$ 346,16/mês.
 */

/** Meses de `today` até o prazo, contando o mês atual (0 ou menos = prazo já passou). */
export function monthsUntil(today: IsoDate, targetMonth: YearMonth): number {
  const [cy, cm] = yearMonthOf(today).split('-').map(Number)
  const [ty, tm] = targetMonth.split('-').map(Number)
  return (ty - cy) * 12 + (tm - cm) + 1
}

export type GoalState = 'active' | 'reached' | 'late' | 'completed' | 'archived'

export const goalStateLabels: Record<GoalState, string> = {
  active: 'Em andamento',
  reached: 'Alcançada',
  late: 'Prazo vencido',
  completed: 'Concluída',
  archived: 'Arquivada',
}

export interface GoalProgress {
  /** Quanto já está guardado (saldo da conta; negativo conta como zero). */
  saved: Cents
  /** Quanto falta (zero se já alcançou). */
  remaining: Cents
  /** 0–1 (limitado a 1). */
  share: number
  /** Meses até o prazo contando o atual; null sem prazo. */
  monthsLeft: number | null
  /** Quanto guardar por mês para chegar no prazo; null sem prazo, prazo vencido ou já alcançada. */
  monthly: Cents | null
  state: GoalState
}

export function goalProgress(goal: Goal, balance: Cents, today: IsoDate): GoalProgress {
  const saved = balance > 0 ? balance : ZERO_CENTS
  const remaining = saved >= goal.target ? ZERO_CENTS : subtractCents(goal.target, saved)
  const monthsLeft = goal.targetMonth ? monthsUntil(today, goal.targetMonth) : null

  let state: GoalState
  if (goal.archivedAt) state = 'archived'
  else if (goal.completedAt) state = 'completed'
  else if (remaining === 0) state = 'reached'
  else if (monthsLeft !== null && monthsLeft <= 0) state = 'late'
  else state = 'active'

  const monthly =
    state === 'active' && monthsLeft !== null ? toCents(Math.ceil(remaining / monthsLeft)) : null

  return {
    saved,
    remaining,
    share: Math.min(1, saved / goal.target),
    monthsLeft,
    monthly,
    state,
  }
}
