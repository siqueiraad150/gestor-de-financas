import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, type LucideIcon } from 'lucide-react'
import type { TransactionType } from '@/features/transactions/types'

/**
 * Identidade de cada tipo: ícone + cor + sinal em texto.
 * A direção nunca depende só da cor (CLAUDE.md §2 e §9): há ícone e sinal "+"/"−".
 */
export const transactionTypeInfo: Record<
  TransactionType,
  {
    label: string
    plural: string
    icon: LucideIcon
    chip: string
    amount: string
    settledQuestion: string
    settledDateLabel: string
  }
> = {
  income: {
    label: 'Receita',
    plural: 'Receitas',
    icon: ArrowDownLeft,
    chip: 'bg-income-soft text-income',
    amount: 'text-income',
    settledQuestion: 'Já foi recebida?',
    settledDateLabel: 'Data do recebimento',
  },
  expense: {
    label: 'Despesa',
    plural: 'Despesas',
    icon: ArrowUpRight,
    chip: 'bg-expense-soft text-expense',
    amount: 'text-expense',
    settledQuestion: 'Já foi paga?',
    settledDateLabel: 'Data do pagamento',
  },
  transfer: {
    label: 'Transferência',
    plural: 'Transferências',
    icon: ArrowLeftRight,
    chip: 'bg-transfer-soft text-transfer',
    amount: 'text-foreground',
    settledQuestion: 'Já foi realizada?',
    settledDateLabel: 'Data da transferência',
  },
}

export const TRANSACTION_TYPES: readonly TransactionType[] = ['expense', 'income', 'transfer']
