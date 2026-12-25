import { useCallback, useEffect, useState } from 'react'
import type { IsoDate } from '@/lib/finance/dates'
import { listAccounts } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'
import { listCategories } from '@/features/transactions/api'
import type { Category, Transaction } from '@/features/transactions/types'
import { ensureRecurrencesGenerated } from '@/features/recurrences/sync'
import { listCardTransactions } from '@/features/cards/api'

export interface CardsData {
  accounts: Account[]
  categories: Category[]
  /** Compras e pagamentos de todos os cartões (linhas com fatura). */
  cardTransactions: Transaction[]
}

export type CardsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: CardsData }

async function load(workspaceId: string, today: IsoDate): Promise<CardsState> {
  // Assinaturas recorrentes no cartão também viram compras da fatura.
  await ensureRecurrencesGenerated(workspaceId)
  const [accounts, categories, cardTransactions] = await Promise.all([
    listAccounts(workspaceId),
    listCategories(workspaceId),
    listCardTransactions(workspaceId, today),
  ])
  if (!accounts.ok) return { status: 'error', message: accounts.message }
  if (!categories.ok) return { status: 'error', message: categories.message }
  if (!cardTransactions.ok) return { status: 'error', message: cardTransactions.message }
  return {
    status: 'ready',
    data: {
      accounts: accounts.data,
      categories: categories.data,
      cardTransactions: cardTransactions.data,
    },
  }
}

export function useCardsData(workspaceId: string, today: IsoDate) {
  const [state, setState] = useState<CardsState>({ status: 'loading' })
  const [loadedFor, setLoadedFor] = useState(workspaceId)

  useEffect(() => {
    let active = true
    load(workspaceId, today).then((result) => {
      if (!active) return
      setLoadedFor(workspaceId)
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

  const current: CardsState = loadedFor === workspaceId ? state : { status: 'loading' }
  return { state: current, reload, retry }
}
