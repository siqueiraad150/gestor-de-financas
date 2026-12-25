import { useCallback, useEffect, useState } from 'react'
import { monthRange, type YearMonth } from '@/lib/finance/dates'
import { listAccounts } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'
import { listCategories, listTransactions } from '@/features/transactions/api'
import type { Category, Transaction } from '@/features/transactions/types'
import { ensureRecurrencesGenerated } from '@/features/recurrences/sync'
import { listBudgetEntries, listContributions, listGoals } from '@/features/planning/api'
import type { BudgetEntry, Contribution, Goal } from '@/features/planning/types'

export interface PlanningData {
  accounts: Account[]
  categories: Category[]
  /** Movimentações com referência no mês exibido. */
  monthTransactions: Transaction[]
  budgetEntries: BudgetEntry[]
  goals: Goal[]
  contributions: Contribution[]
}

export type PlanningState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: PlanningData }

async function load(workspaceId: string, month: YearMonth): Promise<PlanningState> {
  // Contas recorrentes do mês entram como pendentes no orçamento.
  await ensureRecurrencesGenerated(workspaceId)
  const [accounts, categories, transactions, budgetEntries, goals, contributions] =
    await Promise.all([
      listAccounts(workspaceId),
      listCategories(workspaceId),
      listTransactions(workspaceId, monthRange(month)),
      listBudgetEntries(workspaceId),
      listGoals(workspaceId),
      listContributions(workspaceId),
    ])
  for (const r of [accounts, categories, transactions, budgetEntries, goals, contributions]) {
    if (!r.ok) return { status: 'error', message: r.message }
  }
  return {
    status: 'ready',
    data: {
      accounts: accounts.ok ? accounts.data : [],
      categories: categories.ok ? categories.data : [],
      monthTransactions: transactions.ok ? transactions.data : [],
      budgetEntries: budgetEntries.ok ? budgetEntries.data : [],
      goals: goals.ok ? goals.data : [],
      contributions: contributions.ok ? contributions.data : [],
    },
  }
}

/** Dados de Planejamento (orçamento do mês e metas). */
export function usePlanningData(workspaceId: string, month: YearMonth) {
  const key = `${workspaceId}:${month}`
  const [state, setState] = useState<PlanningState>({ status: 'loading' })
  const [loadedKey, setLoadedKey] = useState(key)

  useEffect(() => {
    let active = true
    load(workspaceId, month).then((result) => {
      if (!active) return
      setLoadedKey(`${workspaceId}:${month}`)
      setState(result)
    })
    return () => {
      active = false
    }
  }, [workspaceId, month])

  const reload = useCallback(async () => {
    setState(await load(workspaceId, month))
  }, [workspaceId, month])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    void reload()
  }, [reload])

  return { state: loadedKey === key ? state : ({ status: 'loading' } as const), reload, retry }
}
