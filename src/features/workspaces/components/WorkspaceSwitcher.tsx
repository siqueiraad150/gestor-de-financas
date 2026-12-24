import { NavLink } from 'react-router'
import { motion } from 'motion/react'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Workspace, WorkspaceKind } from '@/features/workspaces/types'
import { WORKSPACE_KINDS, workspaceKindInfo } from '@/features/workspaces/workspaceKinds'

/** Cor de identidade de cada ambiente: clara sobre o azul-marinho, escura sobre a pílula branca. */
const kindDot: Record<WorkspaceKind, { idle: string; active: string }> = {
  personal: { idle: 'bg-green-300', active: 'bg-green-600' },
  mei: { idle: 'bg-ocean-300', active: 'bg-ocean-600' },
}

/**
 * Seletor de ambiente sempre visível na navegação principal (sobre o cabeçalho escuro).
 * Cada opção é um link: o ambiente faz parte da URL e nunca é misturado com o outro.
 * A pílula branca desliza até o ambiente ativo (Motion `layoutId`; transitions.dev "Tabs sliding").
 */
export function WorkspaceSwitcher({
  workspaces,
  currentId,
}: {
  workspaces: Workspace[]
  currentId: string
}) {
  const missingKinds = WORKSPACE_KINDS.filter((kind) => !workspaces.some((w) => w.kind === kind))

  return (
    <nav aria-label="Ambiente" className="flex items-center gap-2">
      <ul className="flex flex-1 rounded-lg bg-white/[0.07] p-1 ring-1 ring-white/10 sm:flex-none">
        {workspaces.map((workspace) => {
          const { icon: Icon, label } = workspaceKindInfo[workspace.kind]
          const active = workspace.id === currentId
          return (
            <li key={workspace.id} className="relative flex-1 sm:flex-none">
              {active && (
                <motion.span
                  layoutId="workspace-pill"
                  aria-hidden="true"
                  className="absolute inset-0 rounded-md bg-white shadow-sm"
                  transition={{ type: 'spring', visualDuration: 0.3, bounce: 0.15 }}
                />
              )}
              <NavLink
                to={`/app/${workspace.id}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex h-8 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none',
                  active ? 'text-navy-900' : 'text-navy-100 hover:text-white',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-1.5 rounded-full',
                    active ? kindDot[workspace.kind].active : kindDot[workspace.kind].idle,
                  )}
                />
                <Icon className="size-4" aria-hidden="true" />
                <span>{label}</span>
                {workspace.name !== workspaceKindInfo[workspace.kind].defaultName && (
                  <span className="sr-only">({workspace.name})</span>
                )}
              </NavLink>
            </li>
          )
        })}
      </ul>
      {missingKinds.length > 0 && (
        <NavLink
          to="/app/ambientes/novo"
          className="text-navy-100 flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors duration-(--duration-fast) hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>Ativar {workspaceKindInfo[missingKinds[0]].label}</span>
        </NavLink>
      )}
    </nav>
  )
}
