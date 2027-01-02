import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { motion } from 'motion/react'
import { ChevronDown, Menu } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import {
  activeNavPath,
  moduleNav,
  settingsNav,
  type ModuleNavItem,
} from '@/features/workspaces/navigation'
import type { Workspace } from '@/features/workspaces/types'

const hrefOf = (workspaceId: string, path: string) =>
  path ? `/app/${workspaceId}/${path}` : `/app/${workspaceId}`

function useActivePath(workspace: Workspace) {
  const { pathname } = useLocation()
  return activeNavPath(workspace.kind, `/app/${workspace.id}`, pathname)
}

const topItem =
  'relative flex h-11 shrink-0 items-center gap-2 px-3 text-sm font-medium transition-colors duration-(--duration-fast) outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-inset'

function Underline() {
  return (
    <motion.span
      layoutId="module-underline"
      aria-hidden="true"
      className="bg-workspace-bright absolute inset-x-2 bottom-0 h-0.5 rounded-full"
      transition={{ type: 'spring', visualDuration: 0.3, bounce: 0.1 }}
    />
  )
}

/**
 * Menu do topo (telas largas): poucos itens, assuntos agrupados em menus suspensos e
 * Configurações à direita. Nunca rola na horizontal; abaixo de `lg` dá lugar ao painel lateral.
 */
export function DesktopModuleNav({ workspace }: { workspace: Workspace }) {
  const active = useActivePath(workspace)
  return (
    <nav aria-label="Módulos" className="-mx-3 -mb-px hidden items-center gap-0.5 lg:flex">
      {moduleNav[workspace.kind].map((entry) => {
        if (entry.kind === 'link') {
          const isActive = active === entry.path
          const Icon = entry.icon
          return (
            <Link
              key={entry.label}
              to={hrefOf(workspace.id, entry.path)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(topItem, isActive ? 'text-white' : 'text-navy-200 hover:text-white')}
            >
              <Icon className="hidden size-4 xl:block" aria-hidden="true" />
              {entry.label}
              {isActive && <Underline />}
            </Link>
          )
        }
        const groupActive = entry.items.some((i) => i.path === active)
        const GroupIcon = entry.icon
        return (
          <DropdownMenu key={entry.label} modal={false}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-current={groupActive ? 'page' : undefined}
                className={cn(
                  topItem,
                  'group data-[state=open]:text-white',
                  groupActive ? 'text-white' : 'text-navy-200 hover:text-white',
                )}
              >
                <GroupIcon className="hidden size-4 xl:block" aria-hidden="true" />
                {entry.label}
                <ChevronDown
                  className="size-3.5 opacity-70 transition-transform duration-(--duration-fast) group-data-[state=open]:rotate-180"
                  aria-hidden="true"
                />
                {groupActive && <Underline />}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={6} className="w-76 p-1.5">
              {entry.items.map((item) => (
                <GroupItem
                  key={item.path}
                  workspaceId={workspace.id}
                  item={item}
                  active={item.path === active}
                />
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      })}
      <SettingsLink workspaceId={workspace.id} active={active === settingsNav.path} />
    </nav>
  )
}

function GroupItem({
  workspaceId,
  item,
  active,
}: {
  workspaceId: string
  item: ModuleNavItem
  active: boolean
}) {
  const Icon = item.icon
  return (
    <DropdownMenuItem asChild className="items-start gap-3 rounded-md px-2.5 py-2">
      <Link to={hrefOf(workspaceId, item.path)} aria-current={active ? 'page' : undefined}>
        <span
          className={cn(
            'mt-0.5 grid size-7 shrink-0 place-items-center rounded-md',
            active ? 'bg-workspace text-white' : 'bg-muted text-foreground/80',
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span className="grid min-w-0 gap-0.5">
          <span className={cn('text-foreground text-sm', active ? 'font-semibold' : 'font-medium')}>
            {item.label}
          </span>
          {item.description && (
            <span className="text-muted-foreground text-xs leading-snug">{item.description}</span>
          )}
        </span>
      </Link>
    </DropdownMenuItem>
  )
}

function SettingsLink({ workspaceId, active }: { workspaceId: string; active: boolean }) {
  const Icon = settingsNav.icon
  return (
    <Link
      to={hrefOf(workspaceId, settingsNav.path)}
      aria-label={settingsNav.label}
      title={settingsNav.label}
      aria-current={active ? 'page' : undefined}
      className={cn(topItem, 'ml-auto', active ? 'text-white' : 'text-navy-200 hover:text-white')}
    >
      <Icon className="size-4" aria-hidden="true" />
      <span className="hidden xl:inline">{settingsNav.label}</span>
      {active && <Underline />}
    </Link>
  )
}

/** Telas menores: botão "Menu" abre um painel com todos os módulos, em seções. */
export function MobileModuleNav({ workspace }: { workspace: Workspace }) {
  const active = useActivePath(workspace)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  const row = (item: ModuleNavItem) => {
    const Icon = item.icon
    const isActive = item.path === active
    return (
      <li key={item.path}>
        <Link
          to={hrefOf(workspace.id, item.path)}
          onClick={close}
          aria-current={isActive ? 'page' : undefined}
          className={cn(
            'focus-visible:ring-ring/50 flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-2',
            isActive
              ? 'bg-workspace/10 text-foreground'
              : 'text-foreground/80 hover:bg-muted hover:text-foreground',
          )}
        >
          <Icon
            className={cn('size-4 shrink-0', isActive ? 'text-workspace' : 'text-muted-foreground')}
            aria-hidden="true"
          />
          {item.label}
          {isActive && (
            <span aria-hidden="true" className="bg-workspace ml-auto size-1.5 rounded-full" />
          )}
        </Link>
      </li>
    )
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 text-white hover:bg-white/10 hover:text-white lg:hidden [&_svg]:size-5"
          aria-label="Abrir menu"
        >
          <Menu aria-hidden="true" />
          <span>Menu</span>
        </Button>
      </SheetTrigger>
      <SheetContent>
        <div className="border-border border-b px-5 pt-5 pb-4">
          <SheetTitle>Menu</SheetTitle>
          <SheetDescription>{workspace.name}</SheetDescription>
        </div>
        <nav aria-label="Menu principal" className="flex-1 overflow-y-auto px-3 py-3">
          <ul className="grid gap-0.5">
            {moduleNav[workspace.kind].map((entry) =>
              entry.kind === 'link' ? (
                row(entry)
              ) : (
                <li key={entry.label} className="border-border my-2 border-y py-2">
                  <p className="text-muted-foreground px-3 pb-1 text-xs font-medium tracking-wide uppercase">
                    {entry.label}
                  </p>
                  <ul className="grid gap-0.5">{entry.items.map(row)}</ul>
                </li>
              ),
            )}
          </ul>
          <ul className="border-border mt-3 grid gap-0.5 border-t pt-3">{row(settingsNav)}</ul>
        </nav>
      </SheetContent>
    </Sheet>
  )
}
