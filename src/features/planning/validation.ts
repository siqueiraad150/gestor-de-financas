import {
  MAX_AMOUNT_CENTS,
  parseBRL,
  parseBRLErrorMessages,
  ZERO_CENTS,
  type Cents,
} from '@/lib/finance/money'
import { isIsoDate, toYearMonth, type IsoDate, type YearMonth } from '@/lib/finance/dates'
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

export type StartMode = 'zero' | 'initial'

export interface GoalFormValues {
  name: string
  target: string
  /** Obrigatório: "AAAA-MM" (campo de mês) ou "MM/AAAA" (digitado). */
  targetMonth: string
  startMode: StartMode
  /** Só com startMode 'initial'. */
  initial: string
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

  const target = parseAmount(values.target)
  if (!target.ok) errors.target = target.error

  const targetMonth = parseMonthInput(values.targetMonth)
  if (values.targetMonth.trim() === '') errors.targetMonth = 'Informe o mês do prazo.'
  else if (!targetMonth) errors.targetMonth = 'Informe o mês no formato MM/AAAA.'
  else if (targetMonth < currentMonth)
    errors.targetMonth = 'O prazo não pode ser um mês que já passou.'

  let initial = ZERO_CENTS
  if (values.startMode === 'initial') {
    const parsed = parseAmount(values.initial)
    if (!parsed.ok) errors.initial = parsed.error
    else if (target.ok && parsed.value > target.value)
      errors.initial = 'O valor que você já tem não pode ser maior que o valor da meta.'
    else initial = parsed.value
  }

  if (Object.keys(errors).length > 0 || !target.ok || !targetMonth) return { ok: false, errors }
  return { ok: true, data: { name, target: target.value, targetMonth, initial } }
}

export interface ContributionFormValues {
  amount: string
  on: string
  withTransfer: boolean
  fromAccountId: string
  toAccountId: string
}
export type ContributionFormErrors = Partial<
  Record<Exclude<keyof ContributionFormValues, 'withTransfer'>, string>
>

export function validateContributionForm(
  values: ContributionFormValues,
  today: IsoDate,
):
  | {
      ok: true
      data: {
        amount: Cents
        on: IsoDate
        transfer: { fromAccountId: string; toAccountId: string } | null
      }
    }
  | { ok: false; errors: ContributionFormErrors } {
  const errors: ContributionFormErrors = {}
  const amount = parseAmount(values.amount)
  if (!amount.ok) errors.amount = amount.error
  if (!isIsoDate(values.on)) errors.on = 'Informe a data.'
  else if (values.on > today) errors.on = 'A data não pode estar no futuro.'
  if (values.withTransfer) {
    if (!values.fromAccountId) errors.fromAccountId = 'Escolha de qual conta sai o dinheiro.'
    if (!values.toAccountId) errors.toAccountId = 'Escolha para qual conta vai o dinheiro.'
    else if (values.toAccountId === values.fromAccountId)
      errors.toAccountId = 'Escolha uma conta diferente da de origem.'
  }
  if (Object.keys(errors).length > 0 || !amount.ok) return { ok: false, errors }
  return {
    ok: true,
    data: {
      amount: amount.value,
      on: values.on as IsoDate,
      transfer: values.withTransfer
        ? { fromAccountId: values.fromAccountId, toAccountId: values.toAccountId }
        : null,
    },
  }
}
