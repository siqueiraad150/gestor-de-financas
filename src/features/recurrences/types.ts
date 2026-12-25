import type { Cents } from '@/lib/finance/money'
import type { IsoDate } from '@/lib/finance/dates'
import type { Enums, Tables } from '@/lib/supabase/database.types'
import type { TransactionType } from '@/features/transactions/types'

export type RecurrenceFrequency = Enums<'recurrence_frequency'>
export type RecurrenceRow = Tables<'recurrences'>

/** Regra de agenda: quando cada ocorrência vence. */
export interface RecurrenceRule {
  frequency: RecurrenceFrequency
  /** 1–31. Dia que não existe no mês usa o último dia do mês. */
  dayOfMonth: number
  /** 1–12, só para anual. */
  monthOfYear: number | null
}

/** Modelo de lançamento que se repete. Valor sempre positivo: o tipo define a direção. */
export interface Recurrence extends RecurrenceRule {
  id: string
  workspaceId: string
  type: TransactionType
  description: string
  amount: Cents
  accountId: string
  destinationAccountId: string | null
  categoryId: string | null
  startOn: IsoDate
  endOn: IsoDate | null
  notes: string | null
  /** Primeira data que o banco pode gerar (não gera datas passadas). */
  generateFrom: IsoDate
  pausedAt: string | null
  endedAt: string | null
  createdAt: string
}

/** Dados enviados ao criar/editar. O tipo não muda depois de criado. */
export interface RecurrenceInput extends RecurrenceRule {
  type: TransactionType
  description: string
  amount: Cents
  accountId: string
  destinationAccountId: string | null
  categoryId: string | null
  startOn: IsoDate
  endOn: IsoDate | null
  notes: string | null
}
