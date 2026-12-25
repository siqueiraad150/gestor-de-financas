import { toCents, type Cents } from '@/lib/finance/money'
import { yearMonthOf, toIsoDate, type YearMonth } from '@/lib/finance/dates'
import { supabase } from '@/lib/supabase/client'
import type { ApiResult } from '@/features/workspaces/api'
import type { BudgetEntry, Goal, GoalInput, GoalRow } from '@/features/planning/types'

const LOAD_ERROR =
  'Não foi possível carregar o planejamento. Verifique sua conexão e tente novamente.'
const SAVE_ERROR = 'Não foi possível salvar. Tente novamente.'

function errorMessage(error: { code?: string; message?: string }): string {
  switch (error.code) {
    // Mensagens nossas, já em pt-BR (triggers de category_budgets e goals).
    case '22023':
    case '55000':
      return error.message ?? SAVE_ERROR
    case '23505':
      return 'Essa conta já está ligada a outra meta ativa. Escolha outra conta ou conclua a outra meta.'
    case '42501':
      return 'Você não tem permissão para alterar o planejamento deste ambiente.'
    case '23514':
      return 'Algum valor está fora do permitido. Revise os campos.'
    default:
      return SAVE_ERROR
  }
}

const monthStart = (month: YearMonth) => `${month}-01`

/** Todas as alterações de limite do ambiente (o limite de cada mês é calculado em budget.ts). */
export async function listBudgetEntries(workspaceId: string): Promise<ApiResult<BudgetEntry[]>> {
  try {
    const { data, error } = await supabase
      .from('category_budgets')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('effective_from')
    if (error) return { ok: false, message: LOAD_ERROR }
    return {
      ok: true,
      data: data.map((r) => ({
        categoryId: r.category_id,
        from: yearMonthOf(toIsoDate(r.effective_from)),
        limit: r.limit_cents === null ? null : toCents(r.limit_cents),
      })),
    }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

/** Define (ou remove, com null) o limite da categoria a partir do mês. Meses anteriores não mudam. */
export async function setCategoryBudget(
  workspaceId: string,
  input: { categoryId: string; from: YearMonth; limit: Cents | null },
): Promise<ApiResult<null>> {
  try {
    const { error } = await supabase.rpc('set_category_budget', {
      p_workspace_id: workspaceId,
      p_category_id: input.categoryId,
      p_month: monthStart(input.from),
      // O tipo gerado não marca o parâmetro como anulável; o banco aceita null (= remover).
      p_limit_cents: input.limit as number,
    })
    if (error) return { ok: false, message: errorMessage(error) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

function toGoal(row: GoalRow): Goal {
  return {
    id: row.id,
    name: row.name,
    target: toCents(row.target_cents),
    targetMonth: row.target_month ? yearMonthOf(toIsoDate(row.target_month)) : null,
    accountId: row.account_id,
    completedAt: row.completed_at,
    archivedAt: row.archived_at,
  }
}

export async function listGoals(workspaceId: string): Promise<ApiResult<Goal[]>> {
  try {
    const { data, error } = await supabase
      .from('goals')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('created_at')
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data.map(toGoal) }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

const goalRow = (input: GoalInput) => ({
  name: input.name,
  target_cents: input.target,
  target_month: input.targetMonth ? monthStart(input.targetMonth) : null,
  account_id: input.accountId,
})

export async function createGoal(workspaceId: string, input: GoalInput): Promise<ApiResult<null>> {
  try {
    const { error } = await supabase
      .from('goals')
      .insert({ workspace_id: workspaceId, ...goalRow(input) })
    if (error) return { ok: false, message: errorMessage(error) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

async function patchGoal(
  id: string,
  changes: Partial<
    Pick<
      GoalRow,
      'name' | 'target_cents' | 'target_month' | 'account_id' | 'completed_at' | 'archived_at'
    >
  >,
): Promise<ApiResult<null>> {
  try {
    const { data, error } = await supabase.from('goals').update(changes).eq('id', id).select('id')
    if (error) return { ok: false, message: errorMessage(error) }
    if (data.length === 0) return { ok: false, message: errorMessage({ code: '42501' }) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

export const updateGoal = (id: string, input: GoalInput) => patchGoal(id, goalRow(input))

/** A data é gravada pelo banco; aqui só se marca/desmarca. */
const mark = (on: boolean) => (on ? new Date().toISOString() : null)
export const setGoalCompleted = (id: string, completed: boolean) =>
  patchGoal(id, { completed_at: mark(completed) })
export const setGoalArchived = (id: string, archived: boolean) =>
  patchGoal(id, { archived_at: mark(archived) })
