import { describe, expect, it } from 'vitest'
import { toYearMonth } from '@/lib/finance/dates'
import {
  parseMonthInput,
  validateBudgetForm,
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
    accountId: 'acc',
  }
  it('normaliza o nome e converte valor e prazo', () => {
    expect(validateGoalForm(base, current)).toEqual({
      ok: true,
      data: { name: 'Viagem de férias', target: 600000, targetMonth: '2027-12', accountId: 'acc' },
    })
  })
  it('prazo é opcional, mas não pode ter passado', () => {
    const noDeadline = validateGoalForm({ ...base, targetMonth: '' }, current)
    expect(noDeadline.ok && noDeadline.data.targetMonth).toBeNull()
    expect(validateGoalForm({ ...base, targetMonth: '11/2026' }, current)).toMatchObject({
      ok: false,
      errors: { targetMonth: 'O prazo não pode ser um mês que já passou.' },
    })
  })
  it('exige nome, valor e conta', () => {
    const result = validateGoalForm(
      { name: '', target: '', targetMonth: '', accountId: '' },
      current,
    )
    expect(result.ok).toBe(false)
    expect(Object.keys(result.ok ? {} : result.errors).sort()).toEqual([
      'accountId',
      'name',
      'target',
    ])
  })
})
