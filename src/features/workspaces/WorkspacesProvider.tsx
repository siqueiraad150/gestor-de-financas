import { useCallback, useEffect, useMemo, useState } from 'react'
import { Outlet } from 'react-router'
import { Button } from '@/components/ui/button'
import { PageError, PageLoading } from '@/components/shared/PageStatus'
import { listWorkspaces } from '@/features/workspaces/api'
import type { Workspace } from '@/features/workspaces/types'
import { WorkspacesContext, type WorkspacesState } from '@/features/workspaces/workspacesContext'

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; workspaces: Workspace[] }

/** Carrega os ambientes do usuário logado e os disponibiliza para as rotas do app. */
export function WorkspacesProvider() {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' })

  const refresh = useCallback(async () => {
    const result = await listWorkspaces()
    setLoad(
      result.ok
        ? { status: 'ready', workspaces: result.data }
        : { status: 'error', message: result.message },
    )
  }, [])

  // Carga inicial; ignora a resposta se o componente sair da tela antes (evita estado obsoleto).
  useEffect(() => {
    let active = true
    listWorkspaces().then((result) => {
      if (!active) return
      setLoad(
        result.ok
          ? { status: 'ready', workspaces: result.data }
          : { status: 'error', message: result.message },
      )
    })
    return () => {
      active = false
    }
  }, [])

  const value = useMemo<WorkspacesState>(() => {
    if (load.status === 'ready') return { status: 'ready', workspaces: load.workspaces, refresh }
    if (load.status === 'error')
      return { status: 'error', message: load.message, workspaces: [], refresh }
    return { status: 'loading', workspaces: [], refresh }
  }, [load, refresh])

  if (load.status === 'loading') return <PageLoading label="Carregando ambientes…" />
  if (load.status === 'error') {
    return (
      <PageError
        title="Não foi possível carregar"
        description={load.message}
        action={
          <Button
            onClick={() => {
              setLoad({ status: 'loading' })
              void refresh()
            }}
          >
            Tentar novamente
          </Button>
        }
      />
    )
  }

  return (
    <WorkspacesContext.Provider value={value}>
      <Outlet />
    </WorkspacesContext.Provider>
  )
}
