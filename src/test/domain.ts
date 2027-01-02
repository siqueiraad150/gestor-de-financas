import { toCents } from '@/lib/finance/money'
import { toIsoDate } from '@/lib/finance/dates'
import type { Transaction } from '@/features/transactions/types'

let seq = 0

/** Movimentação de domínio para testes de regras (valores em centavos). */
export function domainTx(
  overrides: Partial<Omit<Transaction, 'amount'>> & { amount?: number } = {},
): Transaction {
  seq += 1
  const { amount = 1000, ...rest } = overrides
  return {
    id: `t-${seq}`,
    workspaceId: 'ws',
    type: 'expense',
    status: 'paid',
    description: `Lançamento ${seq}`,
    accountId: 'acc',
    destinationAccountId: null,
    categoryId: 'cat',
    occurredOn: toIsoDate('2027-01-10'),
    dueOn: null,
    paidOn: toIsoDate('2027-01-10'),
    referenceOn: toIsoDate('2027-01-10'),
    notes: null,
    recurrenceId: null,
    invoiceOn: null,
    installment: null,
    clientId: null,
    paymentMethod: null,
    revenueKind: null,
    reversalOf: null,
    crossTransfer: null,
    importRef: null,
    createdAt: '2027-01-01T00:00:00Z',
    ...rest,
    amount: toCents(amount),
  }
}
