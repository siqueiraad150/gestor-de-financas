import { useCallback, useEffect, useState } from 'react'
import { listAccounts } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'
import { listCategories } from '@/features/transactions/api'
import type { Category } from '@/features/transactions/types'
import { listRecurrences } from '@/features/recurrences/api'
import type { Recurrence } from '@/features/recurrences/types'

export interface RecurrencesData {
  recurrences: Recurrence[]
  accounts: Account[]
  categories: Category[]
}

export type RecurrencesState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: RecurrencesData }

async function load(workspaceId: string): Promise<RecurrencesState> {
  const [recurrences, accounts, categories] = await Promise.all([
    listRecurrences(workspaceId),
    listAccounts(workspaceId),
    listCategories(workspaceId),
  ])
  if (!recurrences.ok) return { status: 'error', message: recurrences.message }
  if (!accounts.ok) return { status: 'error', message: accounts.message }
  if (!categories.ok) return { status: 'error', message: categories.message }
  return {
    status: 'ready',
    data: {
      recurrences: recurrences.data,
      accounts: accounts.data,
      categories: categories.data,
    },
  }
}

export function useRecurrences(workspaceId: string) {
  const [state, setState] = useState<RecurrencesState>({ status: 'loading' })
  const [loadedFor, setLoadedFor] = useState(workspaceId)

  useEffect(() => {
    let active = true
    load(workspaceId).then((result) => {
      if (!active) return
      setLoadedFor(workspaceId)
      setState(result)
    })
    return () => {
      active = false
    }
  }, [workspaceId])

  const reload = useCallback(async () => {
    setState(await load(workspaceId))
  }, [workspaceId])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    void reload()
  }, [reload])

  const current: RecurrencesState = loadedFor === workspaceId ? state : { status: 'loading' }
  return { state: current, reload, retry }
}
