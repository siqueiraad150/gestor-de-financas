import { toCents } from '@/lib/finance/money'
import { supabase } from '@/lib/supabase/client'
import type { ApiResult } from '@/features/workspaces/api'
import type { Account, AccountInput, AccountRow } from '@/features/accounts/types'

const LOAD_ERROR = 'Não foi possível carregar as contas. Verifique sua conexão e tente novamente.'
const SAVE_ERROR = 'Não foi possível salvar a conta. Tente novamente.'

/** Erros do banco traduzidos para mensagens úteis (sem detalhes internos). */
function saveErrorMessage(code: string | undefined): string {
  switch (code) {
    case '23505':
      return 'Já existe uma conta ativa com esse nome neste ambiente.'
    case '42501':
      return 'Você não tem permissão para alterar as contas deste ambiente.'
    case '23514':
      return 'Algum valor está fora do permitido. Revise os campos.'
    default:
      return SAVE_ERROR
  }
}

interface BalanceRow {
  account_id: string | null
  current_balance_cents: number | null
  projected_balance_cents: number | null
}

function toAccount(row: AccountRow, balance: BalanceRow | undefined): Account {
  const initial = toCents(row.initial_balance_cents)
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    name: row.name,
    kind: row.kind,
    initialBalance: initial,
    archivedAt: row.archived_at,
    currentBalance: toCents(balance?.current_balance_cents ?? initial),
    projectedBalance: toCents(balance?.projected_balance_cents ?? initial),
    card:
      row.kind === 'credit_card' && row.card_closing_day && row.card_due_day
        ? {
            closingDay: row.card_closing_day,
            dueDay: row.card_due_day,
            limit: row.card_limit_cents === null ? null : toCents(row.card_limit_cents),
          }
        : null,
  }
}

/**
 * Contas do ambiente (ativas e arquivadas) com saldos.
 * Os saldos vêm da view `account_balances`, calculada no banco; o RLS limita ao que o usuário pode ver.
 */
export async function listAccounts(workspaceId: string): Promise<ApiResult<Account[]>> {
  try {
    const [accounts, balances] = await Promise.all([
      supabase.from('accounts').select('*').eq('workspace_id', workspaceId).order('name'),
      supabase
        .from('account_balances')
        .select('account_id, current_balance_cents, projected_balance_cents')
        .eq('workspace_id', workspaceId),
    ])
    if (accounts.error || balances.error) return { ok: false, message: LOAD_ERROR }

    const byId = new Map(balances.data.map((b) => [b.account_id, b]))
    return { ok: true, data: accounts.data.map((row) => toAccount(row, byId.get(row.id))) }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

export async function createAccount(
  workspaceId: string,
  input: AccountInput,
): Promise<ApiResult<null>> {
  try {
    const { error } = await supabase.from('accounts').insert({
      workspace_id: workspaceId,
      name: input.name,
      kind: input.kind,
      initial_balance_cents: input.initialBalance,
    })
    if (error) return { ok: false, message: saveErrorMessage(error.code) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/** Contas comuns. Cartões são editados em Cartões (updateCard). */
export async function updateAccount(id: string, input: AccountInput): Promise<ApiResult<null>> {
  try {
    const { data, error } = await supabase
      .from('accounts')
      .update({ name: input.name, kind: input.kind, initial_balance_cents: input.initialBalance })
      .eq('id', id)
      .select('id')
    if (error) return { ok: false, message: saveErrorMessage(error.code) }
    // RLS filtra sem erro: nenhuma linha alterada = sem permissão (ou conta inexistente).
    if (data.length === 0) return { ok: false, message: saveErrorMessage('42501') }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/** Arquiva (ou reativa) a conta. Contas não são excluídas: o histórico continua disponível. */
export async function setAccountArchived(id: string, archived: boolean): Promise<ApiResult<null>> {
  try {
    const { data, error } = await supabase
      .from('accounts')
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq('id', id)
      .select('id')
    if (error) return { ok: false, message: saveErrorMessage(error.code) }
    // RLS filtra sem erro: nenhuma linha alterada = sem permissão (ou conta inexistente).
    if (data.length === 0) return { ok: false, message: saveErrorMessage('42501') }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}
