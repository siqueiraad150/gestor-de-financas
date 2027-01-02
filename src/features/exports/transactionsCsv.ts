import { negateCents } from '@/lib/finance/money'
import { date, money, raw, text, toCsv } from '@/lib/finance/csv'
import type { Account } from '@/features/accounts/types'
import {
  effectiveAmount,
  signedAmountFor,
  transactionTypeLabels,
} from '@/features/transactions/rules'
import type { Category, Transaction, TransactionStatus } from '@/features/transactions/types'

export const TRANSACTIONS_CSV_HEADER = [
  'Data',
  'Descrição',
  'Tipo',
  'Situação',
  'Categoria',
  'Conta',
  'Conta de destino',
  'Valor',
  'Vencimento',
  'Pagamento',
  'Parcela',
  'Fatura',
  'Observações',
] as const

function statusLabel(t: Transaction): string {
  const labels: Record<TransactionStatus, string> = {
    paid: t.type === 'income' ? 'Recebido' : t.type === 'transfer' ? 'Transferido' : 'Pago',
    pending: 'Pendente',
    canceled: 'Cancelado',
  }
  return labels[t.status]
}

/**
 * Movimentações em CSV (decisão aprovada: inclui canceladas, com a coluna Situação, para a
 * conferência ficar completa). Valor: receita positiva, despesa negativa, transferência sem sinal
 * (não é receita nem despesa). Ordem: data do lançamento, mais antigas primeiro.
 */
export function transactionsCsv(
  transactions: readonly Transaction[],
  accounts: readonly Account[],
  categories: readonly Category[],
): string {
  const accountName = new Map(accounts.map((a) => [a.id, a.name]))
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))
  const sorted = [...transactions].sort(
    (a, b) => a.occurredOn.localeCompare(b.occurredOn) || a.createdAt.localeCompare(b.createdAt),
  )
  return toCsv(
    TRANSACTIONS_CSV_HEADER,
    sorted.map((t) => [
      date(t.occurredOn),
      text(t.description),
      raw(transactionTypeLabels[t.type]),
      raw(statusLabel(t)),
      text(t.categoryId ? categoryName.get(t.categoryId) : ''),
      text(accountName.get(t.accountId)),
      text(t.destinationAccountId ? accountName.get(t.destinationAccountId) : ''),
      money(
        t.crossTransfer
          ? signedAmountFor(t)
          : t.type === 'expense'
            ? negateCents(effectiveAmount(t))
            : effectiveAmount(t),
      ),
      date(t.dueOn),
      date(t.paidOn),
      raw(t.installment ? `${t.installment.number}/${t.installment.count}` : ''),
      date(t.invoiceOn),
      text(t.notes),
    ]),
  )
}
