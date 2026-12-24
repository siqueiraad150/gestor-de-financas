import { useOutletContext } from 'react-router'
import type { Workspace } from '@/features/workspaces/types'

export interface CurrentWorkspaceContext {
  workspace: Workspace
}

/** Ambiente aberto na rota /app/:workspaceId (já validado contra a lista do usuário). */
export function useCurrentWorkspace(): Workspace {
  return useOutletContext<CurrentWorkspaceContext>().workspace
}
