import { describe, expect, it } from 'vitest'
import { effectiveAmount, signedAmountFor, summarizeMonth } from '@/features/transactions/rules'
import { domainTx } from '@/test/domain'

describe('estorno e transferência entre ambientes nos totais', () => {
  it('estorno de despesa reduz a despesa e não vira receita', () => {
    // Compra de R$ 100 estornada em R$ 30: despesa líquida de R$ 70.
    const purchase = domainTx({ id: 'p', type: 'expense', amount: 10000 })
    const reversal = domainTx({ type: 'expense', amount: 3000, reversalOf: 'p' })
    expect(effectiveAmount(reversal)).toBe(-3000)
    const s = summarizeMonth([purchase, reversal])
    expect(s.expensePaid).toBe(7000)
    expect(s.incomePaid).toBe(0)
    expect(signedAmountFor(reversal)).toBe(3000) // o dinheiro volta para a conta
  })

  it('estorno de recebimento reduz a receita', () => {
    const sale = domainTx({ id: 's', type: 'income', amount: 50000 })
    const reversal = domainTx({ type: 'income', amount: 50000, reversalOf: 's' })
    expect(summarizeMonth([sale, reversal]).incomePaid).toBe(0)
    expect(signedAmountFor(reversal)).toBe(-50000)
  })

  it('transferência entre ambientes mexe no saldo mas não é receita nem despesa', () => {
    const out = domainTx({
      type: 'transfer',
      categoryId: null,
      amount: 20000,
      crossTransfer: { group: 'g', direction: 'out' },
    })
    const inn = domainTx({
      type: 'transfer',
      categoryId: null,
      amount: 20000,
      crossTransfer: { group: 'g', direction: 'in' },
    })
    expect(signedAmountFor(out)).toBe(-20000)
    expect(signedAmountFor(inn)).toBe(20000)
    const s = summarizeMonth([out, inn])
    expect([s.incomePaid, s.expensePaid]).toEqual([0, 0])
  })
})
