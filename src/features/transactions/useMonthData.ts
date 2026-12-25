import { useCallback, useEffect, useState } from 'react'
import { monthRange, type YearMonth } from '@/lib/finance/dates'
import { listAccounts } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'
import { listCategories, listTransactions } from '@/features/transactions/api'
import type { Category, Transaction } from '@/features/transactions/types'
import { ensureRecurrencesGenerated } from '@/features/recurrences/sync'

export interface MonthData {
  transactions: Transaction[]
  accounts: Account[]
  categories: Category[]
}

export type MonthDataState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: MonthData }

async function load(workspaceId: string, month: YearMonth): Promise<MonthDataState> {
  // Primeiro as ocorrências recorrentes do período, para já aparecerem na lista.
  await ensureRecurrencesGenerated(workspaceId)
  const [transactions, accounts, categories] = await Promise.all([
    listTransactions(workspaceId, monthRange(month)),
    listAccounts(workspaceId),
    listCategories(workspaceId),
  ])
  if (!transactions.ok) return { status: 'error', message: transactions.message }
  if (!accounts.ok) return { status: 'error', message: accounts.message }
  if (!categories.ok) return { status: 'error', message: categories.message }
  return {
    status: 'ready',
    data: {
      transactions: transactions.data,
      accounts: accounts.data,
      categories: categories.data,
    },
  }
}

/** Movimentações do mês + contas (com saldos) + categorias do ambiente. */
export function useMonthData(workspaceId: string, month: YearMonth) {
  const key = `${workspaceId}:${month}`
  const [state, setState] = useState<MonthDataState>({ status: 'loading' })
  // Chave da última carga: ao trocar mês/ambiente, volta a "carregando" sem setState no efeito.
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
    const result = await load(workspaceId, month)
    setState(result)
  }, [workspaceId, month])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    void reload()
  }, [reload])

  const current: MonthDataState = loadedKey === key ? state : { status: 'loading' }
  return { state: current, reload, retry }
}
