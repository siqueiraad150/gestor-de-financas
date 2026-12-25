import { useState } from 'react'
import { Link } from 'react-router'
import {
  Archive,
  CircleAlert,
  CircleCheck,
  Landmark,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { ZERO_CENTS } from '@/lib/finance/money'
import { formatYearMonthBR, todayInTimeZone, yearMonthOf, type IsoDate } from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { moduleLabels } from '@/features/workspaces/navigation'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import { isCreditCard, type Account } from '@/features/accounts/types'
import { setGoalArchived, setGoalCompleted } from '@/features/planning/api'
import { goalProgress } from '@/features/planning/goals'
import { GoalFormDialog } from '@/features/planning/components/GoalFormDialog'
import { GoalStateBadge } from '@/features/planning/components/GoalStateBadge'
import { PlanningTabs } from '@/features/planning/components/PlanningTabs'
import type { Goal } from '@/features/planning/types'
import { usePlanningData } from '@/features/planning/usePlanningData'

type FormState = { open: false } | { open: true; goal?: Goal }

const isActive = (g: Goal) => !g.completedAt && !g.archivedAt

export function GoalsRoute() {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const { state, reload, retry } = usePlanningData(workspace.id, yearMonthOf(today))
  const [form, setForm] = useState<FormState>({ open: false })

  const data = state.status === 'ready' ? state.data : null
  const active = data?.goals.filter(isActive) ?? []
  const history = data?.goals.filter((g) => !isActive(g)) ?? []
  const taken = new Set(active.map((g) => g.accountId))
  // Contas de dinheiro ativas sem outra meta ativa (a da meta em edição continua disponível).
  const eligible = (editing?: Goal) =>
    (data?.accounts ?? []).filter(
      (a) =>
        !isCreditCard(a) &&
        a.archivedAt === null &&
        (!taken.has(a.id) || a.id === editing?.accountId),
    )
  const accountsPath = `/app/${workspace.id}/contas`

  async function change(goal: Goal, action: 'complete' | 'archive' | 'reactivate') {
    const result =
      action === 'complete'
        ? await setGoalCompleted(goal.id, true)
        : action === 'archive'
          ? await setGoalArchived(goal.id, true)
          : goal.archivedAt
            ? await setGoalArchived(goal.id, false)
            : await setGoalCompleted(goal.id, false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await reload()
    toast.success(
      action === 'complete'
        ? 'Meta concluída'
        : action === 'archive'
          ? 'Meta arquivada'
          : 'Meta reativada',
    )
  }

  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title="Planejamento"
        description="Limite de gasto por categoria a cada mês e metas para juntar dinheiro. Cada meta acompanha o saldo de uma conta sua."
        actions={
          active.length > 0 &&
          eligible().length > 0 && (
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
            <Skeleton className="h-40 rounded-xl" />
            <Skeleton className="h-40 rounded-xl" />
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
                canCreate={eligible().length > 0}
                hasHistory={history.length > 0}
                accountsPath={accountsPath}
                accountsLabel={moduleLabels[workspace.kind].accounts}
                onCreate={() => setForm({ open: true })}
              />
            ) : (
              <>
                <ul aria-label="Metas ativas" className="grid gap-4 md:grid-cols-2">
                  {active.map((goal) => (
                    <GoalCard
                      key={goal.id}
                      goal={goal}
                      account={data.accounts.find((a) => a.id === goal.accountId)}
                      today={today}
                      onEdit={() => setForm({ open: true, goal })}
                      onComplete={() => change(goal, 'complete')}
                      onArchive={() => change(goal, 'archive')}
                    />
                  ))}
                </ul>
                <p className="text-muted-foreground text-sm">
                  Para guardar dinheiro, lance uma transferência para a conta da meta em{' '}
                  <Link
                    to={`/app/${workspace.id}/movimentacoes`}
                    className="text-foreground font-medium underline underline-offset-2"
                  >
                    Movimentações
                  </Link>
                  . Transferência não conta como despesa.
                </p>
              </>
            )}
            {history.length > 0 && (
              <GoalHistory
                goals={history}
                accounts={data.accounts}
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
        accounts={eligible(form.open ? form.goal : undefined)}
        goal={form.open ? form.goal : undefined}
        onSaved={reload}
      />
    </>
  )
}

function GoalCard({
  goal,
  account,
  today,
  onEdit,
  onComplete,
  onArchive,
}: {
  goal: Goal
  account: Account | undefined
  today: IsoDate
  onEdit: () => void
  onComplete: () => void
  onArchive: () => void
}) {
  const p = goalProgress(goal, account?.currentBalance ?? ZERO_CENTS, today)
  const percent = Math.floor(p.share * 100)
  return (
    <li
      aria-label={goal.name}
      className="border-border bg-card grid content-start gap-4 rounded-xl border p-5 shadow-xs sm:p-6"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold break-words">{goal.name}</h2>
          <p className="text-muted-foreground mt-0.5 flex items-center gap-1.5 text-xs">
            <Landmark className="size-3.5" aria-hidden="true" />
            Guardado em {account?.name ?? 'conta indisponível'}
            {account?.archivedAt && ' (arquivada)'}
          </p>
        </div>
        <GoalStateBadge state={p.state} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Ações de “${goal.name}”`}>
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil aria-hidden="true" />
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onComplete}>
              <CircleCheck aria-hidden="true" />
              Concluir meta
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onArchive}>
              <Archive aria-hidden="true" />
              Arquivar meta
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <MoneyValue cents={p.saved} className="text-2xl font-semibold" />{' '}
          <span className="text-muted-foreground text-sm">
            de <MoneyValue cents={goal.target} /> <span className="numeric">({percent}%)</span>
          </span>
        </p>
        <div className="bg-muted mt-2 h-2 overflow-hidden rounded-full" role="presentation">
          <div
            className={cn(
              'h-full rounded-full',
              p.state === 'reached'
                ? 'bg-income'
                : p.state === 'late'
                  ? 'bg-pending'
                  : 'bg-workspace',
            )}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <p className="text-muted-foreground text-sm">
        {p.state === 'reached' ? (
          <>Você já tem o valor da meta. Conclua quando usar o dinheiro.</>
        ) : (
          <>
            Faltam <MoneyValue cents={p.remaining} className="text-foreground font-medium" />
            {p.monthly !== null && goal.targetMonth && (
              <>
                {' · guardar '}
                <MoneyValue cents={p.monthly} className="text-foreground font-medium" /> por mês até{' '}
                {formatYearMonthBR(goal.targetMonth)}
              </>
            )}
            {p.state === 'late' && goal.targetMonth && (
              <> · o prazo era {formatYearMonthBR(goal.targetMonth)}</>
            )}
            {!goal.targetMonth && ' · sem prazo'}
          </>
        )}
      </p>
    </li>
  )
}

function GoalHistory({
  goals,
  accounts,
  today,
  onReactivate,
}: {
  goals: Goal[]
  accounts: Account[]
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
          const account = accounts.find((a) => a.id === goal.accountId)
          const p = goalProgress(goal, account?.currentBalance ?? ZERO_CENTS, today)
          return (
            <li key={goal.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <span className="min-w-0 flex-1">
                {goal.name}{' '}
                <span className="text-muted-foreground text-sm">
                  · alvo <MoneyValue cents={goal.target} />
                </span>
              </span>
              <GoalStateBadge state={p.state} />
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

function EmptyGoals({
  canCreate,
  hasHistory,
  accountsPath,
  accountsLabel,
  onCreate,
}: {
  canCreate: boolean
  hasHistory: boolean
  accountsPath: string
  accountsLabel: string
  onCreate: () => void
}) {
  return (
    <section
      aria-labelledby="metas-vazio"
      className="border-border bg-card rounded-xl border p-6 sm:p-10"
    >
      <h2 id="metas-vazio" className="font-display text-3xl leading-tight tracking-tight">
        {hasHistory ? 'Nenhuma meta ativa' : 'Nenhuma meta ainda'}
      </h2>
      <p className="text-muted-foreground mt-3 max-w-lg">
        Uma meta é um valor que você quer juntar, com prazo se quiser. Ela acompanha o saldo de uma
        conta sua, como uma poupança: cada transferência para essa conta aproxima você do objetivo.
      </p>
      {canCreate ? (
        <Button size="lg" className="mt-6" onClick={onCreate}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Criar meta
        </Button>
      ) : (
        <>
          <p className="text-muted-foreground mt-3 max-w-lg text-sm">
            Todas as suas contas já guardam uma meta (ou não há contas ativas). Cadastre uma conta
            para a nova meta.
          </p>
          <Button asChild size="lg" variant="outline" className="mt-6">
            <Link to={accountsPath}>Ir para {accountsLabel}</Link>
          </Button>
        </>
      )}
    </section>
  )
}
