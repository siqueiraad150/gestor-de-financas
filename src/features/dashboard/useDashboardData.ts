import { useCallback, useEffect, useState } from 'react'
import { monthRange, yearMonthOf, type IsoDate } from '@/lib/finance/dates'
import { listAccounts } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'
import { dueWindowEnd } from '@/features/dashboard/insights'
import { listCategories, listPendingDueUntil, listTransactions } from '@/features/transactions/api'
import type { Category, Transaction } from '@/features/transactions/types'
import { ensureRecurrencesGenerated } from '@/features/recurrences/sync'
import { listCardTransactions } from '@/features/cards/api'
import { listBudgetEntries } from '@/features/planning/api'
import type { BudgetEntry } from '@/features/planning/types'

export interface DashboardData {
  accounts: Account[]
  categories: Category[]
  /** Movimentações com referência no mês de `today`. */
  monthTransactions: Transaction[]
  /** Pendentes com vencimento até hoje + 7 dias (inclui vencidas de meses anteriores). */
  pendingDue: Transaction[]
  /** Compras e pagamentos de cartão (para faturas). */
  cardTransactions: Transaction[]
  /** Limites por categoria (orçamento). */
  budgetEntries: BudgetEntry[]
}

export type DashboardState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: DashboardData }

async function load(workspaceId: string, today: IsoDate): Promise<DashboardState> {
  await ensureRecurrencesGenerated(workspaceId)
  const [accounts, categories, month, pending, cards, budgets] = await Promise.all([
    listAccounts(workspaceId),
    listCategories(workspaceId),
    listTransactions(workspaceId, monthRange(yearMonthOf(today))),
    listPendingDueUntil(workspaceId, dueWindowEnd(today)),
    listCardTransactions(workspaceId, today),
    listBudgetEntries(workspaceId),
  ])
  if (!accounts.ok) return { status: 'error', message: accounts.message }
  if (!categories.ok) return { status: 'error', message: categories.message }
  if (!month.ok) return { status: 'error', message: month.message }
  if (!pending.ok) return { status: 'error', message: pending.message }
  if (!cards.ok) return { status: 'error', message: cards.message }
  if (!budgets.ok) return { status: 'error', message: budgets.message }
  return {
    status: 'ready',
    data: {
      accounts: accounts.data,
      categories: categories.data,
      monthTransactions: month.data,
      pendingDue: pending.data,
      cardTransactions: cards.data,
      budgetEntries: budgets.data,
    },
  }
}

export function useDashboardData(workspaceId: string, today: IsoDate) {
  const key = `${workspaceId}:${today}`
  const [state, setState] = useState<DashboardState>({ status: 'loading' })
  const [loadedKey, setLoadedKey] = useState(key)

  useEffect(() => {
    let active = true
    load(workspaceId, today).then((result) => {
      if (!active) return
      setLoadedKey(`${workspaceId}:${today}`)
      setState(result)
    })
    return () => {
      active = false
    }
  }, [workspaceId, today])

  const reload = useCallback(async () => {
    setState(await load(workspaceId, today))
  }, [workspaceId, today])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    void reload()
  }, [reload])

  return { state: loadedKey === key ? state : ({ status: 'loading' } as const), reload, retry }
}
