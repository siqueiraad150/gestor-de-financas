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
}

/** Dados editáveis pelo usuário. */
export interface AccountInput {
  name: string
  kind: AccountKind
  initialBalance: Cents
}
