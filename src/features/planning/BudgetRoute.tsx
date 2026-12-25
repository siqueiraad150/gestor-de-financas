import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CircleAlert, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { MonthNav } from '@/components/shared/MonthNav'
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
import {
  formatYearMonthBR,
  todayInTimeZone,
  toYearMonth,
  yearMonthOf,
  type YearMonth,
} from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import { setCategoryBudget } from '@/features/planning/api'
import {
  buildMonthBudget,
  type BudgetLine,
  type BudgetStatus,
  type MonthBudget,
} from '@/features/planning/budget'
import { BudgetFormDialog } from '@/features/planning/components/BudgetFormDialog'
import { BudgetStatusBadge } from '@/features/planning/components/BudgetStatusBadge'
import { PlanningTabs } from '@/features/planning/components/PlanningTabs'
import { usePlanningData } from '@/features/planning/usePlanningData'

const budgetBarClass: Record<BudgetStatus, string> = {
  ok: 'bg-income',
  near: 'bg-pending',
  over: 'bg-expense',
}

type FormState = { open: false } | { open: true; editing?: BudgetLine }

function monthFromParam(value: string | null, fallback: YearMonth): YearMonth {
  if (!value) return fallback
  try {
    return toYearMonth(value)
  } catch {
    return fallback
  }
}

