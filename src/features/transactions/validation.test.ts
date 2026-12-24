import { describe, expect, it } from 'vitest'
import {
  validateTransactionForm,
  type TransactionFormValues,
} from '@/features/transactions/validation'

const base: TransactionFormValues = {
  type: 'expense',
  description: '  Aluguel ',
  amount: '1.500,00',
  accountId: 'corrente',
  destinationAccountId: '',
  categoryId: 'moradia',
  occurredOn: '2026-12-01',
  settled: false,
  paidOn: '',
  dueOn: '2026-12-10',
  notes: '',
}

describe('validateTransactionForm', () => {
  it('despesa pendente: centavos inteiros, sem data de pagamento, com vencimento', () => {
    expect(validateTransactionForm(base)).toEqual({
      ok: true,
      data: {
        type: 'expense',
        status: 'pending',
        description: 'Aluguel',
        amount: 150000,
        accountId: 'corrente',
        destinationAccountId: null,
        categoryId: 'moradia',
        occurredOn: '2026-12-01',
        paidOn: null,
        dueOn: '2026-12-10',
        notes: null,
      },
    })
  })

  it('pago exige data de pagamento e guarda o vencimento (pago com atraso)', () => {
    const missing = validateTransactionForm({ ...base, settled: true })
    expect(missing.ok ? null : missing.errors.paidOn).toBe('Informe a data do pagamento.')
    const income = validateTransactionForm({ ...base, type: 'income', settled: true })
    expect(income.ok ? null : income.errors.paidOn).toBe('Informe a data do recebimento.')

    const ok = validateTransactionForm({ ...base, settled: true, paidOn: '2026-12-12' })
    expect(ok.ok && ok.data).toMatchObject({
      status: 'paid',
      paidOn: '2026-12-12',
      dueOn: '2026-12-10',
    })
  })

  it('valor precisa ser positivo, no formato pt-BR e dentro do limite', () => {
    const errorFor = (amount: string) => {
      const result = validateTransactionForm({ ...base, amount })
      return result.ok ? null : result.errors.amount
    }
    expect(errorFor('0,00')).toBe('O valor precisa ser maior que zero.')
    expect(errorFor('-10,00')).toBe('Informe um valor positivo.')
    expect(errorFor('10.5')).toBe('Valor inválido. Use o formato 1.234,56.')
    expect(errorFor('100.000.000.000,01')).toBe('Valor acima do limite permitido.')
    expect(errorFor('')).toBe('Informe um valor.')
  })

  it('transferência: destino obrigatório, diferente da origem e sem categoria', () => {
    const transfer = { ...base, type: 'transfer' as const, categoryId: 'moradia' }
    const noDest = validateTransactionForm(transfer)
    expect(noDest.ok ? null : noDest.errors.destinationAccountId).toBe(
      'Escolha a conta de destino.',
    )
    const same = validateTransactionForm({ ...transfer, destinationAccountId: 'corrente' })
    expect(same.ok ? null : same.errors.destinationAccountId).toBe(
      'A conta de destino precisa ser diferente da origem.',
    )
    const ok = validateTransactionForm({ ...transfer, destinationAccountId: 'poupanca' })
    // A categoria escolhida antes de trocar o tipo é descartada: transferência não é receita nem despesa.
    expect(ok.ok && ok.data).toMatchObject({ categoryId: null, destinationAccountId: 'poupanca' })
  })

  it('receita e despesa exigem categoria; campos obrigatórios têm mensagens', () => {
    const result = validateTransactionForm({
      ...base,
      description: ' ',
      accountId: '',
      categoryId: '',
      occurredOn: '',
      dueOn: '2026-02-30',
    })
    expect(result).toEqual({
      ok: false,
      errors: {
        description: 'Informe uma descrição.',
        accountId: 'Escolha a conta.',
        categoryId: 'Escolha uma categoria.',
        occurredOn: 'Informe uma data válida.',
        dueOn: 'Informe uma data de vencimento válida ou deixe em branco.',
      },
    })
  })
})
