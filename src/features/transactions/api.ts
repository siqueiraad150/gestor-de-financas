import { toCents, type Cents } from '@/lib/finance/money'
import { toIsoDate, type IsoDate } from '@/lib/finance/dates'
import { supabase } from '@/lib/supabase/client'
import type { ApiResult } from '@/features/workspaces/api'
import type {
  Category,
  PaymentMethod,
  RevenueKind,
  Transaction,
  TransactionInput,
  TransactionRow,
} from '@/features/transactions/types'

const LOAD_ERROR =
  'Não foi possível carregar as movimentações. Verifique sua conexão e tente novamente.'
const SAVE_ERROR = 'Não foi possível salvar a movimentação. Tente novamente.'

/**
 * Erros do banco traduzidos. 22023 e 55000 são mensagens nossas, já em pt-BR
 * (ex.: "A conta escolhida está arquivada."), e podem ser exibidas como estão.
 */
function saveErrorMessage(error: { code?: string; message?: string }): string {
  switch (error.code) {
    case '22023':
    case '55000':
      return error.message ?? SAVE_ERROR
    case '42501':
      return 'Você não tem permissão para alterar as movimentações deste ambiente.'
    case '23503':
      return 'A conta ou a categoria escolhida não pertence a este ambiente.'
    case '23514':
      return 'Algum campo está fora do permitido. Revise os dados.'
    default:
      return SAVE_ERROR
  }
}

const optionalDate = (value: string | null): IsoDate | null => (value ? toIsoDate(value) : null)

export function toTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    type: row.type,
    status: row.status,
    description: row.description,
    amount: toCents(row.amount_cents),
    accountId: row.account_id,
    destinationAccountId: row.destination_account_id,
    categoryId: row.category_id,
    occurredOn: toIsoDate(row.occurred_on),
    dueOn: optionalDate(row.due_on),
    paidOn: optionalDate(row.paid_on),
    // reference_on é gerada pelo banco e nunca é nula para linhas válidas.
    referenceOn: toIsoDate(row.reference_on ?? row.occurred_on),
    notes: row.notes,
    recurrenceId: row.recurrence_id,
    invoiceOn: optionalDate(row.invoice_on),
    installment:
      row.installment_group && row.installment_number && row.installment_count
        ? {
            group: row.installment_group,
            number: row.installment_number,
            count: row.installment_count,
          }
        : null,
    clientId: row.client_id,
    paymentMethod: row.payment_method,
    revenueKind: row.revenue_kind,
    reversalOf: row.reversal_of_id,
    crossTransfer:
      row.transfer_group && row.transfer_direction
        ? { group: row.transfer_group, direction: row.transfer_direction }
        : null,
    importRef: row.import_ref,
    createdAt: row.created_at,
  }
}

