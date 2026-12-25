import { describe, expect, it } from 'vitest'
import {
  validateRecurrenceForm,
  type RecurrenceFormValues,
} from '@/features/recurrences/validation'

const base: RecurrenceFormValues = {
  type: 'expense',
  description: '  Aluguel ',
  amount: '1.500,00',
  accountId: 'acc',
  destinationAccountId: '',
  categoryId: 'cat',
  frequency: 'monthly',
  dayOfMonth: '10',
  monthOfYear: '',
  startOn: '2027-01-10',
  endOn: '',
  notes: '',
}

describe('validateRecurrenceForm', () => {
  it('mensal válida: centavos inteiros, sem mês, descrição aparada', () => {
    expect(validateRecurrenceForm(base)).toEqual({
      ok: true,
      data: {
        type: 'expense',
        description: 'Aluguel',
        amount: 150000,
        accountId: 'acc',
        destinationAccountId: null,
        categoryId: 'cat',
        frequency: 'monthly',
        dayOfMonth: 10,
        monthOfYear: null,
        startOn: '2027-01-10',
        endOn: null,
        notes: null,
      },
    })
  })

  it('dia fora de 1–31', () => {
    for (const dayOfMonth of ['0', '32', '', 'a']) {
      const result = validateRecurrenceForm({ ...base, dayOfMonth })
      expect(result.ok ? null : result.errors.dayOfMonth).toBe('Informe um dia entre 1 e 31.')
    }
  })

  it('anual exige o mês; mensal ignora o mês', () => {
    const yearly = validateRecurrenceForm({ ...base, frequency: 'yearly' })
    expect(yearly.ok ? null : yearly.errors.monthOfYear).toBe('Escolha o mês.')
    const ipva = validateRecurrenceForm({ ...base, frequency: 'yearly', monthOfYear: '1' })
    expect(ipva.ok && ipva.data.monthOfYear).toBe(1)
    const monthly = validateRecurrenceForm({ ...base, monthOfYear: '5' })
    expect(monthly.ok && monthly.data.monthOfYear).toBeNull()
  })

  it('data final antes do início', () => {
    const result = validateRecurrenceForm({ ...base, endOn: '2027-01-01' })
    expect(result.ok ? null : result.errors.endOn).toBe(
      'A data final precisa ser igual ou posterior ao início.',
    )
  })

  it('transferência: destino diferente da origem e sem categoria', () => {
    const same = validateRecurrenceForm({ ...base, type: 'transfer', destinationAccountId: 'acc' })
    expect(same.ok ? null : same.errors.destinationAccountId).toBe(
      'A conta de destino precisa ser diferente da origem.',
    )
    const ok = validateRecurrenceForm({ ...base, type: 'transfer', destinationAccountId: 'acc2' })
    expect(ok.ok && ok.data.categoryId).toBeNull()
  })
})
