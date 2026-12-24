import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { cn } from '@/lib/utils'
import { UserMenu } from '@/app/layout/UserMenu'
import { WorkspaceSwitcher } from '@/features/workspaces/components/WorkspaceSwitcher'
import { moduleNav } from '@/features/workspaces/navigation'
import type { Workspace } from '@/features/workspaces/types'

export function AppShell({
  workspace,
  workspaces,
  children,
}: {
  workspace: Workspace
  workspaces: Workspace[]
  children: ReactNode
}) {
  const modules = moduleNav[workspace.kind]

  return (
    <div className="min-h-svh">
      <a
        href="#conteudo"
        className="focus:bg-card sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:px-3 focus:py-2 focus:shadow-md"
      >
        Pular para o conteúdo
      </a>
      <header className="border-border bg-card border-b">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 py-3">
            <p className="text-sm font-semibold tracking-tight">Gestor Financeiro</p>
            <div className="order-last w-full sm:order-none sm:w-auto">
              <WorkspaceSwitcher workspaces={workspaces} currentId={workspace.id} />
            </div>
            <div className="ml-auto">
              <UserMenu />
            </div>
          </div>
          <nav aria-label="Módulos" className="-mb-px flex gap-1 overflow-x-auto">
            {modules.map(({ label, path, icon: Icon }) => (
              <NavLink
                key={label}
                to={path ? `/app/${workspace.id}/${path}` : `/app/${workspace.id}`}
                end
                className={({ isActive }) =>
                  cn(
                    'focus-visible:ring-ring/40 flex h-10 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:ring-3 focus-visible:outline-none',
                    isActive
                      ? 'border-primary text-foreground'
                      : 'text-muted-foreground hover:text-foreground border-transparent',
                  )
                }
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main id="conteudo" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {children}
      </main>
    </div>
  )
}
