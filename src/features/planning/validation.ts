import { MAX_AMOUNT_CENTS, parseBRL, parseBRLErrorMessages, type Cents } from '@/lib/finance/money'
import { toYearMonth, type YearMonth } from '@/lib/finance/dates'
import type { GoalInput } from '@/features/planning/types'

export const GOAL_NAME_MAX = 60

function parseAmount(value: string): { ok: true; value: Cents } | { ok: false; error: string } {
  const parsed = parseBRL(value)
  if (!parsed.ok) return { ok: false, error: parseBRLErrorMessages[parsed.error] }
  if (parsed.value === 0) return { ok: false, error: 'O valor precisa ser maior que zero.' }
  if (parsed.value > MAX_AMOUNT_CENTS) return { ok: false, error: parseBRLErrorMessages.too_large }
  return { ok: true, value: parsed.value }
}

export interface BudgetFormValues {
  categoryId: string
  limit: string
}
export type BudgetFormErrors = Partial<Record<keyof BudgetFormValues, string>>

/** Validação no cliente (UX). O banco valida de novo (categoria de despesa, valor positivo). */
export function validateBudgetForm(
  values: BudgetFormValues,
):
  | { ok: true; data: { categoryId: string; limit: Cents } }
  | { ok: false; errors: BudgetFormErrors } {
  const errors: BudgetFormErrors = {}
  if (!values.categoryId) errors.categoryId = 'Escolha a categoria.'
  const amount = parseAmount(values.limit)
  if (!amount.ok) errors.limit = amount.error
  if (Object.keys(errors).length > 0 || !amount.ok) return { ok: false, errors }
  return { ok: true, data: { categoryId: values.categoryId, limit: amount.value } }
}

export interface GoalFormValues {
  name: string
  target: string
  /** Opcional: "AAAA-MM" (campo de mês) ou "MM/AAAA" (digitado). */
  targetMonth: string
  accountId: string
}
export type GoalFormErrors = Partial<Record<keyof GoalFormValues, string>>

/** Aceita "2027-12", "12/2027" e "1/2028". Retorna null se inválido. */
export function parseMonthInput(value: string): YearMonth | null {
  const text = value.trim()
  const iso = /^(\d{4})-(\d{2})$/.exec(text)
  const br = /^(\d{1,2})\/(\d{4})$/.exec(text)
  const candidate = iso ? text : br ? `${br[2]}-${br[1].padStart(2, '0')}` : null
  if (!candidate) return null
  try {
    return toYearMonth(candidate)
  } catch {
    return null
  }
}

export function validateGoalForm(
  values: GoalFormValues,
  currentMonth: YearMonth,
): { ok: true; data: GoalInput } | { ok: false; errors: GoalFormErrors } {
  const errors: GoalFormErrors = {}
  const name = values.name.trim().replace(/\s+/g, ' ')
  if (name === '') errors.name = 'Dê um nome para a meta.'
  else if (name.length > GOAL_NAME_MAX) errors.name = `Use no máximo ${GOAL_NAME_MAX} caracteres.`

  const amount = parseAmount(values.target)
  if (!amount.ok) errors.target = amount.error

  let targetMonth: YearMonth | null = null
  if (values.targetMonth.trim() !== '') {
    targetMonth = parseMonthInput(values.targetMonth)
    if (!targetMonth) errors.targetMonth = 'Informe o mês no formato MM/AAAA.'
    else if (targetMonth < currentMonth)
      errors.targetMonth = 'O prazo não pode ser um mês que já passou.'
  }

  if (!values.accountId) errors.accountId = 'Escolha a conta onde o dinheiro fica guardado.'

  if (Object.keys(errors).length > 0 || !amount.ok) return { ok: false, errors }
  return {
    ok: true,
    data: { name, target: amount.value, targetMonth, accountId: values.accountId },
  }
}
