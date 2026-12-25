import type { Cents } from '@/lib/finance/money'
import type { YearMonth } from '@/lib/finance/dates'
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

export interface Goal {
  id: string
  name: string
  target: Cents
  /** Prazo (mês), opcional. */
  targetMonth: YearMonth | null
  accountId: string
  completedAt: string | null
  archivedAt: string | null
}

export interface GoalInput {
  name: string
  target: Cents
  targetMonth: YearMonth | null
  accountId: string
}
