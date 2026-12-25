import { useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  ArrowLeft,
  ArrowLeftRight,
  CircleAlert,
  CircleCheck,
  MoreHorizontal,
  Pencil,
  PiggyBank,
  RotateCcw,
  Undo2,
  Archive,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { addCents } from '@/lib/finance/money'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateBR, formatYearMonthBR, todayInTimeZone, yearMonthOf } from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import { cancelContribution } from '@/features/planning/api'
import {
  goalPlan,
  savedBeforeMonth,
  suggestedDeposit,
  type GoalPlan,
} from '@/features/planning/goals'
import { ContributionDialog } from '@/features/planning/components/ContributionDialog'
import { GoalFormDialog } from '@/features/planning/components/GoalFormDialog'
import { GoalStateBadge } from '@/features/planning/components/GoalStateBadge'
import { MonthStatusBadge } from '@/features/planning/components/MonthStatusBadge'
import type { Contribution, Goal } from '@/features/planning/types'
import { useGoalActions } from '@/features/planning/useGoalActions'
import { usePlanningData } from '@/features/planning/usePlanningData'

/** Plano mês a mês de uma meta e seus depósitos. */
export function GoalRoute() {
  const workspace = useCurrentWorkspace()
  const { goalId } = useParams()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const { state, reload, retry } = usePlanningData(workspace.id, yearMonthOf(today))
  const [editing, setEditing] = useState(false)
  const [depositing, setDepositing] = useState(false)
  const [undoing, setUndoing] = useState<Contribution | null>(null)
  const change = useGoalActions(reload)
  const backPath = `/app/${workspace.id}/planejamento/metas`

  const data = state.status === 'ready' ? state.data : null
  const goal = data?.goals.find((g) => g.id === goalId) ?? null
  const plan = goal && data ? goalPlan(goal, data.contributions, today) : null
  const contributions =
    goal && data
      ? data.contributions
          .filter((c) => c.goalId === goal.id)
          .sort((a, b) => (a.on < b.on ? 1 : -1))
      : []
  const isActive = goal && !goal.completedAt && !goal.archivedAt

  return (
    <>
      <Link
        to={backPath}
        className="text-muted-foreground hover:text-foreground mb-4 inline-flex items-center gap-1.5 text-sm font-medium"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Metas
      </Link>

      {state.status === 'loading' && (
        <div role="status" className="grid gap-4">
          <span className="sr-only">Carregando meta…</span>
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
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
      {data && !goal && (
        <div className="border-border bg-card rounded-xl border p-6">
          <h1 className="font-display text-3xl">Meta não encontrada</h1>
          <p className="text-muted-foreground mt-2">Ela pode ter sido removida deste ambiente.</p>
        </div>
      )}

      {goal && plan && data && (
        <>
          <PageHeader
            eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label} · Meta`}
            title={goal.name}
            description={
              <>
                <MoneyValue cents={goal.target} /> até {formatYearMonthBR(goal.targetMonth)}
                {goal.initial > 0 && (
                  <>
                    {' '}
                    · começou com <MoneyValue cents={goal.initial} />
                  </>
                )}
              </>
            }
            actions={
              <>
                {isActive && (
                  <Button size="lg" onClick={() => setDepositing(true)}>
                    <PiggyBank data-icon="inline-start" aria-hidden="true" />
                    Guardar
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="icon-lg" aria-label="Mais ações da meta">
                      <MoreHorizontal aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {isActive ? (
                      <>
                        <DropdownMenuItem onSelect={() => setEditing(true)}>
                          <Pencil aria-hidden="true" />
                          Editar meta
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => change(goal, 'complete')}>
                          <CircleCheck aria-hidden="true" />
                          Concluir meta
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => change(goal, 'archive')}>
                          <Archive aria-hidden="true" />
                          Arquivar meta
                        </DropdownMenuItem>
                      </>
                    ) : (
                      <DropdownMenuItem onSelect={() => change(goal, 'reactivate')}>
                        <RotateCcw aria-hidden="true" />
                        Reativar meta
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            }
          />

          <div className="mt-8 grid gap-8">
            <GoalSummary goal={goal} plan={plan} />
            <PlanTable goal={goal} plan={plan} currentMonth={yearMonthOf(today)} />
            <Deposits contributions={contributions} canUndo={!!isActive} onUndo={setUndoing} />
          </div>

          <GoalFormDialog
            open={editing}
            onOpenChange={setEditing}
            workspaceId={workspace.id}
            today={today}
            goal={goal}
            savedBeforeCurrent={savedBeforeMonth(goal, data.contributions, yearMonthOf(today))}
            onSaved={reload}
          />
          <ContributionDialog
            goal={depositing ? goal : null}
            onOpenChange={setDepositing}
            today={today}
            accounts={data.accounts}
            suggested={suggestedDeposit(plan)}
            onSaved={reload}
          />
          <UndoDialog
            contribution={undoing}
            onOpenChange={() => setUndoing(null)}
            onDone={reload}
          />
        </>
      )}
    </>
  )
}

function GoalSummary({ goal, plan }: { goal: Goal; plan: GoalPlan }) {
  const percent = Math.floor(plan.share * 100)
  return (
    <section
      aria-labelledby="meta-resumo"
      className="bg-navy-900 grid gap-5 rounded-xl p-5 text-white sm:p-6"
    >
      <h2 id="meta-resumo" className="sr-only">
        Resumo da meta
      </h2>
      <div className="flex flex-wrap items-center gap-3">
        <GoalStateBadge state={plan.state} />
        {plan.suggestion !== null && (
          <p className="text-sm text-white/80">
            Para chegar no prazo, guarde{' '}
            <MoneyValue
              cents={plan.suggestion}
              colorNegative={false}
              className="font-semibold text-white"
            />{' '}
            por mês daqui em diante.
          </p>
        )}
      </div>
      <div className="grid gap-5 sm:grid-cols-3">
        <div>
          <p className="text-sm text-white/70">Guardado</p>
          <p className="text-2xl font-semibold">
            <MoneyValue cents={plan.saved} colorNegative={false} />{' '}
            <span className="numeric text-base font-normal text-white/70">({percent}%)</span>
          </p>
        </div>
        <div>
          <p className="text-sm text-white/70">Falta</p>
          <p className="text-2xl font-semibold">
            <MoneyValue cents={plan.remaining} colorNegative={false} />
          </p>
        </div>
        <div>
          <p className="text-sm text-white/70">Meta</p>
          <p className="text-2xl font-semibold">
            <MoneyValue cents={goal.target} colorNegative={false} />
          </p>
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/15" role="presentation">
        <div className="bg-workspace-bright h-full rounded-full" style={{ width: `${percent}%` }} />
      </div>
    </section>
  )
}

function PlanTable({
  goal,
  plan,
  currentMonth,
}: {
  goal: Goal
  plan: GoalPlan
  currentMonth: string
}) {
  const before = addCents(goal.initial, plan.savedBeforePlan)
  return (
    <section aria-labelledby="meta-plano" className="min-w-0">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="meta-plano" className="text-lg font-semibold tracking-tight">
          Plano mês a mês
        </h2>
        {before > 0 && (
          <p className="text-muted-foreground text-sm">
            {plan.savedBeforePlan > 0 ? 'Guardado antes deste plano: ' : 'Valor inicial: '}
            <MoneyValue cents={before} className="text-foreground" />
          </p>
        )}
      </div>
      {plan.months.length === 0 ? (
        <p className="border-border bg-card text-muted-foreground rounded-xl border p-5 text-sm">
          O prazo já passou. Edite a meta para definir um novo prazo e refazer o plano.
        </p>
      ) : (
        <div className="border-border bg-card overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[28rem] text-sm">
            <thead className="text-muted-foreground border-border border-b text-left text-xs">
              <tr>
                <th scope="col" className="px-5 py-2.5 font-medium">
                  Mês
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Previsto
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Guardado
                </th>
                <th scope="col" className="px-5 py-2.5 font-medium">
                  Situação
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {plan.months.map((m) => (
                <tr
                  key={m.month}
                  aria-current={m.month === currentMonth ? 'date' : undefined}
                  className={cn(m.month === currentMonth && 'bg-workspace-soft/40')}
                >
                  <th
                    scope="row"
                    className="px-5 py-2.5 text-left font-medium first-letter:uppercase"
                  >
                    {formatYearMonthBR(m.month)}
                    {m.month === currentMonth && (
                      <span className="text-muted-foreground ml-2 text-xs font-normal">
                        este mês
                      </span>
                    )}
                  </th>
                  <td className="px-3 py-2.5 text-right">
                    <MoneyValue cents={m.planned} />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <MoneyValue cents={m.saved} />
                  </td>
                  <td className="px-5 py-2.5">
                    <MonthStatusBadge status={m.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function Deposits({
  contributions,
  canUndo,
  onUndo,
}: {
  contributions: Contribution[]
  canUndo: boolean
  onUndo: (c: Contribution) => void
}) {
  return (
    <section aria-labelledby="meta-depositos">
      <h2 id="meta-depositos" className="mb-2 text-lg font-semibold tracking-tight">
        Depósitos ({contributions.filter((c) => !c.canceled).length})
      </h2>
      {contributions.length === 0 ? (
        <p className="border-border bg-card text-muted-foreground rounded-xl border p-5 text-sm">
          Nenhum depósito ainda. Use “Guardar” sempre que separar dinheiro para a meta.
        </p>
      ) : (
        <ul className="border-border bg-card divide-border divide-y rounded-xl border">
          {contributions.map((c) => (
            <li
              key={c.id}
              aria-label={`Depósito de ${formatDateBR(c.on)}`}
              className={cn(
                'flex flex-wrap items-center gap-3 px-5 py-3',
                c.canceled && 'opacity-60',
              )}
            >
              <span className="text-muted-foreground numeric w-24 text-sm">
                {formatDateBR(c.on)}
              </span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
                {c.transferId && (
                  <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                    <ArrowLeftRight className="size-3.5" aria-hidden="true" />
                    com transferência
                  </span>
                )}
                {c.canceled && <span className="text-muted-foreground text-xs">Desfeito</span>}
              </span>
              <MoneyValue
                cents={c.amount}
                className={cn('font-semibold', c.canceled && 'line-through')}
              />
              {canUndo && !c.canceled && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Desfazer depósito de ${formatDateBR(c.on)}`}
                  onClick={() => onUndo(c)}
                >
                  <Undo2 data-icon="inline-start" aria-hidden="true" />
                  Desfazer
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function UndoDialog({
  contribution,
  onOpenChange,
  onDone,
}: {
  contribution: Contribution | null
  onOpenChange: (open: boolean) => void
  onDone: () => Promise<void>
}) {
  const [submitting, setSubmitting] = useState(false)
  async function confirm(event: React.MouseEvent) {
    event.preventDefault()
    if (!contribution) return
    setSubmitting(true)
    const result = await cancelContribution(contribution.id)
    setSubmitting(false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await onDone()
    toast.success('Depósito desfeito')
    onOpenChange(false)
  }
  return (
    <AlertDialog open={!!contribution} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Desfazer este depósito?</AlertDialogTitle>
          <AlertDialogDescription>
            O valor sai do progresso da meta e fica no histórico como desfeito.
            {contribution?.transferId &&
              ' A transferência lançada junto também é cancelada, e o saldo das contas volta.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Manter</AlertDialogCancel>
          <AlertDialogAction disabled={submitting} aria-busy={submitting} onClick={confirm}>
            {submitting ? 'Desfazendo…' : 'Desfazer depósito'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
