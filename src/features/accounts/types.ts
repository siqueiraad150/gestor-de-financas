import type { Cents } from '@/lib/finance/money'
import type { Enums, Tables } from '@/lib/supabase/database.types'

export type AccountKind = Enums<'account_kind'>
export type AccountRow = Tables<'accounts'>

/** Conta com valores já convertidos para `Cents` e saldos calculados pelo banco. */
export interface Account {
  id: string
  workspaceId: string
  name: string
  kind: AccountKind
  initialBalance: Cents
  archivedAt: string | null
  /** Só movimentações pagas/recebidas. */
  currentBalance: Cents
  /** Pagas + pendentes (a receber / a pagar). */
  projectedBalance: Cents
  /** Só em cartões de crédito (kind = 'credit_card'). */
  card: CardSettings | null
}

export interface CardSettings {
  /** 1–31: dia do fechamento da fatura. */
  closingDay: number
  /** 1–31: dia do vencimento (menor ou igual ao fechamento = mês seguinte). */
  dueDay: number
  limit: Cents | null
}

export const isCreditCard = (a: Pick<Account, 'kind'>) => a.kind === 'credit_card'

/** Dados editáveis pelo usuário. */
export interface AccountInput {
  name: string
  kind: AccountKind
  initialBalance: Cents
}
