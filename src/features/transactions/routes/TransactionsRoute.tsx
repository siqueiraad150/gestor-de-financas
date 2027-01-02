import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import {
  Ban,
  CheckCheck,
  CircleAlert,
  Landmark,
  MoreHorizontal,
  Pencil,
  Plus,
  CreditCard,
  Repeat,
  Search,
  ArrowLeftRight,
  FileUp,
  Tags,
  Undo2,
  Paperclip,
  FileText,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
import { SegmentedControl } from '@/components/shared/SegmentedControl'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { negateCents, type Cents } from '@/lib/finance/money'
import {
  formatDateBR,
  formatDayHeaderBR,
  formatYearMonthBR,
  todayInTimeZone,
  toYearMonth,
  yearMonthOf,
  type IsoDate,
  type YearMonth,
} from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { moduleLabels } from '@/features/workspaces/navigation'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import type { Account } from '@/features/accounts/types'
import { markTransactionPaid } from '@/features/transactions/api'
import { TransactionFormDialog } from '@/features/transactions/components/TransactionFormDialog'
import { CancelTransactionDialog } from '@/features/transactions/components/CancelTransactionDialog'
import { MonthNav } from '@/components/shared/MonthNav'
import { MovementsTabs } from '@/features/transactions/components/MovementsTabs'
import { ExportMenu } from '@/features/exports/ExportMenu'
import {
  UploadDocumentDialog,
  type AttachTarget,
} from '@/features/documents/components/UploadDocumentDialog'
import { openDocument } from '@/features/documents/openDocument'
import type { FinanceDocument } from '@/features/documents/types'
import { transactionExportOptions } from '@/features/exports/transactionExports'
import {
  displayStatus,
  groupByDay,
  matchesSearch,
  signedAmountFor,
  summarizeMonth,
  type DisplayStatus,
} from '@/features/transactions/rules'
import { transactionTypeInfo } from '@/features/transactions/typeInfo'
import type { Category, Transaction, TransactionType } from '@/features/transactions/types'
import { useMonthData, type MonthData } from '@/features/transactions/useMonthData'
import { ClassifyIncomeDialog } from '@/features/transactions/components/ClassifyIncomeDialog'
import { ReversalDialog } from '@/features/transactions/components/ReversalDialog'
import { WorkspaceTransferDialog } from '@/features/transactions/components/WorkspaceTransferDialog'
import { useWorkspaces } from '@/features/workspaces/useWorkspaces'
import { useClients } from '@/features/mei/useClients'
import { paymentMethodLabels, revenueKindShort, isRevenue } from '@/features/mei/labels'
import type { Client } from '@/features/mei/types'

/** all = Movimentações; income/expense = Recebimentos/Despesas do MEI (mesma tela, tipo fixo). */
export type MovementsVariant = 'all' | 'income' | 'expense'

const variantText: Record<
  MovementsVariant,
  { title: string; description: string; create: string }
> = {
  all: {
    title: 'Movimentações',
    description:
      'Receitas, despesas e transferências do mês. O realizado conta pela data do pagamento; o que está pendente aparece separado.',
    create: 'Nova movimentação',
  },
  income: {
    title: 'Recebimentos',
    description:
      'Tudo o que entrou no MEI no mês. Só venda e serviço contam como faturamento: classifique cada recebimento (PIX não é, por si só, faturamento).',
    create: 'Novo recebimento',
  },
  expense: {
    title: 'Despesas',
    description: 'Gastos do MEI no mês, pela data do pagamento. Pendentes aparecem separados.',
    create: 'Nova despesa',
  },
}

type TypeFilter = 'all' | TransactionType
type StatusFilter = 'all' | 'paid' | 'pending' | 'canceled'
type FormState = { open: false } | { open: true; transaction?: Transaction }

const ALL = 'all'
const rowTransition = { duration: 0.22, ease: [0.23, 1, 0.32, 1] as const }

function monthFromParam(value: string | null, fallback: YearMonth): YearMonth {
  if (!value) return fallback
  try {
    return toYearMonth(value)
  } catch {
    return fallback
  }
}

export function TransactionsRoute({ variant = 'all' }: { variant?: MovementsVariant }) {
  const workspace = useCurrentWorkspace()
  const workspacesState = useWorkspaces()
  const other = workspacesState.workspaces.find((w) => w.id !== workspace.id && !w.archived_at)
  const isMei = workspace.kind === 'mei'
  const { clients } = useClients(workspace.id, isMei)
  const [transferOpen, setTransferOpen] = useState(false)
  const text = variantText[variant]
  // "Hoje" no fuso do ambiente, fixado na montagem (evita Date em render).
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const [searchParams, setSearchParams] = useSearchParams()
  const month = monthFromParam(searchParams.get('mes'), yearMonthOf(today))
  const { state, reload, retry } = useMonthData(workspace.id, month)
  const [form, setForm] = useState<FormState>({ open: false })

  function goToMonth(next: YearMonth) {
    setSearchParams(
      (params) => {
        const copy = new URLSearchParams(params)
        if (next === yearMonthOf(today)) copy.delete('mes')
        else copy.set('mes', next)
        return copy
      },
      { replace: true },
    )
  }

  const hasActiveAccounts =
    state.status === 'ready' && state.data.accounts.some((a) => a.archivedAt === null)

  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title={text.title}
        description={text.description}
        actions={
          <>
            {state.status === 'ready' && state.data.transactions.length > 0 && (
              <ExportMenu options={transactionExportOptions(workspace.id, month, state.data)} />
            )}
            {variant === 'all' && hasActiveAccounts && (
              <Button size="lg" variant="outline" asChild>
                <Link to={`/app/${workspace.id}/movimentacoes/importar`}>
                  <FileUp data-icon="inline-start" aria-hidden="true" />
                  Importar extrato
                </Link>
              </Button>
            )}
            {variant === 'all' && hasActiveAccounts && other && (
              <Button size="lg" variant="outline" onClick={() => setTransferOpen(true)}>
                <ArrowLeftRight data-icon="inline-start" aria-hidden="true" />
                Entre ambientes
              </Button>
            )}
            {hasActiveAccounts && (
              <Button size="lg" onClick={() => setForm({ open: true })}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                {text.create}
              </Button>
            )}
          </>
        }
      />

      {variant === 'all' && <MovementsTabs workspaceId={workspace.id} />}

      <MonthNav month={month} current={yearMonthOf(today)} onChange={goToMonth} />

      <div className="mt-6">
        {state.status === 'loading' && <TransactionsLoading />}
        {state.status === 'error' && <TransactionsError message={state.message} onRetry={retry} />}
        {state.status === 'ready' &&
          (state.data.accounts.length === 0 ? (
            <NoAccounts accountsLabel={moduleLabels[workspace.kind].accounts} />
          ) : (
            <TransactionsContent
              data={state.data}
              month={month}
              today={today}
              canCreate={hasActiveAccounts}
              onCreate={() => setForm({ open: true })}
              onEdit={(transaction) => setForm({ open: true, transaction })}
              reload={reload}
              variant={variant}
              clients={isMei ? clients : null}
            />
          ))}
      </div>

      {state.status === 'ready' && (
        <TransactionFormDialog
          open={form.open}
          onOpenChange={(open) => !open && setForm({ open: false })}
          workspaceId={workspace.id}
          today={today}
          accounts={state.data.accounts}
          categories={state.data.categories}
          transaction={form.open ? form.transaction : undefined}
          defaultType={variant === 'all' ? undefined : variant}
          clients={isMei ? clients : undefined}
          onSaved={reload}
        />
      )}
      {state.status === 'ready' && other && (
        <WorkspaceTransferDialog
          open={transferOpen}
          onOpenChange={setTransferOpen}
          workspace={workspace}
          other={other}
          accounts={state.data.accounts}
          today={today}
          onSaved={reload}
        />
      )}
    </>
  )
}