export function BudgetRoute() {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const [searchParams, setSearchParams] = useSearchParams()
  const current = yearMonthOf(today)
  const month = monthFromParam(searchParams.get('mes'), current)
  const { state, reload, retry } = usePlanningData(workspace.id, month)
  const [form, setForm] = useState<FormState>({ open: false })
  const [removing, setRemoving] = useState<BudgetLine | null>(null)

  function goToMonth(next: YearMonth) {
    setSearchParams(
      (params) => {
        const copy = new URLSearchParams(params)
        if (next === current) copy.delete('mes')
        else copy.set('mes', next)
        return copy
      },
      { replace: true },
    )
  }

  const budget =
    state.status === 'ready'
      ? buildMonthBudget(
          month,
          state.data.budgetEntries,
          state.data.categories,
          state.data.monthTransactions,
        )
      : null
  const withLimit = new Set(budget?.lines.map((l) => l.categoryId))
  const available =
    state.status === 'ready'
      ? state.data.categories.filter(
          (c) => c.kind === 'expense' && !c.archived && !withLimit.has(c.id),
        )
      : []

  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title="Planejamento"
        description="Limite de gasto por categoria a cada mês e metas para juntar dinheiro. O gasto conta o que já foi pago; o que está pendente aparece à parte."
        actions={
          budget &&
          budget.lines.length > 0 &&
          available.length > 0 && (
            <Button size="lg" onClick={() => setForm({ open: true })}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Definir limite
            </Button>
          )
        }
      />

      <PlanningTabs workspaceId={workspace.id} />
      <MonthNav month={month} current={current} onChange={goToMonth} />

      <div className="mt-6">
        {state.status === 'loading' && (
          <div role="status" className="grid gap-4">
            <span className="sr-only">Carregando orçamento…</span>
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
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
        {budget &&
          (budget.lines.length === 0 ? (
            <EmptyBudget
              month={month}
              budget={budget}
              canCreate={available.length > 0}
              settingsPath={`/app/${workspace.id}/configuracoes`}
              onCreate={() => setForm({ open: true })}
            />
          ) : (
            <BudgetContent
              budget={budget}
              onEdit={(line) => setForm({ open: true, editing: line })}
              onRemove={setRemoving}
            />
          ))}
      </div>

      <BudgetFormDialog
        open={form.open}
        onOpenChange={(open) => !open && setForm({ open: false })}
        workspaceId={workspace.id}
        month={month}
        categories={available}
        editing={form.open ? form.editing : undefined}
        onSaved={reload}
      />
      <RemoveBudgetDialog
        line={removing}
        month={month}
        workspaceId={workspace.id}
        onOpenChange={(open) => !open && setRemoving(null)}
        onRemoved={reload}
      />
    </>
  )
}

function BudgetContent({
  budget,
  onEdit,
  onRemove,
}: {
  budget: MonthBudget
  onEdit: (line: BudgetLine) => void
  onRemove: (line: BudgetLine) => void
}) {
  const { totals, unbudgeted } = budget
  const left = subtractCents(totals.limit, totals.spent)
  return (
    <div className="grid gap-6">
      <section
        aria-labelledby="orcamento-resumo"
        className="bg-navy-900 grid gap-5 rounded-xl p-5 text-white sm:grid-cols-3 sm:p-6"
      >
        <h2 id="orcamento-resumo" className="sr-only">
          Resumo do orçamento
        </h2>
        <div>
          <p className="text-sm text-white/70">Orçado no mês</p>
          <p className="text-2xl font-semibold">
            <MoneyValue cents={totals.limit} colorNegative={false} />
          </p>
        </div>
        <div>
          <p className="text-sm text-white/70">Gasto (pago)</p>
          <p className="text-2xl font-semibold">
            <MoneyValue cents={totals.spent} colorNegative={false} />
          </p>
          {totals.pending > 0 && (
            <p className="text-sm text-white/70">
              + <MoneyValue cents={totals.pending} colorNegative={false} /> a pagar
            </p>
          )}
        </div>
        <div>
          <p className="text-sm text-white/70">{left < 0 ? 'Passou do orçado' : 'Ainda cabe'}</p>
          <p className="text-2xl font-semibold">
            <MoneyValue cents={left < 0 ? negateCents(left) : left} colorNegative={false} />
          </p>
        </div>
      </section>

      <ul
        aria-label="Orçamento por categoria"
        className="border-border bg-card divide-border divide-y rounded-xl border"
      >
        {budget.lines.map((line) => (
          <BudgetRow key={line.categoryId} line={line} onEdit={onEdit} onRemove={onRemove} />
        ))}
      </ul>

      {unbudgeted.categories > 0 && (
        <p className="text-muted-foreground text-sm">
          Sem limite definido: <MoneyValue cents={unbudgeted.spent} className="text-foreground" />{' '}
          pagos em {unbudgeted.categories}{' '}
          {unbudgeted.categories === 1 ? 'categoria' : 'categorias'}.
        </p>
      )}
    </div>
  )
}

function BudgetRow({
  line,
  onEdit,
  onRemove,
}: {
  line: BudgetLine
  onEdit: (line: BudgetLine) => void
  onRemove: (line: BudgetLine) => void
}) {
  const width = Math.min(100, line.percent)
  return (
    <li aria-label={line.name} className="grid gap-2 px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="font-medium">
          {line.name}
          {line.archived && (
            <span className="text-muted-foreground text-xs font-normal"> (arquivada)</span>
          )}
        </h3>
        <BudgetStatusBadge status={line.status} />
        <p className="ml-auto text-sm">
          <MoneyValue cents={line.spent} className="font-semibold" />
          <span className="text-muted-foreground">
            {' '}
            de <MoneyValue cents={line.limit} /> <span className="numeric">({line.percent}%)</span>
          </span>
        </p>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Ações de “${line.name}”`}>
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onEdit(line)}>
              <Pencil aria-hidden="true" />
              Alterar limite
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => onRemove(line)}>
              <Trash2 aria-hidden="true" />
              Remover limite
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="bg-muted h-2 overflow-hidden rounded-full" role="presentation">
        <div
          className={cn('h-full rounded-full', budgetBarClass[line.status])}
          style={{ width: `${width}%` }}
        />
      </div>
      <p className="text-muted-foreground text-sm">
        {line.left >= 0 ? (
          <>
            Sobram <MoneyValue cents={line.left} className="text-foreground font-medium" />
          </>
        ) : (
          <>
            Passou{' '}
            <MoneyValue
              cents={negateCents(line.left)}
              colorNegative={false}
              className="text-expense-strong font-medium"
            />{' '}
            do limite
          </>
        )}
        {line.pending > 0 && (
          <>
            {' · '}
            <MoneyValue cents={line.pending} /> a pagar;{' '}
            {line.leftAfterPending >= 0 ? (
              <>
                se pagar, sobram <MoneyValue cents={line.leftAfterPending} />
              </>
            ) : (
              <>
                se pagar, passa{' '}
                <MoneyValue cents={negateCents(line.leftAfterPending)} colorNegative={false} />
              </>
            )}
          </>
        )}
      </p>
    </li>
  )
}

function EmptyBudget({
  month,
  budget,
  canCreate,
  settingsPath,
  onCreate,
}: {
  month: YearMonth
  budget: MonthBudget
  canCreate: boolean
  settingsPath: string
  onCreate: () => void
}) {
  return (
    <section
      aria-labelledby="orcamento-vazio"
      className="border-border bg-card rounded-xl border p-6 sm:p-10"
    >
      <h2 id="orcamento-vazio" className="font-display text-3xl leading-tight tracking-tight">
        Nenhum limite em {formatYearMonthBR(month)}
      </h2>
      <p className="text-muted-foreground mt-3 max-w-lg">
        Escolha as categorias que você quer acompanhar, como Alimentação ou Lazer, e defina quanto
        pode gastar por mês. O limite continua valendo nos meses seguintes até você mudar.
      </p>
      {budget.unbudgeted.spent > 0 && (
        <p className="text-muted-foreground mt-3 text-sm">
          Neste mês já foram pagos{' '}
          <MoneyValue cents={budget.unbudgeted.spent} className="text-foreground" /> em despesas.
        </p>
      )}
      {canCreate ? (
        <Button size="lg" className="mt-6" onClick={onCreate}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Definir primeiro limite
        </Button>
      ) : (
        <Button asChild size="lg" variant="outline" className="mt-6">
          <Link to={settingsPath}>Criar categorias de despesa</Link>
        </Button>
      )}
    </section>
  )
}

function RemoveBudgetDialog({
  line,
  month,
  workspaceId,
  onOpenChange,
  onRemoved,
}: {
  line: BudgetLine | null
  month: YearMonth
  workspaceId: string
  onOpenChange: (open: boolean) => void
  onRemoved: () => Promise<void>
}) {
  const [submitting, setSubmitting] = useState(false)
  async function confirm(event: React.MouseEvent) {
    event.preventDefault()
    if (!line) return
    setSubmitting(true)
    const result = await setCategoryBudget(workspaceId, {
      categoryId: line.categoryId,
      from: month,
      limit: null,
    })
    setSubmitting(false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await onRemoved()
    toast.success('Limite removido')
    onOpenChange(false)
  }
  return (
    <AlertDialog open={!!line} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remover o limite de “{line?.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            A partir de {formatYearMonthBR(month)} a categoria fica sem limite. Os meses anteriores
            continuam com o limite que tinham.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Manter</AlertDialogCancel>
          <AlertDialogAction disabled={submitting} aria-busy={submitting} onClick={confirm}>
            {submitting ? 'Removendo…' : 'Remover limite'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
