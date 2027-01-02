import type { Cents } from '@/lib/finance/money'
import type { IsoDate } from '@/lib/finance/dates'
import type { Enums, Tables } from '@/lib/supabase/database.types'

export type TransactionType = Enums<'transaction_type'>
export type TransactionStatus = Enums<'transaction_status'>
export type CategoryKind = Enums<'category_kind'>
export type TransactionRow = Tables<'transactions'>
export type CategoryRow = Tables<'categories'>
export type PaymentMethod = Enums<'payment_method'>
export type RevenueKind = Enums<'revenue_kind'>
export type TransferDirection = Enums<'transfer_direction'>

export interface Category {
  id: string
  kind: CategoryKind
  name: string
  archived: boolean
}

/** Movimentação com valores convertidos (centavos e datas ISO). Valor sempre positivo. */
export interface Transaction {
  id: string
  workspaceId: string
  type: TransactionType
  status: TransactionStatus
  description: string
  amount: Cents
  accountId: string
  destinationAccountId: string | null
  categoryId: string | null
  occurredOn: IsoDate
  dueOn: IsoDate | null
  paidOn: IsoDate | null
  /** Mês em que aparece (calculado pelo banco; ver referenceDate). */
  referenceOn: IsoDate
  notes: string | null
  /** Recorrência que gerou esta ocorrência (null = lançamento avulso). */
  recurrenceId: string | null
  /** Cartão: vencimento da fatura da compra, ou da fatura que o pagamento quita. */
  invoiceOn: IsoDate | null
  /** Compra parcelada no cartão. */
  installment: { group: string; number: number; count: number } | null
  /** MEI: cliente do recebimento. */
  clientId: string | null
  /** Meio de pagamento informado (não define a natureza). */
  paymentMethod: PaymentMethod | null
  /** MEI: natureza do recebimento (faturamento ou não); null = a classificar. */
  revenueKind: RevenueKind | null
  /** Estorno: movimentação original. Entra nos totais com sinal contrário. */
  reversalOf: string | null
  /** Transferência entre ambientes: grupo e lado (sai/entra). */
  crossTransfer: { group: string; direction: TransferDirection } | null
  /** Linha do extrato importado. */
  importRef: string | null
  createdAt: string
}

/** Dados enviados ao criar/editar. O tipo não muda depois de criado (regra do banco). */
export interface TransactionInput {
  type: TransactionType
  status: Exclude<TransactionStatus, 'canceled'>
  description: string
  amount: Cents
  accountId: string
  destinationAccountId: string | null
  categoryId: string | null
  occurredOn: IsoDate
  dueOn: IsoDate | null
  paidOn: IsoDate | null
  notes: string | null
  /** MEI (recebimento): cliente, meio e natureza. */
  clientId?: string | null
  paymentMethod?: PaymentMethod | null
  revenueKind?: RevenueKind | null
}