function TransactionsContent({
  data,
  month,
  today,
  canCreate,
  onCreate,
  onEdit,
  reload,
  variant,
  clients,
}: {
  data: MonthData
  month: YearMonth
  today: IsoDate
  canCreate: boolean
  onCreate: () => void
  onEdit: (t: Transaction) => void
  reload: () => Promise<void>
  variant: MovementsVariant
  /** Ambiente MEI: clientes (e recebimentos com natureza). */
  clients: Client[] | null
}) {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(variant)
  const [onlyUnclassified, setOnlyUnclassified] = useState(false)
  const [classifying, setClassifying] = useState<Transaction | null>(null)
  const [reversing, setReversing] = useState<Transaction | null>(null)
  const clientsById = useMemo(() => new Map((clients ?? []).map((c) => [c.id, c])), [clients])
  const needsClass = (t: Transaction) =>
    !!clients && t.type === 'income' && t.status !== 'canceled' && !t.revenueKind
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [accountFilter, setAccountFilter] = useState<string>(ALL)
  const [search, setSearch] = useState('')
  const [canceling, setCanceling] = useState<Transaction | null>(null)
  const [attaching, setAttaching] = useState<AttachTarget | null>(null)
  const workspace = useCurrentWorkspace()
  const canAttach = true

  const accountsById = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts])
  const categoriesById = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c])),
    [data.categories],
  )

  // O resumo considera o mês inteiro (com o filtro de conta, se houver); tipo/status só filtram a lista.
  const byAccount =
    accountFilter === ALL
      ? data.transactions
      : data.transactions.filter(
          (t) => t.accountId === accountFilter || t.destinationAccountId === accountFilter,
        )
  const summary = summarizeMonth(byAccount)
  const visible = byAccount.filter(
    (t) =>
      (typeFilter === 'all' || t.type === typeFilter) &&
      (statusFilter === 'all' || t.status === statusFilter) &&
      (!onlyUnclassified || needsClass(t)) &&
      matchesSearch(t, search, {
        category: t.categoryId ? categoriesById.get(t.categoryId)?.name : undefined,
        accounts: [t.accountId, t.destinationAccountId]
          .map((id) => (id ? accountsById.get(id)?.name : undefined))
          .filter((name): name is string => !!name),
      }),
  )
  const groups = groupByDay(visible)
  const filtered =
    typeFilter !== variant ||
    statusFilter !== 'all' ||
    accountFilter !== ALL ||
    search.trim() !== '' ||
    onlyUnclassified
  const unclassifiedCount = data.transactions.filter(needsClass).length

  async function markPaid(t: Transaction) {
    const result = await markTransactionPaid(t.id, today)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await reload()
    toast.success(t.type === 'income' ? 'Marcada como recebida hoje' : 'Marcada como paga hoje')
  }

  return (
    <div className="grid gap-6">
      <MonthSummaryStrip summary={summary} />

      <div
        role="group"
        aria-label="Filtros"
        className="flex flex-wrap items-center gap-x-3 gap-y-2"
      >
        <div className="relative w-full sm:w-56">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Buscar neste mês"
            placeholder="Buscar neste mês"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8"
          />
        </div>
        {variant === 'all' && (
          <SegmentedControl<TypeFilter>
            label="Filtrar por tipo"
            size="sm"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: 'all', label: 'Todas' },
              { value: 'income', label: 'Receitas' },
              { value: 'expense', label: 'Despesas' },
              { value: 'transfer', label: 'Transferências' },
            ]}
            className="max-w-full overflow-x-auto"
          />
        )}
        {clients && variant !== 'expense' && unclassifiedCount > 0 && (
          <Button
            variant={onlyUnclassified ? 'secondary' : 'outline'}
            size="sm"
            aria-pressed={onlyUnclassified}
            onClick={() => setOnlyUnclassified((v) => !v)}
          >
            <Tags data-icon="inline-start" aria-hidden="true" />A classificar ({unclassifiedCount})
          </Button>
        )}
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
          <SelectTrigger size="sm" aria-label="Filtrar por situação" className="min-w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as situações</SelectItem>
            <SelectItem value="paid">Pagas e recebidas</SelectItem>
            <SelectItem value="pending">Pendentes</SelectItem>
            <SelectItem value="canceled">Canceladas</SelectItem>
          </SelectContent>
        </Select>
        <Select value={accountFilter} onValueChange={setAccountFilter}>
          <SelectTrigger size="sm" aria-label="Filtrar por conta" className="min-w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas as contas</SelectItem>
            {data.accounts.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
                {a.archivedAt && ' (arquivada)'}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {filtered && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setTypeFilter(variant)
              setOnlyUnclassified(false)
              setStatusFilter('all')
              setAccountFilter(ALL)
              setSearch('')
            }}
          >
            Limpar filtros
          </Button>
        )}
      </div>

      {groups.length === 0 ? (
        data.transactions.length === 0 ? (
          <EmptyMonth month={month} canCreate={canCreate} onCreate={onCreate} />
        ) : (
          <p className="border-border bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-sm">
            Nenhuma movimentação com esses filtros em {formatYearMonthBR(month)}.
          </p>
        )
      ) : (
        <div className="grid gap-6">
          {groups.map((group) => (
            <section key={group.date} aria-labelledby={`dia-${group.date}`}>
              <h3
                id={`dia-${group.date}`}
                className="text-muted-foreground mb-2 flex items-baseline gap-2 text-sm font-medium first-letter:uppercase"
              >
                {formatDayHeaderBR(group.date)}
                {group.date === today && (
                  <span className="bg-workspace-soft text-foreground rounded px-1.5 py-0.5 text-xs">
                    hoje
                  </span>
                )}
              </h3>
              <ul className="border-border bg-card divide-border divide-y overflow-hidden rounded-xl border shadow-xs">
                <AnimatePresence initial={false}>
                  {group.transactions.map((t) => (
                    <motion.li
                      key={t.id}
                      layout="position"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={rowTransition}
                      aria-label={t.description}
                    >
                      <TransactionRow
                        transaction={t}
                        status={displayStatus(t, today)}
                        accountsById={accountsById}
                        category={t.categoryId ? categoriesById.get(t.categoryId) : undefined}
                        accountFilter={accountFilter === ALL ? undefined : accountFilter}
                        onEdit={() => onEdit(t)}
                        onMarkPaid={() => markPaid(t)}
                        onCancel={() => setCanceling(t)}
                        documents={data.documentsByTransaction.get(t.id) ?? []}
                        mei={
                          clients
                            ? {
                                client: t.clientId ? clientsById.get(t.clientId) : undefined,
                                onClassify: () => setClassifying(t),
                              }
                            : undefined
                        }
                        onReverse={() => setReversing(t)}
                        onAttach={
                          canAttach
                            ? () =>
                                setAttaching({
                                  id: t.id,
                                  description: t.description,
                                  date: t.paidOn ?? t.occurredOn,
                                })
                            : undefined
                        }
                      />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          ))}
        </div>
      )}

      <CancelTransactionDialog
        transaction={canceling}
        onOpenChange={(open) => !open && setCanceling(null)}
        onCanceled={reload}
      />
      {clients && (
        <ClassifyIncomeDialog
          transaction={classifying}
          clients={clients}
          onOpenChange={(open) => !open && setClassifying(null)}
          onSaved={reload}
        />
      )}
      <ReversalDialog
        transaction={reversing}
        today={today}
        onOpenChange={(open) => !open && setReversing(null)}
        onSaved={reload}
      />
      <UploadDocumentDialog
        open={attaching !== null}
        onOpenChange={(open) => !open && setAttaching(null)}
        workspaceId={workspace.id}
        today={today}
        attachTo={attaching ?? undefined}
        onSaved={reload}
      />
    </div>
  )
}

function MonthSummaryStrip({ summary }: { summary: ReturnType<typeof summarizeMonth> }) {
  return (
    <section
      aria-labelledby="resumo-mes"
      className="bg-navy-900 bg-dots relative overflow-hidden rounded-xl text-white"
    >
      <h2 id="resumo-mes" className="sr-only">
        Resumo do mês
      </h2>
      <dl className="grid grid-cols-2 gap-px sm:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
        <SummaryItem label="Recebido" cents={summary.incomePaid} tone="income" />
        <SummaryItem label="Pago" cents={negateCents(summary.expensePaid)} tone="expense" />
        <SummaryItem
          label="Resultado"
          cents={summary.result}
          tone="result"
          className="col-span-2 sm:col-span-1"
        />
        <div className="col-span-2 border-t border-white/10 px-5 py-4 sm:col-span-1 sm:border-t-0 sm:border-l">
          <dt className="sr-only">Pendente no mês</dt>
          <dd className="grid gap-1 text-sm text-white/75">
            <span className="flex items-baseline justify-between gap-4">
              A receber
              <MoneyValue cents={summary.incomePending} className="text-white" />
            </span>
            <span className="flex items-baseline justify-between gap-4">
              A pagar
              <MoneyValue cents={summary.expensePending} className="text-white" />
            </span>
          </dd>
        </div>
      </dl>
      <p className="border-t border-white/10 px-5 py-2 text-xs text-white/70">
        Realizado pela data do pagamento; compras no cartão contam na data da compra. Transferências
        entre contas (inclusive pagamento de fatura) e lançamentos cancelados não entram nos totais.
      </p>
    </section>
  )
}

function SummaryItem({
  label,
  cents,
  tone,
  className,
}: {
  label: string
  cents: Cents
  tone: 'income' | 'expense' | 'result'
  className?: string
}) {
  return (
    <div className={cn('px-5 py-4', className)}>
      <dt className="flex items-center gap-1.5 text-sm text-white/75">
        <span
          aria-hidden="true"
          className={cn(
            'size-1.5 rounded-full',
            tone === 'income' && 'bg-green-300',
            tone === 'expense' && 'bg-expense-soft',
            tone === 'result' && 'bg-white',
          )}
        />
        {label}
      </dt>
      <dd className="mt-1 text-xl font-semibold sm:text-2xl">
        <MoneyValue
          cents={cents}
          signDisplay={tone === 'income' ? 'never' : 'auto'}
          colorNegative={false}
        />
      </dd>
    </div>
  )
}

const statusStyles: Record<DisplayStatus['kind'], string> = {
  paid: 'text-muted-foreground',
  pending: 'bg-pending-soft text-pending-strong',
  canceled: 'bg-muted text-muted-foreground line-through',
}

function StatusLabel({ status }: { status: DisplayStatus }) {
  const overdue = status.kind === 'pending' && status.due === 'overdue'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium',
        statusStyles[status.kind],
        overdue && 'bg-expense-soft text-expense-strong',
        status.kind === 'paid' && 'px-0',
      )}
    >
      {overdue && <CircleAlert className="size-3" aria-hidden="true" />}
      {status.label}
    </span>
  )
}

