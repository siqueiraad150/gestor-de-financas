import { describe, expect, it } from 'vitest'
import { toIsoDate } from '@/lib/finance/dates'
import { groupPayables } from '@/features/payables/groups'
import { domainTx } from '@/test/domain'

const pending = (dueOn: string | null, amount: number, type: 'expense' | 'income' = 'expense') =>
  domainTx({
    type,
    status: 'pending',
    paidOn: null,
    dueOn: dueOn ? toIsoDate(dueOn) : null,
    amount,
  })

describe('contas a pagar', () => {
  it('agrupa por urgência: vencida só no dia seguinte, hoje, 7 dias, adiante, sem data', () => {
    const today = toIsoDate('2027-01-10')
    const groups = groupPayables(
      [
        pending('2027-01-09', 100),
        pending('2027-01-10', 200),
        pending('2027-01-17', 300),
        pending('2027-01-18', 400),
        pending(null, 500),
        pending('2027-01-10', 999, 'income'), // a receber: fora da aba a pagar
        domainTx({ status: 'paid', dueOn: toIsoDate('2027-01-09'), amount: 50 }), // pago não entra
      ],
      'expense',
      today,
    )
    expect(groups.map((g) => [g.key, g.total])).toEqual([
      ['overdue', 100],
      ['today', 200],
      ['week', 300],
      ['later', 400],
      ['no_due', 500],
    ])
  })
})
