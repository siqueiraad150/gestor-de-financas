import { useEffect, type ReactNode } from 'react'
import { NavLink } from 'react-router'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'
import { Brand } from '@/components/shared/BrandMark'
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

  // Diálogos e menus são renderizados no <body> (portais): a cor do ambiente também vale para eles.
  useEffect(() => {
    const root = document.documentElement
    root.dataset.workspace = workspace.kind
    return () => {
      delete root.dataset.workspace
    }
  }, [workspace.kind])

  return (
    // data-workspace troca a cor de identidade (verde no Pessoal, oceano no MEI) em toda a tela.
    <div className="min-h-svh" data-workspace={workspace.kind}>
      <a
        href="#conteudo"
        className="focus:bg-card sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:px-3 focus:py-2 focus:shadow-md"
      >
        Pular para o conteúdo
      </a>
      <header className="bg-navy-900 relative isolate text-white print:hidden">
        <div aria-hidden="true" className="bg-dots pointer-events-none absolute inset-0 -z-10" />
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 py-3">
            <Brand />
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
                // Início do ambiente só fica ativo nele mesmo; módulos ficam ativos nas subpáginas.
                end={path === ''}
                className={({ isActive }) =>
                  cn(
                    'relative flex h-11 shrink-0 items-center gap-2 px-3 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none focus-visible:ring-inset',
                    isActive ? 'text-white' : 'text-navy-200 hover:text-white',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="size-4" aria-hidden="true" />
                    {label}
                    {isActive && (
                      <motion.span
                        layoutId="module-underline"
                        aria-hidden="true"
                        className="bg-workspace-bright absolute inset-x-2 bottom-0 h-0.5 rounded-full"
                        transition={{ type: 'spring', visualDuration: 0.3, bounce: 0.1 }}
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main
        id="conteudo"
        className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 print:max-w-none print:p-0"
      >
        {children}
      </main>
    </div>
  )
}
