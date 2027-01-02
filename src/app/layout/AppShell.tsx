import { useEffect, type ReactNode } from 'react'
import { Brand } from '@/components/shared/BrandMark'
import { UserMenu } from '@/app/layout/UserMenu'
import { WorkspaceSwitcher } from '@/features/workspaces/components/WorkspaceSwitcher'
import { DesktopModuleNav, MobileModuleNav } from '@/app/layout/ModuleNav'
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
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3 sm:gap-x-6">
            <MobileModuleNav workspace={workspace} />
            <Brand />
            <div className="order-last w-full sm:order-none sm:w-auto">
              <WorkspaceSwitcher workspaces={workspaces} currentId={workspace.id} />
            </div>
            <div className="ml-auto">
              <UserMenu />
            </div>
          </div>
          <DesktopModuleNav workspace={workspace} />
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
