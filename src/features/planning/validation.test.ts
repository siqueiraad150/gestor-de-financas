import { describe, expect, it } from 'vitest'
import { toIsoDate, toYearMonth } from '@/lib/finance/dates'
import {
  parseMonthInput,
  validateBudgetForm,
  validateContributionForm,
  validateGoalForm,
} from '@/features/planning/validation'

const current = toYearMonth('2026-12')

describe('validateBudgetForm', () => {
  it('exige categoria e valor positivo', () => {
    expect(validateBudgetForm({ categoryId: '', limit: '0' })).toEqual({
      ok: false,
      errors: { categoryId: 'Escolha a categoria.', limit: 'O valor precisa ser maior que zero.' },
    })
    expect(validateBudgetForm({ categoryId: 'food', limit: '800,00' })).toEqual({
      ok: true,
      data: { categoryId: 'food', limit: 80000 },
    })
  })
})

describe('parseMonthInput', () => {
  it('aceita AAAA-MM e MM/AAAA; recusa mês inválido', () => {
    expect(parseMonthInput('2027-12')).toBe('2027-12')
    expect(parseMonthInput('3/2028')).toBe('2028-03')
    expect(parseMonthInput('13/2027')).toBeNull()
    expect(parseMonthInput('dezembro')).toBeNull()
  })
})

describe('validateGoalForm', () => {
  const base = {
    name: ' Viagem  de férias ',
    target: '6.000,00',
    targetMonth: '12/2027',
    startMode: 'zero' as const,
    initial: '',
  }
  it('do zero: valor inicial 0', () => {
    expect(validateGoalForm(base, current)).toEqual({
      ok: true,
      data: { name: 'Viagem de férias', target: 600000, targetMonth: '2027-12', initial: 0 },
    })
  })
  it('com valor inicial: precisa ser positivo e até o valor da meta', () => {
    const ok = validateGoalForm({ ...base, startMode: 'initial', initial: '1.000,00' }, current)
    expect(ok.ok && ok.data.initial).toBe(100000)
    expect(
      validateGoalForm({ ...base, startMode: 'initial', initial: '7.000,00' }, current),
    ).toMatchObject({
      ok: false,
      errors: { initial: 'O valor que você já tem não pode ser maior que o valor da meta.' },
    })
  })
  it('prazo é obrigatório e não pode ter passado', () => {
    expect(validateGoalForm({ ...base, targetMonth: '' }, current)).toMatchObject({
      ok: false,
      errors: { targetMonth: 'Informe o mês do prazo.' },
    })
    expect(validateGoalForm({ ...base, targetMonth: '11/2026' }, current)).toMatchObject({
      ok: false,
      errors: { targetMonth: 'O prazo não pode ser um mês que já passou.' },
    })
  })
})

describe('validateContributionForm', () => {
  const today = toIsoDate('2026-12-24')
  const base = {
    amount: '461,54',
    on: '2026-12-24',
    withTransfer: false,
    fromAccountId: '',
    toAccountId: '',
  }
  it('sem transferência: só valor e data (não futura)', () => {
    expect(validateContributionForm(base, today)).toEqual({
      ok: true,
      data: { amount: 46154, on: '2026-12-24', transfer: null },
    })
    expect(validateContributionForm({ ...base, on: '2026-12-25' }, today)).toMatchObject({
      ok: false,
      errors: { on: 'A data não pode estar no futuro.' },
    })
  })
  it('com transferência: duas contas diferentes', () => {
    expect(
      validateContributionForm(
        { ...base, withTransfer: true, fromAccountId: 'a', toAccountId: 'a' },
        today,
      ),
    ).toMatchObject({
      ok: false,
      errors: { toAccountId: 'Escolha uma conta diferente da de origem.' },
    })
    expect(
      validateContributionForm(
        { ...base, withTransfer: true, fromAccountId: 'a', toAccountId: 'b' },
        today,
      ),
    ).toMatchObject({ ok: true, data: { transfer: { fromAccountId: 'a', toAccountId: 'b' } } })
  })
})
