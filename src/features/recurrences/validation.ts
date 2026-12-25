import { isIsoDate, type IsoDate } from '@/lib/finance/dates'
import type { TransactionType } from '@/features/transactions/types'
import { NOTES_MAX, validateEntryBasics } from '@/features/transactions/validation'
import type { RecurrenceFrequency, RecurrenceInput } from '@/features/recurrences/types'

export interface RecurrenceFormValues {
  type: TransactionType
  description: string
  /** Texto em pt-BR ("1.234,56"). */
  amount: string
  accountId: string
  destinationAccountId: string
  categoryId: string
  frequency: RecurrenceFrequency
  /** "1"–"31". */
  dayOfMonth: string
  /** "1"–"12" (só anual) ou vazio. */
  monthOfYear: string
  startOn: string
  endOn: string
  notes: string
}

export type RecurrenceFormErrors = Partial<Record<keyof RecurrenceFormValues, string>>

export type RecurrenceFormResult =
  { ok: true; data: RecurrenceInput } | { ok: false; errors: RecurrenceFormErrors }

function parseIntInRange(value: string, min: number, max: number): number | null {
  if (!/^\d{1,2}$/.test(value.trim())) return null
  const n = Number(value)
  return n >= min && n <= max ? n : null
}

/** Validação no cliente (UX). O banco valida de novo (migration 20261225150000_recurrences). */
export function validateRecurrenceForm(values: RecurrenceFormValues): RecurrenceFormResult {
  const basics = validateEntryBasics(values)
  const errors: RecurrenceFormErrors = { ...basics.errors }

  const day = parseIntInRange(values.dayOfMonth, 1, 31)
  if (day === null) errors.dayOfMonth = 'Informe um dia entre 1 e 31.'

  let month: number | null = null
  if (values.frequency === 'yearly') {
    month = parseIntInRange(values.monthOfYear, 1, 12)
    if (month === null) errors.monthOfYear = 'Escolha o mês.'
  }

  if (!isIsoDate(values.startOn)) errors.startOn = 'Informe a data de início.'
  if (values.endOn !== '') {
    if (!isIsoDate(values.endOn)) errors.endOn = 'Informe uma data válida ou deixe em branco.'
    else if (isIsoDate(values.startOn) && values.endOn < values.startOn) {
      errors.endOn = 'A data final precisa ser igual ou posterior ao início.'
    }
  }

  const notes = values.notes.trim()
  if (notes.length > NOTES_MAX) errors.notes = `Use no máximo ${NOTES_MAX} caracteres.`

  if (Object.keys(errors).length > 0 || day === null) return { ok: false, errors }

  return {
    ok: true,
    data: {
      type: values.type,
      ...basics.data,
      frequency: values.frequency,
      dayOfMonth: day,
      monthOfYear: values.frequency === 'yearly' ? month : null,
      startOn: values.startOn as IsoDate,
      endOn: values.endOn === '' ? null : (values.endOn as IsoDate),
      notes: notes === '' ? null : notes,
    },
  }
}
