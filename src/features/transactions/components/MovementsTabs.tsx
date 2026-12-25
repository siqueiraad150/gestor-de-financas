import { NavLink } from 'react-router'
import { List, Repeat } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Subnavegação de Movimentações: lançamentos do mês e recorrências (mesmo módulo). */
export function MovementsTabs({ workspaceId }: { workspaceId: string }) {
  const base = `/app/${workspaceId}/movimentacoes`
  const tabs = [
    { to: base, label: 'Lançamentos', icon: List },
    { to: `${base}/recorrencias`, label: 'Recorrências', icon: Repeat },
  ]
  return (
    <nav aria-label="Seções de movimentações" className="border-border mt-6 flex gap-1 border-b">
      {tabs.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            cn(
              'focus-visible:ring-ring/50 -mb-px flex h-10 items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:outline-none',
              isActive
                ? 'border-workspace text-foreground'
                : 'text-muted-foreground hover:text-foreground border-transparent',
            )
          }
        >
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
