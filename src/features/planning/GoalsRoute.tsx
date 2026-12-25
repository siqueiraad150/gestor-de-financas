import { useState } from 'react'
import { CircleAlert, Plus, RotateCcw } from 'lucide-react'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { todayInTimeZone, yearMonthOf, type IsoDate } from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import { goalPlan, savedBeforeMonth, suggestedDeposit } from '@/features/planning/goals'
import { ContributionDialog } from '@/features/planning/components/ContributionDialog'
import { GoalCard } from '@/features/planning/components/GoalCard'
import { GoalFormDialog } from '@/features/planning/components/GoalFormDialog'
import { GoalStateBadge } from '@/features/planning/components/GoalStateBadge'
import { PlanningTabs } from '@/features/planning/components/PlanningTabs'
import type { Contribution, Goal } from '@/features/planning/types'
import { useGoalActions } from '@/features/planning/useGoalActions'
import { usePlanningData } from '@/features/planning/usePlanningData'

type FormState = { open: false } | { open: true; goal?: Goal }

const isActive = (g: Goal) => !g.completedAt && !g.archivedAt

export function GoalsRoute() {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const { state, reload, retry } = usePlanningData(workspace.id, yearMonthOf(today))
  const [form, setForm] = useState<FormState>({ open: false })
  const [depositing, setDepositing] = useState<Goal | null>(null)
  const change = useGoalActions(reload)

  const data = state.status === 'ready' ? state.data : null
  const active = data?.goals.filter(isActive) ?? []
  const history = data?.goals.filter((g) => !isActive(g)) ?? []
  const planOf = (goal: Goal) => goalPlan(goal, data?.contributions ?? [], today)
  const base = `/app/${workspace.id}/planejamento/metas`

  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title="Planejamento"
        description="Limite de gasto por categoria a cada mês e metas para juntar dinheiro. Cada meta tem um plano mês a mês até o prazo."
        actions={
          active.length > 0 && (
            <Button size="lg" onClick={() => setForm({ open: true })}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Nova meta
            </Button>
          )
        }
      />

      <PlanningTabs workspaceId={workspace.id} />

      <div className="mt-6">
        {state.status === 'loading' && (
          <div role="status" className="grid gap-4">
            <span className="sr-only">Carregando metas…</span>
            <Skeleton className="h-48 rounded-xl" />
          </div>
        )}
        {state.status === 'error' && (
          <div
            role="alert"
            className="border-expense/30 bg-expense-soft flex flex-wrap items-center gap-4 rounded-xl border p-5"
          >
            <CircleAlert className="text-expense size-5" aria-hidden="true" />
            <p className="text-foreground flex-1 text-sm">{state.message}</p>
            <Button variant="outline" onClick={retry}>
              Tentar novamente
            </Button>
          </div>
        )}
        {data && (
          <div className="grid gap-8">
            {active.length === 0 ? (
              <EmptyGoals
                hasHistory={history.length > 0}
                onCreate={() => setForm({ open: true })}
              />
            ) : (
              <ul aria-label="Metas ativas" className="grid gap-4 md:grid-cols-2">
                {active.map((goal) => (
                  <GoalCard
                    key={goal.id}
                    goal={goal}
                    plan={planOf(goal)}
                    planPath={`${base}/${goal.id}`}
                    onDeposit={() => setDepositing(goal)}
                    onEdit={() => setForm({ open: true, goal })}
                    onComplete={() => change(goal, 'complete')}
                    onArchive={() => change(goal, 'archive')}
                  />
                ))}
              </ul>
            )}
            {history.length > 0 && (
              <GoalHistory
                goals={history}
                contributions={data.contributions}
                today={today}
                onReactivate={(goal) => change(goal, 'reactivate')}
              />
            )}
          </div>
        )}
      </div>

      <GoalFormDialog
        open={form.open}
        onOpenChange={(open) => !open && setForm({ open: false })}
        workspaceId={workspace.id}
        today={today}
        goal={form.open ? form.goal : undefined}
        savedBeforeCurrent={
          form.open && form.goal
            ? savedBeforeMonth(form.goal, data?.contributions ?? [], yearMonthOf(today))
            : undefined
        }
        onSaved={reload}
      />
      <ContributionDialog
        goal={depositing}
        onOpenChange={(open) => !open && setDepositing(null)}
        today={today}
        accounts={data?.accounts ?? []}
        suggested={depositing ? suggestedDeposit(planOf(depositing)) : null}
        onSaved={reload}
      />
    </>
  )
}

function GoalHistory({
  goals,
  contributions,
  today,
  onReactivate,
}: {
  goals: Goal[]
  contributions: Contribution[]
  today: IsoDate
  onReactivate: (goal: Goal) => void
}) {
  return (
    <section aria-labelledby="metas-historico">
      <h2 id="metas-historico" className="text-muted-foreground mb-2 text-sm font-medium">
        Concluídas e arquivadas ({goals.length})
      </h2>
      <ul className="border-border bg-card divide-border divide-y rounded-xl border">
        {goals.map((goal) => {
          const plan = goalPlan(goal, contributions, today)
          return (
            <li key={goal.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <span className="min-w-0 flex-1">
                {goal.name}{' '}
                <span className="text-muted-foreground text-sm">
                  · <MoneyValue cents={plan.saved} /> de <MoneyValue cents={goal.target} />
                </span>
              </span>
              <GoalStateBadge state={plan.state} />
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Reativar ${goal.name}`}
                onClick={() => onReactivate(goal)}
              >
                <RotateCcw data-icon="inline-start" aria-hidden="true" />
                Reativar
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function EmptyGoals({ hasHistory, onCreate }: { hasHistory: boolean; onCreate: () => void }) {
  return (
    <section
      aria-labelledby="metas-vazio"
      className="border-border bg-card rounded-xl border p-6 sm:p-10"
    >
      <h2 id="metas-vazio" className="font-display text-3xl leading-tight tracking-tight">
        {hasHistory ? 'Nenhuma meta ativa' : 'Nenhuma meta ainda'}
      </h2>
      <p className="text-muted-foreground mt-3 max-w-lg">
        Diga quanto quer juntar e até quando. O sistema monta um plano mês a mês, e a cada mês você
        registra quanto guardou. Dá para começar do zero ou com um valor que você já tem.
      </p>
      <Button size="lg" className="mt-6" onClick={onCreate}>
        <Plus data-icon="inline-start" aria-hidden="true" />
        Criar meta
      </Button>
    </section>
  )
}
