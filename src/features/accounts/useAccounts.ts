import { useCallback, useEffect, useState } from 'react'
import { listAccounts } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'

export type AccountsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; accounts: Account[] }

/** Contas do ambiente com saldos; `reload` busca de novo após criar/editar/arquivar. */
export function useAccounts(workspaceId: string) {
  const [state, setState] = useState<AccountsState>({ status: 'loading' })
  // Ambiente da última carga: ao trocar de ambiente, volta a "carregando" sem setState no efeito.
  const [loadedFor, setLoadedFor] = useState(workspaceId)

  const reload = useCallback(async () => {
    const result = await listAccounts(workspaceId)
    setState(
      result.ok
        ? { status: 'ready', accounts: result.data }
        : { status: 'error', message: result.message },
    )
  }, [workspaceId])

  useEffect(() => {
    let active = true
    listAccounts(workspaceId).then((result) => {
      if (!active) return
      setLoadedFor(workspaceId)
      setState(
        result.ok
          ? { status: 'ready', accounts: result.data }
          : { status: 'error', message: result.message },
      )
    })
    return () => {
      active = false
    }
  }, [workspaceId])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    void reload()
  }, [reload])

  const current: AccountsState = loadedFor === workspaceId ? state : { status: 'loading' }
  return { state: current, reload, retry }
}