function TransactionRow({
  transaction: t,
  status,
  accountsById,
  category,
  accountFilter,
  onEdit,
  onMarkPaid,
  onCancel,
  documents,
  onAttach,
  mei,
  onReverse,
}: {
  transaction: Transaction
  status: DisplayStatus
  accountsById: Map<string, Account>
  category: Category | undefined
  accountFilter: string | undefined
  onEdit: () => void
  onMarkPaid: () => void
  onCancel: () => void
  documents: FinanceDocument[]
  /** Ausente = não dá para anexar aqui. */
  onAttach?: () => void
  mei?: { client: Client | undefined; onClassify: () => void }
  onReverse: () => void
}) {
  const info = transactionTypeInfo[t.type]
  const Icon = info.icon
  const canceled = t.status === 'canceled'
  // Compra no cartão: realizada na data da compra; o que importa é a fatura.
  const isCardPurchase =
    !canceled && t.type === 'expense' && accountsById.get(t.accountId)?.kind === 'credit_card'
  const origin = accountsById.get(t.accountId)?.name ?? 'Conta'
  const destination = t.destinationAccountId
    ? (accountsById.get(t.destinationAccountId)?.name ?? 'Conta')
    : null
  // Com filtro de conta, a transferência mostra o efeito naquela conta (+ entrada / − saída).
  const signed =
    t.type === 'transfer' && !accountFilter ? t.amount : signedAmountFor(t, accountFilter)

  const details = t.crossTransfer
    ? t.crossTransfer.direction === 'out'
      ? `${origin} → outro ambiente`
      : `Outro ambiente → ${origin}`
    : t.type === 'transfer'
      ? `${origin} → ${destination}`
      : `${category?.name ?? 'Sem categoria'} · ${origin}`

  const dateHint =
    t.status === 'pending' && t.dueOn
      ? `vence ${formatDateBR(t.dueOn)}`
      : t.status === 'paid' && t.paidOn && t.paidOn !== t.occurredOn
        ? `lançada em ${formatDateBR(t.occurredOn)}`
        : null

  return (
    <div
      className={cn(
        'hover:bg-muted/40 grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 px-4 py-3 transition-colors duration-(--duration-fast) sm:gap-x-4 sm:px-5',
        canceled && 'opacity-70',
      )}
    >
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-lg',
          canceled ? 'bg-muted text-muted-foreground' : info.chip,
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
      </span>

      <div className="min-w-0">
        <p
          className={cn(
            'text-foreground font-medium break-words',
            canceled && 'text-muted-foreground line-through',
          )}
        >
          {t.description}
        </p>
        <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          <span className="sr-only">{info.label}. </span>
          {t.recurrenceId && (
            <span className="inline-flex items-center gap-1" title="Criada por uma recorrência">
              <Repeat className="size-3" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Recorrente</span>
            </span>
          )}
          <span className="break-words">{details}</span>
          {t.installment && (
            <span className="numeric">
              Parcela {t.installment.number}/{t.installment.count}
            </span>
          )}
          {isCardPurchase ? (
            <span className="bg-muted text-foreground/80 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium">
              <CreditCard className="size-3" aria-hidden="true" />
              Cartão · fatura {t.invoiceOn ? formatDateBR(t.invoiceOn) : ''}
            </span>
          ) : (
            <StatusLabel status={status} />
          )}
          {dateHint && <span>{dateHint}</span>}
          {t.reversalOf && (
            <span className="bg-muted text-foreground/80 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium">
              <Undo2 className="size-3" aria-hidden="true" />
              Estorno
            </span>
          )}
          {mei && t.type === 'income' && !canceled && (
            <>
              {t.revenueKind ? (
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 font-medium',
                    isRevenue(t.revenueKind)
                      ? 'bg-income-soft text-income-strong'
                      : 'bg-muted text-foreground/80',
                  )}
                >
                  {revenueKindShort[t.revenueKind]}
                  {!isRevenue(t.revenueKind) && ' · não é faturamento'}
                </span>
              ) : (
                <span className="bg-pending-soft text-pending-strong rounded px-1.5 py-0.5 font-medium">
                  A classificar
                </span>
              )}
              {mei.client && <span>{mei.client.name}</span>}
              {t.paymentMethod && <span>{paymentMethodLabels[t.paymentMethod]}</span>}
            </>
          )}
          {documents.length > 0 && (
            <span className="inline-flex items-center gap-1" title="Tem comprovante anexado">
              <Paperclip className="size-3" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">
                {documents.length === 1 ? 'Comprovante' : `${documents.length} documentos`}
              </span>
            </span>
          )}
        </p>
      </div>

      <p
        className={cn(
          'text-right text-base font-semibold',
          canceled ? 'text-muted-foreground line-through' : t.type !== 'transfer' && info.amount,
        )}
      >
        <MoneyValue
          cents={signed}
          signDisplay={t.type === 'transfer' && !accountFilter ? 'never' : 'always'}
          colorNegative={false}
        />
      </p>

      {canceled ? (
        <span className="size-8" aria-hidden="true" />
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Ações de “${t.description}”`}>
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {t.status === 'pending' && (
              <DropdownMenuItem onSelect={onMarkPaid}>
                <CheckCheck aria-hidden="true" />
                {t.type === 'income' ? 'Marcar como recebida' : 'Marcar como paga'}
              </DropdownMenuItem>
            )}
            {mei && t.type === 'income' && (
              <DropdownMenuItem onSelect={mei.onClassify}>
                <Tags aria-hidden="true" />
                Classificar recebimento
              </DropdownMenuItem>
            )}
            {!t.crossTransfer && (
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil aria-hidden="true" />
                Editar
              </DropdownMenuItem>
            )}
            {t.status === 'paid' && t.type !== 'transfer' && !t.reversalOf && (
              <DropdownMenuItem onSelect={onReverse}>
                <Undo2 aria-hidden="true" />
                Estornar
              </DropdownMenuItem>
            )}
            {documents.map((doc) => (
              <DropdownMenuItem key={doc.id} onSelect={() => void openDocument(doc)}>
                <FileText aria-hidden="true" />
                {documents.length === 1 ? 'Ver comprovante' : `Abrir “${doc.name}”`}
              </DropdownMenuItem>
            ))}
            {onAttach && (
              <DropdownMenuItem onSelect={onAttach}>
                <Paperclip aria-hidden="true" />
                Anexar comprovante
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" onSelect={onCancel}>
              <Ban aria-hidden="true" />
              Cancelar lançamento
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

function EmptyMonth({
  month,
  canCreate,
  onCreate,
}: {
  month: YearMonth
  canCreate: boolean
  onCreate: () => void
}) {
  return (
    <section
      aria-labelledby="mov-vazio"
      className="border-border bg-card rounded-xl border p-6 sm:p-10"
    >
      <h2 id="mov-vazio" className="font-display text-3xl leading-tight tracking-tight">
        Nada lançado em {formatYearMonthBR(month)}
      </h2>
      <p className="text-muted-foreground mt-3 max-w-lg">
        Registre o que entrou e o que saiu. Se ainda não foi pago, deixe como pendente: o lançamento
        aparece em “a pagar” e não mexe no saldo atual até você marcar como pago.
      </p>
      {canCreate ? (
        <Button size="lg" className="mt-6" onClick={onCreate}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Registrar movimentação
        </Button>
      ) : (
        <p className="text-muted-foreground mt-4 text-sm">
          Todas as contas estão arquivadas. Reative uma conta para registrar movimentações.
        </p>
      )}
    </section>
  )
}

function NoAccounts({ accountsLabel }: { accountsLabel: string }) {
  return (
    <section
      aria-labelledby="mov-sem-contas"
      className="border-border bg-card rounded-xl border p-6 sm:p-10"
    >
      <h2 id="mov-sem-contas" className="font-display text-3xl leading-tight tracking-tight">
        Primeiro, cadastre uma conta
      </h2>
      <p className="text-muted-foreground mt-3 max-w-lg">
        Toda movimentação sai de uma conta ou entra em uma conta. Cadastre onde o dinheiro está hoje
        e depois volte aqui.
      </p>
      <Button asChild size="lg" className="mt-6">
        <Link to="../contas">
          <Landmark data-icon="inline-start" aria-hidden="true" />
          Ir para {accountsLabel}
        </Link>
      </Button>
    </section>
  )
}

function TransactionsLoading() {
  return (
    <div role="status" aria-live="polite" className="grid gap-6">
      <span className="sr-only">Carregando movimentações…</span>
      <Skeleton className="bg-navy-900/90 h-32 rounded-xl" />
      <div className="border-border bg-card grid gap-5 rounded-xl border p-5">
        {[0, 1, 2, 3].map((i) => (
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

function TransactionsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="border-expense/30 bg-expense-soft flex flex-wrap items-center gap-4 rounded-xl border p-5"
    >
      <CircleAlert className="text-expense size-5" aria-hidden="true" />
      <p className="text-foreground flex-1 text-sm">{message}</p>
      <Button variant="outline" onClick={onRetry}>
        Tentar novamente
      </Button>
    </div>
  )
}
