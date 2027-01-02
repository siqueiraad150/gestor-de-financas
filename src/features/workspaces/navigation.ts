import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarCheck,
  CalendarClock,
  FileSpreadsheet,
  Gauge,
  ReceiptText,
  Users,
  ChartColumn,
  CreditCard,
  FileText,
  LayoutDashboard,
  Landmark,
  Settings,
  Target,
  type LucideIcon,
} from 'lucide-react'
import type { WorkspaceKind } from '@/features/workspaces/types'

export interface ModuleNavItem {
  label: string
  /** Caminho relativo a /app/:workspaceId ('' = página inicial do ambiente). */
  path: string
  icon: LucideIcon
}

/** Nomes de módulos que mudam conforme o ambiente (CLAUDE.md §4). */
export const moduleLabels: Record<WorkspaceKind, { accounts: string }> = {
  personal: { accounts: 'Contas e carteiras' },
  mei: { accounts: 'Contas e caixas' },
}

/** Módulos por ambiente (CLAUDE.md §4). Só entra aqui o que está implementado: sem links quebrados. */
export const moduleNav: Record<WorkspaceKind, ModuleNavItem[]> = {
  personal: [
    { label: 'Visão geral', path: '', icon: LayoutDashboard },
    { label: 'Movimentações', path: 'movimentacoes', icon: ArrowLeftRight },
    { label: 'Contas a pagar', path: 'contas-a-pagar', icon: CalendarClock },
    { label: moduleLabels.personal.accounts, path: 'contas', icon: Landmark },
    // Só no Pessoal por ora (CLAUDE.md §4); o banco já aceita cartão no MEI.
    { label: 'Cartões', path: 'cartoes', icon: CreditCard },
    { label: 'Planejamento', path: 'planejamento', icon: Target },
    { label: 'Documentos', path: 'documentos', icon: FileText },
    { label: 'Relatórios', path: 'relatorios', icon: ChartColumn },
    { label: 'Configurações', path: 'configuracoes', icon: Settings },
  ],
  mei: [
    { label: 'Visão geral', path: '', icon: LayoutDashboard },
    { label: 'Movimentações', path: 'movimentacoes', icon: ArrowLeftRight },
    { label: 'Recebimentos', path: 'recebimentos', icon: ArrowDownLeft },
    { label: 'Despesas', path: 'despesas', icon: ArrowUpRight },
    { label: 'Contas a pagar', path: 'contas-a-pagar', icon: CalendarClock },
    { label: 'Clientes', path: 'clientes', icon: Users },
    { label: moduleLabels.mei.accounts, path: 'contas', icon: Landmark },
    { label: 'Notas fiscais', path: 'notas-fiscais', icon: ReceiptText },
    { label: 'Faturamento', path: 'faturamento', icon: Gauge },
    { label: 'Obrigações', path: 'obrigacoes', icon: CalendarCheck },
    { label: 'Relatórios fiscais', path: 'relatorios', icon: FileSpreadsheet },
    { label: 'Configurações', path: 'configuracoes', icon: Settings },
  ],
}
