import { NavLink } from 'react-router'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Workspace } from '@/features/workspaces/types'
import { WORKSPACE_KINDS, workspaceKindInfo } from '@/features/workspaces/workspaceKinds'

/**
 * Seletor de ambiente sempre visível na navegação principal.
 * Cada opção é um link: o ambiente faz parte da URL e nunca é misturado com o outro.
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
      <ul className="bg-muted flex flex-1 rounded-lg p-1 sm:flex-none">
        {workspaces.map((workspace) => {
          const { icon: Icon, label } = workspaceKindInfo[workspace.kind]
          const active = workspace.id === currentId
          return (
            <li key={workspace.id} className="flex-1 sm:flex-none">
              <NavLink
                to={`/app/${workspace.id}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'focus-visible:ring-ring/40 flex h-8 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-[background-color,color,box-shadow] duration-(--duration-fast) ease-(--ease-out-quick) focus-visible:ring-3 focus-visible:outline-none',
                  active
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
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
          className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/40 flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:ring-3 focus-visible:outline-none"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>Ativar {workspaceKindInfo[missingKinds[0]].label}</span>
        </NavLink>
      )}
    </nav>
  )
}
