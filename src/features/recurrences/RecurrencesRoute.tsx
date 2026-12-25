import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  Ban,
  CircleAlert,
  Landmark,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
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
import { negateCents, subtractCents } from '@/lib/finance/money'
import { formatDateBR, todayInTimeZone, type IsoDate } from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { moduleLabels } from '@/features/workspaces/navigation'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import type { Account } from '@/features/accounts/types'
import { MovementsTabs } from '@/features/transactions/components/MovementsTabs'
import { transactionTypeInfo } from '@/features/transactions/typeInfo'
import type { Category } from '@/features/transactions/types'
import { endRecurrence, pauseRecurrence, resumeRecurrence } from '@/features/recurrences/api'
import { RecurrenceFormDialog } from '@/features/recurrences/components/RecurrenceFormDialog'
import {
  describeRule,
  fixedCommitments,
  GENERATION_WINDOW_DAYS,
  nextDueDate,
  recurrenceState,
  type RecurrenceState,
} from '@/features/recurrences/schedule'
import { regenerateRecurrences } from '@/features/recurrences/sync'
import type { Recurrence } from '@/features/recurrences/types'
import { useRecurrences, type RecurrencesData } from '@/features/recurrences/useRecurrences'

type FormState = { open: false } | { open: true; recurrence?: Recurrence }

export function RecurrencesRoute() {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const { state, reload, retry } = useRecurrences(workspace.id)
  const [form, setForm] = useState<FormState>({ open: false })

  const hasActiveAccounts =
    state.status === 'ready' && state.data.accounts.some((a) => a.archivedAt === null)

  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title="Movimentações"
        description={`Recorrências são lançamentos que se repetem, como aluguel, salário e assinaturas. Cada um é criado como pendente até ${GENERATION_WINDOW_DAYS} dias antes do vencimento: você só confirma quando pagar ou receber.`}
        actions={
          hasActiveAccounts && (
            <Button size="lg" onClick={() => setForm({ open: true })}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Nova recorrência
            </Button>
          )
        }
      />

      <MovementsTabs workspaceId={workspace.id} />

      <div className="mt-6">
        {state.status === 'loading' && <RecurrencesLoading />}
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
        {state.status === 'ready' &&
          (state.data.accounts.length === 0 ? (
            <NoAccounts
              accountsLabel={moduleLabels[workspace.kind].accounts}
              accountsPath={`/app/${workspace.id}/contas`}
            />
          ) : (
            <RecurrencesContent
              data={state.data}
              today={today}
              workspaceId={workspace.id}
              canCreate={hasActiveAccounts}
              onCreate={() => setForm({ open: true })}
              onEdit={(recurrence) => setForm({ open: true, recurrence })}
              reload={reload}
            />
          ))}
      </div>

      {state.status === 'ready' && (
        <RecurrenceFormDialog
          open={form.open}
          onOpenChange={(open) => !open && setForm({ open: false })}
          workspaceId={workspace.id}
          today={today}
          accounts={state.data.accounts}
          categories={state.data.categories}
          recurrence={form.open ? form.recurrence : undefined}
          onSaved={reload}
        />
      )}
    </>
  )
}

