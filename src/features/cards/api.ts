import type { Cents } from '@/lib/finance/money'
import { addYearMonths, monthRange, yearMonthOf, type IsoDate } from '@/lib/finance/dates'
import { supabase } from '@/lib/supabase/client'
import type { ApiResult } from '@/features/workspaces/api'
import { toTransaction } from '@/features/transactions/api'
import type { Transaction } from '@/features/transactions/types'

const LOAD_ERROR = 'Não foi possível carregar as faturas. Verifique sua conexão e tente novamente.'
const SAVE_ERROR = 'Não foi possível salvar. Tente novamente.'

function errorMessage(error: { code?: string; message?: string }): string {
  switch (error.code) {
    // Mensagens nossas, já em pt-BR (triggers e create_installment_purchase).
    case '22023':
    case '55000':
      return error.message ?? SAVE_ERROR
    case '23505':
      return 'Já existe uma conta ou cartão ativo com esse nome neste ambiente.'
    case '42501':
      return 'Você não tem permissão para alterar este ambiente.'
    case '23514':
      return 'Algum valor está fora do permitido. Revise os campos.'
    default:
      return SAVE_ERROR
  }
}

export interface CardInput {
  name: string
  closingDay: number
  dueDay: number
  limit: Cents | null
}

export async function createCard(workspaceId: string, input: CardInput): Promise<ApiResult<null>> {
  try {
    const { error } = await supabase.from('accounts').insert({
      workspace_id: workspaceId,
      name: input.name,
      kind: 'credit_card',
      initial_balance_cents: 0,
      card_closing_day: input.closingDay,
      card_due_day: input.dueDay,
      card_limit_cents: input.limit,
    })
    if (error) return { ok: false, message: errorMessage(error) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/** Novas datas valem para as próximas compras; as já lançadas ficam na fatura em que estão. */
export async function updateCard(id: string, input: CardInput): Promise<ApiResult<null>> {
  try {
    const { data, error } = await supabase
      .from('accounts')
      .update({
        name: input.name,
        card_closing_day: input.closingDay,
        card_due_day: input.dueDay,
        card_limit_cents: input.limit,
      })
      .eq('id', id)
      .select('id')
    if (error) return { ok: false, message: errorMessage(error) }
    if (data.length === 0) return { ok: false, message: errorMessage({ code: '42501' }) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/**
 * Compras e pagamentos de cartão (linhas com fatura) dos últimos 24 meses em diante,
 * de todos os cartões do ambiente. Parcelas futuras entram.
 */
export async function listCardTransactions(
  workspaceId: string,
  today: IsoDate,
): Promise<ApiResult<Transaction[]>> {
  try {
    const from = monthRange(addYearMonths(yearMonthOf(today), -24)).start
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('workspace_id', workspaceId)
      .gte('invoice_on', from)
      .order('occurred_on', { ascending: true })
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data.map(toTransaction) }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

export interface InvoicePaymentInput {
  cardId: string
  cardName: string
  fromAccountId: string
  amount: Cents
  paidOn: IsoDate
  /** Vencimento da fatura que está sendo paga. */
  invoiceOn: IsoDate
}

/** Pagamento = transferência conta → cartão, ligada à fatura. Não é despesa (não duplica). */
export async function payInvoice(
  workspaceId: string,
  input: InvoicePaymentInput,
): Promise<ApiResult<null>> {
  try {
    const [y, m, d] = input.invoiceOn.split('-')
    const { error } = await supabase.from('transactions').insert({
      workspace_id: workspaceId,
      type: 'transfer',
      status: 'paid',
      description: `Fatura ${input.cardName} (vence ${d}/${m}/${y})`,
      amount_cents: input.amount,
      account_id: input.fromAccountId,
      destination_account_id: input.cardId,
      category_id: null,
      occurred_on: input.paidOn,
      paid_on: input.paidOn,
      invoice_on: input.invoiceOn,
    })
    if (error) return { ok: false, message: errorMessage(error) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

export interface InstallmentPurchaseInput {
  cardId: string
  categoryId: string
  description: string
  total: Cents
  installments: number
  purchaseOn: IsoDate
  notes: string | null
}

/** Cria todas as parcelas de uma vez (função do banco: centavos exatos, uma por mês). */
export async function createInstallmentPurchase(
  workspaceId: string,
  input: InstallmentPurchaseInput,
): Promise<ApiResult<null>> {
  try {
    const { error } = await supabase.rpc('create_installment_purchase', {
      p_workspace_id: workspaceId,
      p_account_id: input.cardId,
      p_category_id: input.categoryId,
      p_description: input.description,
      p_total_cents: input.total,
      p_installments: input.installments,
      p_purchase_on: input.purchaseOn,
      p_notes: input.notes ?? undefined,
    })
    if (error) return { ok: false, message: errorMessage(error) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/** Cancela todas as parcelas ainda ativas de uma compra parcelada (nada é apagado). */
export async function cancelInstallmentGroup(group: string): Promise<ApiResult<null>> {
  try {
    const { data, error } = await supabase
      .from('transactions')
      .update({ status: 'canceled' })
      .eq('installment_group', group)
      .neq('status', 'canceled')
      .select('id')
    if (error) return { ok: false, message: errorMessage(error) }
    if (data.length === 0) return { ok: false, message: errorMessage({ code: '42501' }) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}
