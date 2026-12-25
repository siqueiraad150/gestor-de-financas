import {
  MAX_AMOUNT_CENTS,
  parseBRL,
  parseBRLErrorMessages,
  ZERO_CENTS,
  type Cents,
} from '@/lib/finance/money'
import { isIsoDate, type IsoDate } from '@/lib/finance/dates'
import type { TransactionInput, TransactionType } from '@/features/transactions/types'

export const DESCRIPTION_MAX = 140
export const NOTES_MAX = 1000

export interface TransactionFormValues {
  type: TransactionType
  description: string
  /** Texto em pt-BR ("1.234,56"). Sempre positivo: o tipo define a direção. */
  amount: string
  accountId: string
  destinationAccountId: string
  categoryId: string
  /** Datas no formato do <input type="date">: "AAAA-MM-DD" ou vazio. */
  occurredOn: string
  /** true = já foi pago/recebido/realizado. */
  settled: boolean
  paidOn: string
  dueOn: string
  notes: string
}

export type TransactionFormErrors = Partial<Record<keyof TransactionFormValues, string>>

export type TransactionFormResult =
  { ok: true; data: TransactionInput } | { ok: false; errors: TransactionFormErrors }

const validDate = (value: string): value is IsoDate => isIsoDate(value)

/** Campos comuns a movimentações e recorrências: descrição, valor, contas e categoria. */
export interface EntryBasicsValues {
  type: TransactionType
  description: string
  amount: string
  accountId: string
  destinationAccountId: string
  categoryId: string
}

export interface EntryBasics {
  description: string
  amount: Cents
  accountId: string
  destinationAccountId: string | null
  categoryId: string | null
}

/** Mesmas regras de forma do banco (transfer_shape): transferência tem destino e não tem categoria. */
export function validateEntryBasics(values: EntryBasicsValues): {
  errors: Partial<Record<keyof EntryBasicsValues, string>>
  data: EntryBasics
} {
  const errors: Partial<Record<keyof EntryBasicsValues, string>> = {}
  const isTransfer = values.type === 'transfer'

  const description = values.description.trim()
  if (description === '') errors.description = 'Informe uma descrição.'
  else if (description.length > DESCRIPTION_MAX) {
    errors.description = `Use no máximo ${DESCRIPTION_MAX} caracteres.`
  }

  const parsed = parseBRL(values.amount)
  let amount = ZERO_CENTS
  if (!parsed.ok) errors.amount = parseBRLErrorMessages[parsed.error]
  else if (parsed.value === 0) errors.amount = 'O valor precisa ser maior que zero.'
  else if (parsed.value > MAX_AMOUNT_CENTS) errors.amount = parseBRLErrorMessages.too_large
  else amount = parsed.value

  if (!values.accountId) {
    errors.accountId = isTransfer ? 'Escolha a conta de origem.' : 'Escolha a conta.'
  }
  if (isTransfer) {
    if (!values.destinationAccountId) errors.destinationAccountId = 'Escolha a conta de destino.'
    else if (values.destinationAccountId === values.accountId) {
      errors.destinationAccountId = 'A conta de destino precisa ser diferente da origem.'
    }
  } else if (!values.categoryId) {
    errors.categoryId = 'Escolha uma categoria.'
  }

  return {
    errors,
    data: {
      description,
      amount,
      accountId: values.accountId,
      destinationAccountId: isTransfer ? values.destinationAccountId : null,
      categoryId: isTransfer ? null : values.categoryId,
    },
  }
}

/** Validação no cliente (UX). O banco valida de novo todas as regras (ver migration finance_core). */
export function validateTransactionForm(values: TransactionFormValues): TransactionFormResult {
  const basics = validateEntryBasics(values)
  const errors: TransactionFormErrors = { ...basics.errors }

  if (!validDate(values.occurredOn)) errors.occurredOn = 'Informe uma data válida.'
  if (values.settled) {
    if (!validDate(values.paidOn)) {
      errors.paidOn =
        values.type === 'income' ? 'Informe a data do recebimento.' : 'Informe a data do pagamento.'
    }
  }
  // Vencimento é opcional e fica guardado mesmo depois de pago (ex.: conta paga com atraso).
  if (values.dueOn !== '' && !validDate(values.dueOn)) {
    errors.dueOn = 'Informe uma data de vencimento válida ou deixe em branco.'
  }

  const notes = values.notes.trim()
  if (notes.length > NOTES_MAX) errors.notes = `Use no máximo ${NOTES_MAX} caracteres.`

  if (Object.keys(errors).length > 0) return { ok: false, errors }

  return {
    ok: true,
    data: {
      type: values.type,
      status: values.settled ? 'paid' : 'pending',
      ...basics.data,
      occurredOn: values.occurredOn as IsoDate,
      paidOn: values.settled ? (values.paidOn as IsoDate) : null,
      dueOn: values.dueOn !== '' ? (values.dueOn as IsoDate) : null,
      notes: notes === '' ? null : notes,
    },
  }
}
