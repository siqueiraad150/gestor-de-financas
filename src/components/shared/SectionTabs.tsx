import { NavLink } from 'react-router'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SectionTab {
  to: string
  label: string
  icon: LucideIcon
}

/** Subnavegação de um módulo (abas que são rotas). */
export function SectionTabs({ label, tabs }: { label: string; tabs: SectionTab[] }) {
  return (
    <nav aria-label={label} className="border-border mt-6 flex gap-1 border-b">
      {tabs.map(({ to, label: tabLabel, icon: Icon }) => (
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
          {tabLabel}
        </NavLink>
      ))}
    </nav>
  )
}
