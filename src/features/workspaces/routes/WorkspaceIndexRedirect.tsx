import { Navigate } from 'react-router'
import { useAuth } from '@/features/auth/useAuth'
import { getLastWorkspaceId } from '@/features/workspaces/lastWorkspace'
import { useWorkspaces } from '@/features/workspaces/useWorkspaces'

/** /app → último ambiente usado, o primeiro disponível ou o primeiro acesso. */
export function WorkspaceIndexRedirect() {
  const auth = useAuth()
  const { workspaces } = useWorkspaces()

  if (workspaces.length === 0) return <Navigate to="/app/ambientes/novo" replace />

  const lastId = auth.status === 'signedIn' ? getLastWorkspaceId(auth.user.id) : null
  const target = workspaces.find((w) => w.id === lastId) ?? workspaces[0]
  return <Navigate to={`/app/${target.id}`} replace />
}
