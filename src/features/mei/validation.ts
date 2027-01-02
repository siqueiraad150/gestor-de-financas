import { isIsoDate, type IsoDate } from '@/lib/finance/dates'
import { MAX_AMOUNT_CENTS, parseBRL, parseBRLErrorMessages } from '@/lib/finance/money'
import type { RevenueKind } from '@/features/transactions/types'
import { digitsOnly, isValidCnpj, isValidCpf } from '@/features/mei/taxId'
import type { ClientInput, ClientKind, FiscalNoteInput, FiscalNoteKind } from '@/features/mei/types'

const clean = (v: string) => v.trim().replace(/\s+/g, ' ')
const optional = (v: string) => (clean(v) === '' ? null : clean(v))

export interface ClientFormValues {
  kind: ClientKind
  name: string
  document: string
  email: string
  phone: string
  notes: string
}
export type ClientFormErrors = Partial<Record<keyof ClientFormValues, string>>

export function validateClientForm(
  v: ClientFormValues,
): { ok: true; data: ClientInput } | { ok: false; errors: ClientFormErrors } {
  const errors: ClientFormErrors = {}
  const name = clean(v.name)
  if (!name) errors.name = 'Informe o nome do cliente.'
  else if (name.length > 150) errors.name = 'Use no máximo 150 caracteres.'
  const doc = digitsOnly(v.document)
  if (doc) {
    if (v.kind === 'person' && !isValidCpf(doc))
      errors.document = 'CPF inválido. Confira os números.'
    if (v.kind === 'company' && !isValidCnpj(doc))
      errors.document = 'CNPJ inválido. Confira os números.'
  }
  const email = clean(v.email).toLowerCase()
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.email = 'E-mail inválido.'
  if (clean(v.phone).length > 30) errors.phone = 'Use no máximo 30 caracteres.'
  if (v.notes.length > 1000) errors.notes = 'Use no máximo 1.000 caracteres.'
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    data: {
      kind: v.kind,
      name,
      document: doc || null,
      email: email || null,
      phone: optional(v.phone),
      notes: optional(v.notes),
    },
  }
}

export interface FiscalNoteFormValues {
  kind: FiscalNoteKind
  number: string
  series: string
  issuedOn: string
  clientId: string
  amount: string
  revenueKind: RevenueKind | ''
  description: string
  verificationCode: string
  transactionId: string
  notes: string
}
export type FiscalNoteFormErrors = Partial<Record<keyof FiscalNoteFormValues, string>>

export function validateFiscalNoteForm(
  v: FiscalNoteFormValues,
  documentId: string | null,
): { ok: true; data: FiscalNoteInput } | { ok: false; errors: FiscalNoteFormErrors } {
  const errors: FiscalNoteFormErrors = {}
  const number = clean(v.number)
  if (!number) errors.number = 'Informe o número da nota.'
  else if (number.length > 60) errors.number = 'Use no máximo 60 caracteres.'
  if (clean(v.series).length > 20) errors.series = 'Use no máximo 20 caracteres.'
  if (!isIsoDate(v.issuedOn)) errors.issuedOn = 'Informe a data de emissão.'
  const amount = parseBRL(v.amount)
  if (!amount.ok) errors.amount = parseBRLErrorMessages[amount.error]
  else if (amount.value === 0) errors.amount = 'O valor precisa ser maior que zero.'
  else if (amount.value > MAX_AMOUNT_CENTS) errors.amount = parseBRLErrorMessages.too_large
  if (v.description.length > 300) errors.description = 'Use no máximo 300 caracteres.'
  if (Object.keys(errors).length > 0 || !amount.ok) return { ok: false, errors }
  return {
    ok: true,
    data: {
      kind: v.kind,
      number,
      series: optional(v.series),
      issuedOn: v.issuedOn as IsoDate,
      clientId: v.clientId || null,
      amount: amount.value,
      revenueKind: v.revenueKind || null,
      description: optional(v.description),
      verificationCode: optional(v.verificationCode),
      transactionId: v.transactionId || null,
      documentId,
      notes: optional(v.notes),
    },
  }
}
