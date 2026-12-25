import {
  addCents,
  subtractCents,
  sumCents,
  toCents,
  ZERO_CENTS,
  type Cents,
} from '@/lib/finance/money'
import { addYearMonths, yearMonthOf, type IsoDate, type YearMonth } from '@/lib/finance/dates'
import type { Contribution, Goal } from '@/features/planning/types'

/**
 * Metas com plano mês a mês — regras aprovadas em 2026-12-25 (banco: migration 20261226140000):
 * - progresso = valor inicial informado + depósitos não desfeitos (não olha saldo de conta);
 * - plano: planTotal dividido pelos meses de planStart até o prazo, contando os dois; valor igual
 *   por mês arredondado para cima no centavo, e o último mês leva o ajuste;
 * - mês passado com menos que o previsto = Atrasado; a sugestão recalcula o valor mensal a partir
 *   do mês atual com o que falta.
 * Exemplo: R$ 6.000 do zero, dez/2026 a dez/2027 → 12 × R$ 461,54 + R$ 461,52.
 */

/** Diferença em meses (b − a). */
export function monthsBetween(a: YearMonth, b: YearMonth): number {
  const [ay, am] = a.split('-').map(Number)
  const [by, bm] = b.split('-').map(Number)
  return (by - ay) * 12 + (bm - am)
}

export interface PlanMonth {
  month: YearMonth
  planned: Cents
}

/** Divide `total` de `start` a `end` (inclusive): valor igual arredondado para cima; o último ajusta. */
export function planSchedule(total: Cents, start: YearMonth, end: YearMonth): PlanMonth[] {
  const n = monthsBetween(start, end) + 1
  if (n <= 0) return []
  const monthly = Math.ceil(total / n)
  let left = total as number
  return Array.from({ length: n }, (_, i) => {
    const planned = i === n - 1 ? left : Math.min(monthly, left)
    left -= planned
    return { month: addYearMonths(start, i), planned: toCents(planned) }
  })
}

export type MonthStatus = 'saved' | 'partial' | 'pending' | 'late'

export const monthStatusLabels: Record<MonthStatus, string> = {
  saved: 'Guardado',
  partial: 'Parcial',
  pending: 'Pendente',
  late: 'Atrasado',
}

export type GoalState = 'active' | 'reached' | 'late' | 'completed' | 'archived'

export const goalStateLabels: Record<GoalState, string> = {
  active: 'Em andamento',
  reached: 'Alcançada',
  late: 'Prazo vencido',
  completed: 'Concluída',
  archived: 'Arquivada',
}

export interface GoalPlanMonth extends PlanMonth {
  saved: Cents
  status: MonthStatus
}

export interface GoalPlan {
  /** Valor inicial + depósitos. */
  saved: Cents
  remaining: Cents
  /** 0–1. */
  share: number
  /** Valor mensal regular do plano (o do primeiro mês). */
  monthly: Cents
  months: GoalPlanMonth[]
  /** Depósitos feitos antes do início do plano atual (somados ao valor inicial no histórico). */
  savedBeforePlan: Cents
  /** Mês atual dentro do plano (null fora do período). */
  current: GoalPlanMonth | null
  /** Meses do atual até o prazo, contando os dois (0 ou menos = prazo passou). */
  monthsLeft: number
  /** Valor mensal recalculado a partir deste mês; null se igual ao plano ou sem sentido. */
  suggestion: Cents | null
  state: GoalState
}

const monthOf = (c: Contribution) => yearMonthOf(c.on)

export function goalPlan(
  goal: Goal,
  contributions: readonly Contribution[],
  today: IsoDate,
): GoalPlan {
  const active = contributions.filter((c) => c.goalId === goal.id && !c.canceled)
  const currentMonth = yearMonthOf(today)
  const saved = addCents(goal.initial, sumCents(active.map((c) => c.amount)))
  const remaining = saved >= goal.target ? ZERO_CENTS : subtractCents(goal.target, saved)

  const byMonth = new Map<string, Cents>()
  for (const c of active)
    byMonth.set(monthOf(c), addCents(byMonth.get(monthOf(c)) ?? ZERO_CENTS, c.amount))

  const months: GoalPlanMonth[] = planSchedule(
    goal.planTotal,
    goal.planStart,
    goal.targetMonth,
  ).map((m) => {
    const s = byMonth.get(m.month) ?? ZERO_CENTS
    let status: MonthStatus
    if (s >= m.planned) status = 'saved'
    else if (m.month < currentMonth) status = 'late'
    else status = s > 0 ? 'partial' : 'pending'
    return { ...m, saved: s, status }
  })

  const savedBeforePlan = sumCents(
    active.filter((c) => monthOf(c) < goal.planStart).map((c) => c.amount),
  )
  const monthsLeft = monthsBetween(currentMonth, goal.targetMonth) + 1

  let state: GoalState
  if (goal.archivedAt) state = 'archived'
  else if (goal.completedAt) state = 'completed'
  else if (remaining === 0) state = 'reached'
  else if (monthsLeft <= 0) state = 'late'
  else state = 'active'

  const monthly = months[0]?.planned ?? ZERO_CENTS
  let suggestion: Cents | null = null
  if (state === 'active') {
    const beforeCurrent = active.filter((c) => monthOf(c) < currentMonth)
    const toSave = goal.target - goal.initial - sumCents(beforeCurrent.map((c) => c.amount))
    const value = toCents(Math.max(0, Math.ceil(toSave / monthsLeft)))
    if (value !== monthly) suggestion = value
  }

  return {
    saved,
    remaining,
    share: Math.min(1, saved / goal.target),
    monthly,
    months,
    savedBeforePlan,
    current: months.find((m) => m.month === currentMonth) ?? null,
    monthsLeft,
    suggestion,
    state,
  }
}

/** Texto curto do plano: "12 × R$ 461,54 + R$ 461,52" vira dados para a interface. */
export function planSummary(schedule: readonly PlanMonth[]): {
  count: number
  regular: Cents
  last: Cents
} | null {
  if (schedule.length === 0) return null
  return {
    count: schedule.length,
    regular: schedule[0].planned,
    last: schedule[schedule.length - 1].planned,
  }
}

/** Valor sugerido para guardar agora: o que falta no mês atual (pela sugestão recalculada, se houver). */
export function suggestedDeposit(plan: GoalPlan): Cents | null {
  if (plan.state !== 'active') return null
  const base = plan.suggestion ?? plan.current?.planned ?? null
  if (base === null) return null
  const missing = Math.min(base - (plan.current?.saved ?? 0), plan.remaining)
  return missing > 0 ? toCents(missing) : null
}

/** Depósitos (não desfeitos) feitos antes de `month`: o banco os desconta ao refazer o plano. */
export function savedBeforeMonth(
  goal: Goal,
  contributions: readonly Contribution[],
  month: YearMonth,
): Cents {
  return sumCents(
    contributions
      .filter((c) => c.goalId === goal.id && !c.canceled && monthOf(c) < month)
      .map((c) => c.amount),
  )
}
