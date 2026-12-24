import { useEffect } from 'react'
import { Navigate, Outlet, useParams } from 'react-router'
import { AppShell } from '@/app/layout/AppShell'
import { useAuth } from '@/features/auth/useAuth'
import type { CurrentWorkspaceContext } from '@/features/workspaces/currentWorkspace'
import { setLastWorkspaceId } from '@/features/workspaces/lastWorkspace'
import { useWorkspaces } from '@/features/workspaces/useWorkspaces'

/**
 * /app/:workspaceId — só abre ambientes da lista do usuário (que já vem filtrada pelo RLS).
 * ID desconhecido ou de outra pessoa → volta para /app.
 */
export function WorkspaceLayout() {
  const { workspaceId } = useParams()
  const auth = useAuth()
  const { workspaces } = useWorkspaces()
  const workspace = workspaces.find((w) => w.id === workspaceId)
  const userId = auth.status === 'signedIn' ? auth.user.id : null

  useEffect(() => {
    if (workspace && userId) setLastWorkspaceId(userId, workspace.id)
  }, [workspace, userId])

  if (!workspace) return <Navigate to="/app" replace />

  return (
    <AppShell workspace={workspace} workspaces={workspaces}>
      <Outlet context={{ workspace } satisfies CurrentWorkspaceContext} />
    </AppShell>
  )
}