/** Movimentações com data de referência no intervalo (mês). O RLS limita ao ambiente do usuário. */
export async function listTransactions(
  workspaceId: string,
  range: { start: IsoDate; end: IsoDate },
): Promise<ApiResult<Transaction[]>> {
  try {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('workspace_id', workspaceId)
      .gte('reference_on', range.start)
      .lte('reference_on', range.end)
      .order('reference_on', { ascending: false })
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data.map(toTransaction) }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

/**
 * Pendências com vencimento até `until` (inclusive), de qualquer mês: inclui todas as vencidas.
 * Usa o índice parcial de pendentes por vencimento. Limite de segurança: 200 linhas.
 */
export async function listPendingDueUntil(
  workspaceId: string,
  until: IsoDate,
): Promise<ApiResult<Transaction[]>> {
  try {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('workspace_id', workspaceId)
      .eq('status', 'pending')
      .lte('due_on', until)
      .order('due_on', { ascending: true })
      .limit(200)
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data.map(toTransaction) }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

/** Categorias do ambiente (ativas e arquivadas: as arquivadas ainda nomeiam lançamentos antigos). */
export async function listCategories(workspaceId: string): Promise<ApiResult<Category[]>> {
  try {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('name')
    if (error) return { ok: false, message: LOAD_ERROR }
    return {
      ok: true,
      data: data.map((c) => ({
        id: c.id,
        kind: c.kind,
        name: c.name,
        archived: c.archived_at !== null,
      })),
    }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

function toRow(input: TransactionInput) {
  return {
    status: input.status,
    description: input.description,
    amount_cents: input.amount,
    account_id: input.accountId,
    destination_account_id: input.destinationAccountId,
    category_id: input.categoryId,
    occurred_on: input.occurredOn,
    due_on: input.dueOn,
    paid_on: input.paidOn,
    notes: input.notes,
    // Campos do MEI: ausentes (undefined) não mexem no que já está gravado.
    ...(input.clientId !== undefined && { client_id: input.clientId }),
    ...(input.paymentMethod !== undefined && { payment_method: input.paymentMethod }),
    ...(input.revenueKind !== undefined && { revenue_kind: input.revenueKind }),
  }
}

export async function createTransaction(
  workspaceId: string,
  input: TransactionInput,
): Promise<ApiResult<null>> {
  try {
    const { error } = await supabase
      .from('transactions')
      .insert({ workspace_id: workspaceId, type: input.type, ...toRow(input) })
    if (error) return { ok: false, message: saveErrorMessage(error) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/** Atualiza campos permitidos. O update filtrado pelo RLS (0 linhas) vira erro de permissão. */
async function updateRow(
  id: string,
  changes: Partial<Omit<ReturnType<typeof toRow>, 'status'>> & {
    status?: TransactionRow['status']
    client_id?: string | null
    payment_method?: PaymentMethod | null
    revenue_kind?: RevenueKind | null
    import_ref?: string | null
  },
): Promise<ApiResult<null>> {
  try {
    const { data, error } = await supabase
      .from('transactions')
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

/** Edição completa (o tipo não muda: regra do banco). Fica registrada no histórico. */
export function updateTransaction(id: string, input: TransactionInput) {
  return updateRow(id, toRow(input))
}

/** Marca como pago/recebido na data informada. */
export function markTransactionPaid(id: string, paidOn: IsoDate) {
  return updateRow(id, { status: 'paid', paid_on: paidOn })
}

/** Cancela (nunca exclui): sai dos totais e continua no histórico. */
export function cancelTransaction(id: string) {
  return updateRow(id, { status: 'canceled' })
}

/** MEI: classifica um recebimento (natureza, cliente e meio). */
export function classifyIncome(
  id: string,
  input: {
    revenueKind: RevenueKind | null
    clientId: string | null
    paymentMethod: PaymentMethod | null
  },
) {
  return updateRow(id, {
    revenue_kind: input.revenueKind,
    client_id: input.clientId,
    payment_method: input.paymentMethod,
  })
}

/**
 * Estorno: nova movimentação ligada à original, com sinal contrário nos totais (regra do banco).
 * A soma dos estornos não passa do valor original.
 */
export async function createReversal(
  transactionId: string,
  input: { amount: Cents; on: IsoDate; description: string | null },
): Promise<ApiResult<null>> {
  try {
    const { error } = await supabase.rpc('create_reversal', {
      p_transaction_id: transactionId,
      p_amount_cents: input.amount,
      p_on: input.on,
      ...(input.description ? { p_description: input.description } : {}),
    })
    if (error) return { ok: false, message: saveErrorMessage(error) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/** Transferência entre ambientes: dois lados ligados, nenhum é receita nem despesa. */
export async function createWorkspaceTransfer(input: {
  fromAccountId: string
  toAccountId: string
  amount: Cents
  on: IsoDate
  description: string
}): Promise<ApiResult<null>> {
  try {
    const { error } = await supabase.rpc('create_workspace_transfer', {
      p_from_account_id: input.fromAccountId,
      p_to_account_id: input.toAccountId,
      p_amount_cents: input.amount,
      p_on: input.on,
      p_description: input.description,
    })
    if (error) {
      return {
        ok: false,
        message:
          error.code === '42501'
            ? 'Você precisa poder editar os dois ambientes.'
            : saveErrorMessage(error),
      }
    }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/** Todas as pendências (a pagar e a receber) do ambiente, por vencimento. */
export async function listPending(workspaceId: string): Promise<ApiResult<Transaction[]>> {
  try {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('workspace_id', workspaceId)
      .eq('status', 'pending')
      .order('due_on', { ascending: true })
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data.map(toTransaction) }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

/** Movimentações de uma conta num intervalo de datas (conciliação do extrato). */
export async function listAccountTransactions(
  workspaceId: string,
  accountId: string,
  range: { start: IsoDate; end: IsoDate },
): Promise<ApiResult<Transaction[]>> {
  try {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('workspace_id', workspaceId)
      .eq('account_id', accountId)
      .gte('occurred_on', range.start)
      .lte('occurred_on', range.end)
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data.map(toTransaction) }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

/** Linha importada do extrato (paga, com identificador da linha para não duplicar). */
export async function createImportedTransaction(
  workspaceId: string,
  input: TransactionInput & { importRef: string },
): Promise<ApiResult<null>> {
  try {
    const { error } = await supabase.from('transactions').insert({
      workspace_id: workspaceId,
      type: input.type,
      ...toRow(input),
      import_ref: input.importRef,
    })
    if (error) {
      return {
        ok: false,
        message:
          error.code === '23505'
            ? 'Essa linha do extrato já foi importada.'
            : saveErrorMessage(error),
      }
    }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/** Conciliação: a pendência existente vira paga na data do extrato e guarda a linha. */
export function reconcilePending(id: string, paidOn: IsoDate, importRef: string) {
  return updateRow(id, { status: 'paid', paid_on: paidOn, import_ref: importRef })
}
