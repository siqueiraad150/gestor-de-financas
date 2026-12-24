import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Brand } from '@/components/shared/BrandMark'
import { UserMenu } from '@/app/layout/UserMenu'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { createWorkspace } from '@/features/workspaces/api'
import type { WorkspaceKind } from '@/features/workspaces/types'

/** Cor de identidade de cada ambiente nos cartões de escolha. */
const kindStyles: Record<WorkspaceKind, { chip: string; checked: string; box: string }> = {
  personal: {
    chip: 'bg-green-50 text-green-700',
    checked: 'border-green-600 ring-1 ring-green-600',
    box: 'border-green-600 bg-green-600',
  },
  mei: {
    chip: 'bg-ocean-50 text-ocean-600',
    checked: 'border-ocean-600 ring-1 ring-ocean-600',
    box: 'border-ocean-600 bg-ocean-600',
  },
}
import { useWorkspaces } from '@/features/workspaces/useWorkspaces'
import { WORKSPACE_KINDS, workspaceKindInfo } from '@/features/workspaces/workspaceKinds'

/**
 * Primeiro acesso e ativação posterior de ambientes.
 * Ambientes já ativos aparecem marcados e bloqueados.
 */
export function OnboardingRoute() {
  const navigate = useNavigate()
  const { workspaces, refresh } = useWorkspaces()
  const activeKinds = new Set(workspaces.map((w) => w.kind))
  const availableKinds = WORKSPACE_KINDS.filter((kind) => !activeKinds.has(kind))
  const isFirstAccess = workspaces.length === 0

  const [selected, setSelected] = useState<Set<WorkspaceKind>>(
    () => new Set(isFirstAccess ? [] : availableKinds),
  )
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function toggle(kind: WorkspaceKind) {
    setError(null)
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(kind)) next.delete(kind)
      else next.add(kind)
      return next
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const kinds = WORKSPACE_KINDS.filter((kind) => selected.has(kind) && !activeKinds.has(kind))
    if (kinds.length === 0) {
      setError('Selecione pelo menos um ambiente para continuar.')
      return
    }

    setSubmitting(true)
    setError(null)
    let firstCreatedId: string | null = null
    for (const kind of kinds) {
      const result = await createWorkspace(kind, workspaceKindInfo[kind].defaultName)
      if (!result.ok) {
        setError(result.message)
        break
      }
      firstCreatedId ??= result.data.id
    }
    await refresh()
    setSubmitting(false)

    if (firstCreatedId) {
      toast.success(kinds.length > 1 ? 'Ambientes ativados' : 'Ambiente ativado')
      navigate(`/app/${firstCreatedId}`, { replace: true })
    }
  }

  if (availableKinds.length === 0) {
    return (
      <OnboardingFrame>
        <h1 className="font-display text-4xl leading-tight tracking-tight sm:text-5xl">
          Seus ambientes já estão ativos
        </h1>
        <p className="text-muted-foreground mt-2">Você já usa os ambientes Pessoal e MEI.</p>
        <Button asChild className="mt-6">
          <Link to="/app">Ir para meus ambientes</Link>
        </Button>
      </OnboardingFrame>
    )
  }

  return (
    <OnboardingFrame>
      <h1 className="font-display text-4xl leading-tight tracking-tight sm:text-5xl">
        {isFirstAccess ? 'Quais ambientes você quer usar?' : 'Ativar ambiente'}
      </h1>
      <p className="text-muted-foreground mt-2">
        Cada ambiente tem saldos, categorias e relatórios próprios. Você pode ativar o outro depois.
      </p>

      <form onSubmit={handleSubmit} className="mt-8" noValidate>
        <fieldset>
          <legend className="sr-only">Ambientes</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {WORKSPACE_KINDS.map((kind) => {
              const { icon: Icon, label, description } = workspaceKindInfo[kind]
              const active = activeKinds.has(kind)
              const checked = active || selected.has(kind)
              return (
                <label
                  key={kind}
                  className={cn(
                    'bg-card has-focus-visible:ring-ring/40 relative flex cursor-pointer flex-col gap-3 rounded-lg border p-4 transition-[border-color,box-shadow] duration-(--duration-fast) has-focus-visible:ring-3',
                    checked
                      ? cn(kindStyles[kind].checked, 'shadow-sm')
                      : 'border-border hover:border-input/60',
                    active && 'cursor-default opacity-75',
                  )}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={checked}
                    disabled={active || submitting}
                    onChange={() => toggle(kind)}
                    aria-describedby={`kind-${kind}-description`}
                  />
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'grid size-10 place-items-center rounded-lg',
                        kindStyles[kind].chip,
                      )}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    {active ? (
                      <Badge variant="secondary">Ativo</Badge>
                    ) : (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'grid size-5 place-items-center rounded border transition-colors duration-(--duration-fast)',
                          checked ? cn(kindStyles[kind].box, 'text-white') : 'border-input bg-card',
                        )}
                      >
                        {checked && <Check className="size-3.5" strokeWidth={3} />}
                      </span>
                    )}
                  </div>
                  <div>
                    <p className="font-semibold">{label}</p>
                    <p
                      id={`kind-${kind}-description`}
                      className="text-muted-foreground mt-1 text-sm"
                    >
                      {description}
                    </p>
                  </div>
                </label>
              )
            })}
          </div>
        </fieldset>

        <div className="mt-6 space-y-4">
          <FormAlert message={error} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
            {!isFirstAccess && (
              <Button variant="ghost" asChild>
                <Link to="/app">Cancelar</Link>
              </Button>
            )}
            <Button
              type="submit"
              size="lg"
              disabled={submitting}
              aria-busy={submitting}
              className="sm:ml-auto"
            >
              {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
              {submitting ? 'Ativando…' : 'Continuar'}
            </Button>
          </div>
        </div>
      </form>
    </OnboardingFrame>
  )
}

function OnboardingFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh">
      <header className="bg-navy-900 relative isolate text-white">
        <div aria-hidden="true" className="bg-dots pointer-events-none absolute inset-0 -z-10" />
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
          <Brand />
          <UserMenu />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">{children}</main>
    </div>
  )
}
