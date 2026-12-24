import type { ReactNode } from 'react'
import { Spinner } from '@/components/ui/spinner'

/** Estado de tela inteira: carregamento ou erro com ação de recuperação. */
export function PageLoading({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className="grid min-h-svh place-items-center" role="status" aria-live="polite">
      <div className="text-muted-foreground flex items-center gap-3">
        <Spinner aria-hidden="true" className="size-5" />
        <span>{label}</span>
      </div>
    </div>
  )
}

export function PageError({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="grid min-h-svh place-items-center px-4">
      <div role="alert" className="max-w-md text-center">
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="text-muted-foreground mt-2">{description}</p>
        {action && <div className="mt-6 flex justify-center">{action}</div>}
      </div>
    </div>
  )
}
