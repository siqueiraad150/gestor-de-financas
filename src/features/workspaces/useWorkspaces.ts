import { useContext } from 'react'
import { WorkspacesContext, type WorkspacesState } from '@/features/workspaces/workspacesContext'

export function useWorkspaces(): WorkspacesState {
  const value = useContext(WorkspacesContext)
  if (!value) throw new Error('useWorkspaces precisa estar dentro de <WorkspacesProvider>.')
  return value
}
