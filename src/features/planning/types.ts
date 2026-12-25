import type { Cents } from '@/lib/finance/money'
import type { IsoDate, YearMonth } from '@/lib/finance/dates'
import type { Tables } from '@/lib/supabase/database.types'

export type BudgetRow = Tables<'category_budgets'>
export type GoalRow = Tables<'goals'>

/** Uma alteração de limite: vale de `from` em diante, até a próxima da mesma categoria. */
export interface BudgetEntry {
  categoryId: string
  from: YearMonth
  /** null = sem limite a partir deste mês. */
  limit: Cents | null
}

export type ContributionRow = Tables<'goal_contributions'>

export interface Goal {
  id: string
  name: string
  target: Cents
  /** Prazo (mês), obrigatório. */
  targetMonth: YearMonth
  /** Quanto já havia guardado ao criar (0 = começou do zero). */
  initial: Cents
  /** Primeiro mês do plano (criação ou última mudança de valor/prazo). */
  planStart: YearMonth
  /** Valor distribuído pelo plano de planStart até targetMonth. */
  planTotal: Cents
  completedAt: string | null
  archivedAt: string | null
}

export interface GoalInput {
  name: string
  target: Cents
  targetMonth: YearMonth
  initial: Cents
}

/** Depósito na meta (desfazer = cancelado, continua no histórico). */
export interface Contribution {
  id: string
  goalId: string
  amount: Cents
  on: IsoDate
  /** Transferência lançada junto, se houver. */
  transferId: string | null
  canceled: boolean
}
