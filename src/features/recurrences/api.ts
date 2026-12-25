import { toCents } from '@/lib/finance/money'
import { toIsoDate } from '@/lib/finance/dates'
import { supabase } from '@/lib/supabase/client'
import type { ApiResult } from '@/features/workspaces/api'
import type { Recurrence, RecurrenceInput, RecurrenceRow } from '@/features/recurrences/types'

const LOAD_ERROR =
  'Não foi possível carregar as recorrências. Verifique sua conexão e tente novamente.'
const SAVE_ERROR = 'Não foi possível salvar a recorrência. Tente novamente.'

function saveErrorMessage(error: { code?: string; message?: string }): string {
  switch (error.code) {
    // Mensagens nossas, já em pt-BR (trigger private.validate_recurrence).
    case '22023':
    case '55000':
      return error.message ?? SAVE_ERROR
    case '42501':
      return 'Você não tem permissão para alterar as recorrências deste ambiente.'
    case '23503':
      return 'A conta ou a categoria escolhida não pertence a este ambiente.'
    case '23514':
      return 'Algum campo está fora do permitido. Revise os dados.'
    default:
      return SAVE_ERROR
  }
}

function toRecurrence(row: RecurrenceRow): Recurrence {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    type: row.type,
    description: row.description,
    amount: toCents(row.amount_cents),
    accountId: row.account_id,
    destinationAccountId: row.destination_account_id,
    categoryId: row.category_id,
    frequency: row.frequency,
    dayOfMonth: row.day_of_month,
    monthOfYear: row.month_of_year,
    startOn: toIsoDate(row.start_on),
    endOn: row.end_on ? toIsoDate(row.end_on) : null,
    notes: row.notes,
    generateFrom: toIsoDate(row.generate_from),
    pausedAt: row.paused_at,
    endedAt: row.ended_at,
    createdAt: row.created_at,
  }
}

export async function listRecurrences(workspaceId: string): Promise<ApiResult<Recurrence[]>> {
  try {
    const { data, error } = await supabase
      .from('recurrences')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('created_at')
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data.map(toRecurrence) }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

function toRow(input: RecurrenceInput) {
  return {
    description: input.description,
    amount_cents: input.amount,
    account_id: input.accountId,
    destination_account_id: input.destinationAccountId,
    category_id: input.categoryId,
    frequency: input.frequency,
    day_of_month: input.dayOfMonth,
    month_of_year: input.monthOfYear,
    start_on: input.startOn,
    end_on: input.endOn,
    notes: input.notes,
  }
}

export async function createRecurrence(
  workspaceId: string,
  input: RecurrenceInput,
): Promise<ApiResult<null>> {
  try {
    const { error } = await supabase
      .from('recurrences')
      .insert({ workspace_id: workspaceId, type: input.type, ...toRow(input) })
    if (error) return { ok: false, message: saveErrorMessage(error) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

async function updateRow(
  id: string,
  changes: Partial<ReturnType<typeof toRow>> & {
    paused_at?: string | null
    ended_at?: string | null
  },
): Promise<ApiResult<null>> {
  try {
    const { data, error } = await supabase
      .from('recurrences')
      .update(changes)
      .eq('id', id)
      .select('id')
    if (error) return { ok: false, message: saveErrorMessage(error) }
    if (data.length === 0) return { ok: false, message: saveErrorMessage({ code: '42501' }) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/** Vale para as próximas ocorrências; as já criadas não mudam. */
export function updateRecurrence(id: string, input: RecurrenceInput) {
  return updateRow(id, toRow(input))
}

/** O horário real é gravado pelo banco (o valor enviado só sinaliza a pausa). */
export function pauseRecurrence(id: string) {
  return updateRow(id, { paused_at: new Date().toISOString() })
}

/** Retoma a partir de hoje: o que venceu durante a pausa não é criado. */
export function resumeRecurrence(id: string) {
  return updateRow(id, { paused_at: null })
}

/** Para de gerar. Nada é apagado; as ocorrências já criadas continuam. Não pode ser desfeito. */
export function endRecurrence(id: string) {
  return updateRow(id, { ended_at: new Date().toISOString() })
}

/** Cria as ocorrências pendentes que vencem nos próximos 31 dias. Idempotente. */
export async function generateRecurringTransactions(
  workspaceId: string,
): Promise<ApiResult<number>> {
  try {
    const { data, error } = await supabase.rpc('generate_recurring_transactions', {
      p_workspace_id: workspaceId,
    })
    if (error) return { ok: false, message: SAVE_ERROR }
    return { ok: true, data: data ?? 0 }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}
