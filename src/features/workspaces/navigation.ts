import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarCheck,
  CalendarClock,
  ChartColumn,
  CreditCard,
  FileSpreadsheet,
  FileText,
  FileUp,
  Gauge,
  Landmark,
  LayoutDashboard,
  List,
  ReceiptText,
  Repeat,
  Settings,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { WorkspaceKind } from '@/features/workspaces/types'

export interface ModuleNavItem {
  label: string
  /** Caminho relativo a /app/:workspaceId ('' = página inicial do ambiente). */
  path: string
  icon: LucideIcon
  /** Uma linha de contexto (aparece nos menus agrupados). */
  description?: string
}

export interface ModuleNavGroup {
  label: string
  icon: LucideIcon
  items: ModuleNavItem[]
}

export type ModuleNavEntry =
  ({ kind: 'link' } & ModuleNavItem) | ({ kind: 'group' } & ModuleNavGroup)

/** Nomes de módulos que mudam conforme o ambiente (CLAUDE.md §4). */
export const moduleLabels: Record<WorkspaceKind, { accounts: string }> = {
  personal: { accounts: 'Contas e carteiras' },
  mei: { accounts: 'Contas e caixas' },
}

const link = (item: ModuleNavItem): ModuleNavEntry => ({ kind: 'link', ...item })

const overview = link({ label: 'Visão geral', path: '', icon: LayoutDashboard })

/** Configurações fica à direita, separada dos módulos do dia a dia. */
export const settingsNav: ModuleNavItem = {
  label: 'Configurações',
  path: 'configuracoes',
  icon: Settings,
}

const movements = (extra: ModuleNavItem[]): ModuleNavEntry => ({
  kind: 'group',
  label: 'Movimentações',
  icon: ArrowLeftRight,
  items: [
    {
      label: 'Todas as movimentações',
      path: 'movimentacoes',
      icon: List,
      description: 'Entradas, saídas e transferências do mês',
    },
    ...extra,
    {
      label: 'Contas a pagar',
      path: 'contas-a-pagar',
      icon: CalendarClock,
      description: 'Pendências por vencimento',
    },
    {
      label: 'Recorrências',
      path: 'movimentacoes/recorrencias',
      icon: Repeat,
      description: 'Contas fixas que se repetem',
    },
    {
      label: 'Importar extrato',
      path: 'movimentacoes/importar',
      icon: FileUp,
      description: 'OFX ou CSV do banco, com conferência',
    },
  ],
})

/**
 * Módulos por ambiente (CLAUDE.md §4). Poucos itens no topo — nada de menu com rolagem:
 * o que é do mesmo assunto fica agrupado. Só entra aqui o que está implementado.
 */
export const moduleNav: Record<WorkspaceKind, ModuleNavEntry[]> = {
  personal: [
    overview,
    movements([]),
    link({ label: moduleLabels.personal.accounts, path: 'contas', icon: Landmark }),
    // Só no Pessoal por ora (CLAUDE.md §4); o banco já aceita cartão no MEI.
    link({ label: 'Cartões', path: 'cartoes', icon: CreditCard }),
    link({ label: 'Planejamento', path: 'planejamento', icon: Target }),
    link({ label: 'Documentos', path: 'documentos', icon: FileText }),
    link({ label: 'Relatórios', path: 'relatorios', icon: ChartColumn }),
  ],
  mei: [
    overview,
    movements([
      {
        label: 'Recebimentos',
        path: 'recebimentos',
        icon: ArrowDownLeft,
        description: 'Entradas e o que é faturamento',
      },
      {
        label: 'Despesas',
        path: 'despesas',
        icon: ArrowUpRight,
        description: 'Saídas do negócio',
      },
    ]),
    link({ label: 'Clientes', path: 'clientes', icon: Users }),
    link({ label: moduleLabels.mei.accounts, path: 'contas', icon: Landmark }),
    {
      kind: 'group',
      label: 'Fiscal',
      icon: ReceiptText,
      items: [
        {
          label: 'Notas fiscais',
          path: 'notas-fiscais',
          icon: ReceiptText,
          description: 'Controle das notas emitidas',
        },
        {
          label: 'Faturamento',
          path: 'faturamento',
          icon: Gauge,
          description: 'Receita bruta e limite anual',
        },
        {
          label: 'Obrigações',
          path: 'obrigacoes',
          icon: CalendarCheck,
          description: 'DAS, DASN-SIMEI e lembretes',
        },
        {
          label: 'Relatórios fiscais',
          path: 'relatorios',
          icon: FileSpreadsheet,
          description: 'Receitas brutas do mês e do ano',
        },
      ],
    },
  ],
}

/** Todos os destinos de um ambiente (módulos, itens de grupos e Configurações). */
export function allNavItems(kind: WorkspaceKind): ModuleNavItem[] {
  return [...moduleNav[kind].flatMap((e) => (e.kind === 'group' ? e.items : [e])), settingsNav]
}

/**
 * Item ativo para o caminho atual: o de caminho mais específico que casa por segmento
 * (assim "contas" não acende em "contas-a-pagar", e "Recorrências" vence "Todas").
 */
export function activeNavPath(kind: WorkspaceKind, base: string, pathname: string): string | null {
  const matches = allNavItems(kind).filter(({ path }) => {
    if (path === '') return pathname === base || pathname === `${base}/`
    const full = `${base}/${path}`
    return pathname === full || pathname.startsWith(`${full}/`)
  })
  if (matches.length === 0) return null
  return matches.sort((a, b) => b.path.length - a.path.length)[0].path
}
