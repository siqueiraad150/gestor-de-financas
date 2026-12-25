import { useCallback, useEffect, useState } from 'react'
import { listCategories } from '@/features/transactions/api'
import type { Category } from '@/features/transactions/types'

export type CategoriesState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; categories: Category[] }

async function load(workspaceId: string): Promise<CategoriesState> {
  const result = await listCategories(workspaceId)
  return result.ok
    ? { status: 'ready', categories: result.data }
    : { status: 'error', message: result.message }
}

export function useCategories(workspaceId: string) {
  const [state, setState] = useState<CategoriesState>({ status: 'loading' })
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

  return {
    state: loadedFor === workspaceId ? state : ({ status: 'loading' } as const),
    reload,
    retry,
  }
}