function RecurrencesContent({
  data,
  today,
  workspaceId,
  canCreate,
  onCreate,
  onEdit,
  reload,
}: {
  data: RecurrencesData
  today: IsoDate
  workspaceId: string
  canCreate: boolean
  onCreate: () => void
  onEdit: (r: Recurrence) => void
  reload: () => Promise<void>
}) {
  const [ending, setEnding] = useState<Recurrence | null>(null)
  const accountsById = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts])
  const categoriesById = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c])),
    [data.categories],
  )

  const items = data.recurrences.map((r) => ({
    recurrence: r,
    state: recurrenceState(r, today),
    next: nextDueDate(r, today),
  }))
  // Em uso primeiro, pelo próximo vencimento; pausadas no fim do grupo.
  const current = items
    .filter((i) => i.state.kind === 'active' || i.state.kind === 'paused')
    .sort((a, b) => {
      if (a.state.kind !== b.state.kind) return a.state.kind === 'active' ? -1 : 1
      return (a.next ?? '9999').localeCompare(b.next ?? '9999')
    })
  const past = items.filter((i) => i.state.kind === 'ended' || i.state.kind === 'finished')

  async function run(action: () => Promise<{ ok: boolean; message?: string }>, done: string) {
    const result = await action()
    if (!result.ok) {
      toast.error(result.message ?? 'Não foi possível salvar. Tente novamente.')
      return
    }
    await regenerateRecurrences(workspaceId)
    await reload()
    toast.success(done)
  }

  if (data.recurrences.length === 0) {
    return <EmptyRecurrences canCreate={canCreate} onCreate={onCreate} />
  }

  return (
    <div className="grid gap-8">
      <CommitmentsStrip recurrences={data.recurrences} today={today} />

      <section aria-labelledby="rec-em-uso">
        <h2 id="rec-em-uso" className="text-muted-foreground mb-2 text-sm font-medium">
          Em uso ({current.length})
        </h2>
        {current.length === 0 ? (
          <p className="border-border bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-sm">
            Nenhuma recorrência em uso. As encerradas continuam listadas abaixo, com o histórico.
          </p>
        ) : (
          <ul className="border-border bg-card divide-border divide-y overflow-hidden rounded-xl border shadow-xs">
            {current.map(({ recurrence, state, next }) => (
              <li key={recurrence.id} aria-label={recurrence.description}>
                <RecurrenceRow
                  recurrence={recurrence}
                  state={state}
                  next={next}
                  accountsById={accountsById}
                  category={
                    recurrence.categoryId ? categoriesById.get(recurrence.categoryId) : undefined
                  }
                  onEdit={() => onEdit(recurrence)}
                  onPause={() => run(() => pauseRecurrence(recurrence.id), 'Recorrência pausada')}
                  onResume={() =>
                    run(
                      () => resumeRecurrence(recurrence.id),
                      'Recorrência retomada a partir de hoje',
                    )
                  }
                  onEnd={() => setEnding(recurrence)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section aria-labelledby="rec-encerradas">
          <h2 id="rec-encerradas" className="text-muted-foreground mb-2 text-sm font-medium">
            Encerradas ({past.length})
          </h2>
          <ul className="border-border bg-card divide-border divide-y overflow-hidden rounded-xl border">
            {past.map(({ recurrence, state }) => (
              <li key={recurrence.id} aria-label={recurrence.description}>
                <RecurrenceRow
                  recurrence={recurrence}
                  state={state}
                  next={null}
                  accountsById={accountsById}
                  category={
                    recurrence.categoryId ? categoriesById.get(recurrence.categoryId) : undefined
                  }
                />
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground mt-2 text-xs">
            Os lançamentos que elas já criaram continuam em Lançamentos.
          </p>
        </section>
      )}

      <EndRecurrenceDialog
        recurrence={ending}
        onOpenChange={(open) => !open && setEnding(null)}
        onEnded={reload}
      />
    </div>
  )
}

/** Compromissos fixos: o que as recorrências em uso movimentam por mês (e por ano, nas anuais). */
function CommitmentsStrip({ recurrences, today }: { recurrences: Recurrence[]; today: IsoDate }) {
  const totals = fixedCommitments(recurrences, today)
  const balance = subtractCents(totals.monthlyIncome, totals.monthlyExpense)
  const hasYearly = totals.yearlyIncome > 0 || totals.yearlyExpense > 0
  return (
    <section
      aria-labelledby="rec-fixos"
      className="bg-navy-900 bg-dots overflow-hidden rounded-xl text-white"
    >
      <h2 id="rec-fixos" className="sr-only">
        Compromissos fixos
      </h2>
      <dl className="grid grid-cols-2 gap-px sm:grid-cols-3">
        <div className="px-5 py-4">
          <dt className="text-sm text-white/75">Entra por mês</dt>
          <dd className="mt-1 text-xl font-semibold sm:text-2xl">
            <MoneyValue cents={totals.monthlyIncome} signDisplay="never" colorNegative={false} />
          </dd>
        </div>
        <div className="px-5 py-4">
          <dt className="text-sm text-white/75">Sai por mês</dt>
          <dd className="mt-1 text-xl font-semibold sm:text-2xl">
            <MoneyValue cents={negateCents(totals.monthlyExpense)} colorNegative={false} />
          </dd>
        </div>
        <div className="col-span-2 border-t border-white/10 px-5 py-4 sm:col-span-1 sm:border-t-0">
          <dt className="text-sm text-white/75">Sobra dos fixos</dt>
          <dd className="mt-1 text-xl font-semibold sm:text-2xl">
            <MoneyValue cents={balance} colorNegative={false} />
          </dd>
        </div>
      </dl>
      <p className="border-t border-white/10 px-5 py-2 text-xs text-white/70">
        Soma das recorrências mensais em uso.{' '}
        {hasYearly && (
          <>
            Anuais à parte:{' '}
            {totals.yearlyIncome > 0 && (
              <>
                entram <MoneyValue cents={totals.yearlyIncome} />
                {totals.yearlyExpense > 0 && ' e '}
              </>
            )}
            {totals.yearlyExpense > 0 && (
              <>
                saem <MoneyValue cents={totals.yearlyExpense} />
              </>
            )}{' '}
            por ano.{' '}
          </>
        )}
        Transferências entre contas não entram.
      </p>
    </section>
  )
}

const stateLabels: Record<RecurrenceState['kind'], string> = {
  active: 'Em uso',
  paused: 'Pausada',
  ended: 'Encerrada',
  finished: 'Terminou',
}

function RecurrenceRow({
  recurrence: r,
  state,
  next,
  accountsById,
  category,
  onEdit,
  onPause,
  onResume,
  onEnd,
}: {
  recurrence: Recurrence
  state: RecurrenceState
  next: IsoDate | null
  accountsById: Map<string, Account>
  category: Category | undefined
  onEdit?: () => void
  onPause?: () => void
  onResume?: () => void
  onEnd?: () => void
}) {
  const info = transactionTypeInfo[r.type]
  const Icon = info.icon
  const inactive = state.kind !== 'active'
  const origin = accountsById.get(r.accountId)?.name ?? 'Conta'
  const details =
    r.type === 'transfer'
      ? `${origin} → ${r.destinationAccountId ? (accountsById.get(r.destinationAccountId)?.name ?? 'Conta') : 'Conta'}`
      : `${category?.name ?? 'Sem categoria'} · ${origin}`
  const signed = r.type === 'expense' ? negateCents(r.amount) : r.amount

  return (
    <div className="hover:bg-muted/40 grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 px-4 py-3 transition-colors duration-(--duration-fast) sm:gap-x-4 sm:px-5">
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-lg',
          inactive ? 'bg-muted text-muted-foreground' : info.chip,
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
      </span>

      <div className="min-w-0">
        <p className={cn('font-medium break-words', inactive && 'text-muted-foreground')}>
          {r.description}
        </p>
        <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          <span className="sr-only">{info.label}. </span>
          <span className="text-foreground/80 inline-flex items-center gap-1 font-medium">
            <Repeat className="size-3" aria-hidden="true" />
            {describeRule(r)}
          </span>
          <span className="break-words">{details}</span>
          {state.kind !== 'active' && (
            <span
              className={cn(
                'rounded px-1.5 py-0.5 font-medium',
                state.kind === 'paused'
                  ? 'bg-pending-soft text-pending-strong'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              {stateLabels[state.kind]}
              {state.kind === 'finished' && r.endOn && ` em ${formatDateBR(r.endOn)}`}
            </span>
          )}
          {state.kind === 'active' && r.endOn && <span>até {formatDateBR(r.endOn)}</span>}
        </p>
      </div>

      <div className="text-right">
        <p
          className={cn(
            'text-base font-semibold',
            inactive ? 'text-muted-foreground' : r.type !== 'transfer' && info.amount,
          )}
        >
          <MoneyValue
            cents={signed}
            signDisplay={r.type === 'transfer' ? 'never' : 'always'}
            colorNegative={false}
          />
        </p>
        <p className="text-muted-foreground numeric text-xs">
          {state.kind === 'active' && next && <>próximo {formatDateBR(next)}</>}
          {state.kind === 'paused' && 'não gera lançamentos'}
        </p>
      </div>

      {onEdit ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Ações de “${r.description}”`}>
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil aria-hidden="true" />
              Editar
            </DropdownMenuItem>
            {state.kind === 'paused' ? (
              <DropdownMenuItem onSelect={onResume}>
                <Play aria-hidden="true" />
                Retomar
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={onPause}>
                <Pause aria-hidden="true" />
                Pausar
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" onSelect={onEnd}>
              <Ban aria-hidden="true" />
              Encerrar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <span className="size-8" aria-hidden="true" />
      )}
    </div>
  )
}

function EndRecurrenceDialog({
  recurrence,
  onOpenChange,
  onEnded,
}: {
  recurrence: Recurrence | null
  onOpenChange: (open: boolean) => void
  onEnded: () => Promise<void>
}) {
  const [submitting, setSubmitting] = useState(false)

  async function confirm(event: React.MouseEvent) {
    event.preventDefault()
    if (!recurrence) return
    setSubmitting(true)
    const result = await endRecurrence(recurrence.id)
    setSubmitting(false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await onEnded()
    toast.success('Recorrência encerrada')
    onOpenChange(false)
  }

  return (
    <AlertDialog open={!!recurrence} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Encerrar “{recurrence?.description}”?</AlertDialogTitle>
          <AlertDialogDescription>
            Nenhum lançamento novo será criado. Os que já foram criados continuam em Lançamentos,
            pendentes ou pagos, e podem ser cancelados um a um. Para parar só por um tempo, use
            “Pausar”. Encerrar não pode ser desfeito.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Manter</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={submitting}
            aria-busy={submitting}
            onClick={confirm}
          >
            {submitting ? 'Encerrando…' : 'Encerrar recorrência'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function EmptyRecurrences({ canCreate, onCreate }: { canCreate: boolean; onCreate: () => void }) {
  return (
    <section
      aria-labelledby="rec-vazio"
      className="border-border bg-card rounded-xl border p-6 sm:p-10"
    >
      <h2 id="rec-vazio" className="font-display text-3xl leading-tight tracking-tight">
        Nada se repete por aqui ainda
      </h2>
      <p className="text-muted-foreground mt-3 max-w-lg">
        Cadastre o que acontece todo mês ou todo ano: aluguel, salário, internet, IPVA. O sistema
        cria cada lançamento como pendente perto do vencimento, e nada entra no saldo até você
        confirmar.
      </p>
      {canCreate ? (
        <Button size="lg" className="mt-6" onClick={onCreate}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Criar recorrência
        </Button>
      ) : (
        <p className="text-muted-foreground mt-4 text-sm">
          Todas as contas estão arquivadas. Reative uma conta para criar recorrências.
        </p>
      )}
    </section>
  )
}

function NoAccounts({
  accountsLabel,
  accountsPath,
}: {
  accountsLabel: string
  accountsPath: string
}) {
  return (
    <section
      aria-labelledby="rec-sem-contas"
      className="border-border bg-card rounded-xl border p-6 sm:p-10"
    >
      <h2 id="rec-sem-contas" className="font-display text-3xl leading-tight tracking-tight">
        Primeiro, cadastre uma conta
      </h2>
      <p className="text-muted-foreground mt-3 max-w-lg">
        Toda recorrência sai de uma conta ou entra em uma conta.
      </p>
      <Button asChild size="lg" className="mt-6">
        <Link to={accountsPath}>
          <Landmark data-icon="inline-start" aria-hidden="true" />
          Ir para {accountsLabel}
        </Link>
      </Button>
    </section>
  )
}

function RecurrencesLoading() {
  return (
    <div role="status" aria-live="polite" className="grid gap-6">
      <span className="sr-only">Carregando recorrências…</span>
      <Skeleton className="bg-navy-900/90 h-28 rounded-xl" />
      <div className="border-border bg-card grid gap-5 rounded-xl border p-5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="size-9 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
            <Skeleton className="h-5 w-24" />
          </div>
        ))}
      </div>
    </div>
  )
}
