import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Cabeçalho de página: contexto (ambiente) → título em serifa → descrição → ação principal.
 * O ponto colorido repete a cor de identidade do ambiente atual.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow: ReactNode
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-x-6 gap-y-4', className)}>
      <div className="min-w-0">
        <p className="text-muted-foreground flex items-center gap-2 text-sm font-medium">
          <span aria-hidden="true" className="bg-workspace size-2 rounded-full" />
          {eyebrow}
        </p>
        <h1 className="font-display mt-2 text-4xl leading-[1.05] tracking-tight text-balance sm:text-5xl">
          {title}
        </h1>
        {description && (
          <p className="text-muted-foreground mt-3 max-w-prose text-pretty">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  )
}
