import { Briefcase, UserRound, type LucideIcon } from 'lucide-react'
import type { Workspace, WorkspaceKind } from '@/features/workspaces/types'

export interface WorkspaceKindInfo {
  label: string
  defaultName: string
  description: string
  icon: LucideIcon
}

/** Ordem de exibição: Pessoal primeiro, depois MEI. */
export const WORKSPACE_KINDS: WorkspaceKind[] = ['personal', 'mei']

export const workspaceKindInfo: Record<WorkspaceKind, WorkspaceKindInfo> = {
  personal: {
    label: 'Pessoal',
    defaultName: 'Pessoal',
    description: 'Contas, cartões, despesas da casa, metas e planejamento da pessoa física.',
    icon: UserRound,
  },
  mei: {
    label: 'MEI',
    defaultName: 'MEI',
    description:
      'Recebimentos, despesas e documentos do seu MEI, separados das finanças pessoais. Não substitui contador nem emissor oficial de notas.',
    icon: Briefcase,
  },
}

export function sortWorkspaces(workspaces: Workspace[]): Workspace[] {
  return [...workspaces].sort(
    (a, b) => WORKSPACE_KINDS.indexOf(a.kind) - WORKSPACE_KINDS.indexOf(b.kind),
  )
}
