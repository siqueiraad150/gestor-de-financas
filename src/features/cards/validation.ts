import { MAX_AMOUNT_CENTS, parseBRL, parseBRLErrorMessages, type Cents } from '@/lib/finance/money'
import { isIsoDate, type IsoDate } from '@/lib/finance/dates'
import type { CardInput } from '@/features/cards/api'

export const CARD_NAME_MAX = 60

export interface CardFormValues {
  name: string
  closingDay: string
  dueDay: string
  /** Opcional, em pt-BR. */
  limit: string
}

export type CardFormErrors = Partial<Record<keyof CardFormValues, string>>

const day = (value: string): number | null => {
  if (!/^\d{1,2}$/.test(value.trim())) return null
  const n = Number(value)
  return n >= 1 && n <= 31 ? n : null
}

/** Validação no cliente (UX). O banco valida de novo (accounts_card_settings). */
export function validateCardForm(
  values: CardFormValues,
): { ok: true; data: CardInput } | { ok: false; errors: CardFormErrors } {
  const errors: CardFormErrors = {}
  const name = values.name.trim().replace(/\s+/g, ' ')
  if (name === '') errors.name = 'Informe o nome do cartão.'
  else if (name.length > CARD_NAME_MAX) errors.name = `Use no máximo ${CARD_NAME_MAX} caracteres.`

  const closingDay = day(values.closingDay)
  if (closingDay === null) errors.closingDay = 'Informe um dia entre 1 e 31.'
  const dueDay = day(values.dueDay)
  if (dueDay === null) errors.dueDay = 'Informe um dia entre 1 e 31.'

  let limit: Cents | null = null
  if (values.limit.trim() !== '') {
    const parsed = parseBRL(values.limit)
    if (!parsed.ok) errors.limit = parseBRLErrorMessages[parsed.error]
    else if (parsed.value > MAX_AMOUNT_CENTS) errors.limit = parseBRLErrorMessages.too_large
    else limit = parsed.value
  }

  if (Object.keys(errors).length > 0 || closingDay === null || dueDay === null) {
    return { ok: false, errors }
  }
  return { ok: true, data: { name, closingDay, dueDay, limit } }
}

export interface PaymentFormValues {
  amount: string
  fromAccountId: string
  paidOn: string
}

export type PaymentFormErrors = Partial<Record<keyof PaymentFormValues, string>>

export function validatePaymentForm(
  values: PaymentFormValues,
):
  | { ok: true; data: { amount: Cents; fromAccountId: string; paidOn: IsoDate } }
  | { ok: false; errors: PaymentFormErrors } {
  const errors: PaymentFormErrors = {}
  const parsed = parseBRL(values.amount)
  if (!parsed.ok) errors.amount = parseBRLErrorMessages[parsed.error]
  else if (parsed.value === 0) errors.amount = 'O valor precisa ser maior que zero.'
  else if (parsed.value > MAX_AMOUNT_CENTS) errors.amount = parseBRLErrorMessages.too_large
  if (!values.fromAccountId) errors.fromAccountId = 'Escolha de qual conta sai o pagamento.'
  if (!isIsoDate(values.paidOn)) errors.paidOn = 'Informe a data do pagamento.'
  if (Object.keys(errors).length > 0 || !parsed.ok) return { ok: false, errors }
  return {
    ok: true,
    data: {
      amount: parsed.value,
      fromAccountId: values.fromAccountId,
      paidOn: values.paidOn as IsoDate,
    },
  }
}
