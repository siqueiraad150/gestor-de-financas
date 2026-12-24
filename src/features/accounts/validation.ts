import {
  absCents,
  MAX_AMOUNT_CENTS,
  parseBRL,
  parseBRLErrorMessages,
  ZERO_CENTS,
} from '@/lib/finance/money'
import { ACCOUNT_KINDS } from '@/features/accounts/accountKinds'
import type { AccountInput, AccountKind } from '@/features/accounts/types'

export const ACCOUNT_NAME_MAX = 60

export interface AccountFormValues {
  name: string
  kind: AccountKind | ''
  /** Texto digitado em pt-BR ("1.234,56"). Vazio = R$ 0,00. Pode ser negativo. */
  initialBalance: string
}

export type AccountFormErrors = Partial<Record<keyof AccountFormValues, string>>

export type AccountFormResult =
  { ok: true; data: AccountInput } | { ok: false; errors: AccountFormErrors }

/** Validação no cliente (UX). O banco valida de novo: nome, limites e permissões. */
export function validateAccountForm(values: AccountFormValues): AccountFormResult {
  const errors: AccountFormErrors = {}

  const name = values.name.trim()
  if (name === '') errors.name = 'Informe o nome da conta.'
  else if (name.length > ACCOUNT_NAME_MAX) {
    errors.name = `Use no máximo ${ACCOUNT_NAME_MAX} caracteres.`
  }

  const kind = values.kind
  if (kind === '' || !ACCOUNT_KINDS.includes(kind)) errors.kind = 'Escolha o tipo da conta.'

  let initialBalance = ZERO_CENTS
  if (values.initialBalance.trim() !== '') {
    const parsed = parseBRL(values.initialBalance, { allowNegative: true })
    if (!parsed.ok) errors.initialBalance = parseBRLErrorMessages[parsed.error]
    else if (absCents(parsed.value) > MAX_AMOUNT_CENTS) {
      errors.initialBalance = parseBRLErrorMessages.too_large
    } else initialBalance = parsed.value
  }

  if (Object.keys(errors).length > 0 || kind === '') return { ok: false, errors }
  return { ok: true, data: { name, kind, initialBalance } }
}
