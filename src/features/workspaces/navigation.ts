import { LayoutDashboard, type LucideIcon } from 'lucide-react'
import type { WorkspaceKind } from '@/features/workspaces/types'

export interface ModuleNavItem {
  label: string
  /** Caminho relativo a /app/:workspaceId ('' = página inicial do ambiente). */
  path: string
  icon: LucideIcon
}

/**
 * Módulos por ambiente. Lista SOMENTE o que já está implementado (CLAUDE.md: sem links quebrados).
 * Novos módulos (Movimentações, Contas a pagar, Recebimentos etc.) entram aqui quando prontos.
 */
export const moduleNav: Record<WorkspaceKind, ModuleNavItem[]> = {
  personal: [{ label: 'Visão geral', path: '', icon: LayoutDashboard }],
  mei: [{ label: 'Visão geral', path: '', icon: LayoutDashboard }],
}
