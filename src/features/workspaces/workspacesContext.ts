import { createContext } from 'react'
import type { Workspace } from '@/features/workspaces/types'

export type WorkspacesState =
  | { status: 'loading'; workspaces: []; refresh: () => Promise<void> }
  | { status: 'error'; message: string; workspaces: []; refresh: () => Promise<void> }
  | { status: 'ready'; workspaces: Workspace[]; refresh: () => Promise<void> }

export const WorkspacesContext = createContext<WorkspacesState | null>(null)
