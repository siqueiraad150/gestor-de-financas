import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import {
  Archive,
  ArrowLeft,
  Ban,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  MoreHorizontal,
  Pencil,
  Plus,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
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
import { negateCents } from '@/lib/finance/money'
import {
  addYearMonths,
  formatDateBR,
  formatYearMonthBR,
  todayInTimeZone,
  toYearMonth,
  yearMonthOf,
  type IsoDate,
  type YearMonth,
} from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import { setAccountArchived } from '@/features/accounts/api'
import type { Account, CardSettings } from '@/features/accounts/types'
import { CancelTransactionDialog } from '@/features/transactions/components/CancelTransactionDialog'
import { TransactionFormDialog } from '@/features/transactions/components/TransactionFormDialog'
import type { Category, Transaction } from '@/features/transactions/types'
import { CardFormDialog } from '@/features/cards/components/CardFormDialog'
import { InvoiceStatusBadge } from '@/features/cards/components/InvoiceStatusBadge'
import { PayInvoiceDialog } from '@/features/cards/components/PayInvoiceDialog'
import { cardOverview, invoiceInMonth, type Invoice } from '@/features/cards/invoice'
import { useCardsData } from '@/features/cards/useCardsData'

type CardAccount = Account & { card: CardSettings }
type TxForm = { open: false } | { open: true; transaction?: Transaction }

function monthParam(value: string | null): YearMonth | null {
  if (!value) return null
  try {
    return toYearMonth(value)
  } catch {
    return null
  }
}

export function CardRoute() {
  const workspace = useCurrentWorkspace()
  const { cardId } = useParams()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const { state, reload, retry } = useCardsData(workspace.id, today)
  const cardsPath = `/app/${workspace.id}/cartoes`

  const card =
    state.status === 'ready'
      ? state.data.accounts.find((a): a is CardAccount => a.id === cardId && a.card !== null)
      : undefined

  return (
    <>
      <Link
        to={cardsPath}
        className="text-muted-foreground hover:text-foreground mb-4 inline-flex items-center gap-1.5 text-sm font-medium"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Cartões
      </Link>

      {state.status === 'loading' && (
        <div role="status" className="grid gap-4">
          <span className="sr-only">Carregando fatura…</span>
          <Skeleton className="h-12 w-64" />
          <Skeleton className="bg-navy-900/90 h-32 rounded-xl" />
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
      {state.status === 'ready' && !card && (
        <section className="border-border bg-card rounded-xl border p-6 sm:p-10">
          <h1 className="font-display text-3xl tracking-tight">Cartão não encontrado</h1>
          <p className="text-muted-foreground mt-3">
            Ele pode ser de outro ambiente ou o endereço está incompleto.
          </p>
          <Button asChild className="mt-6">
            <Link to={cardsPath}>Ver cartões</Link>
          </Button>
        </section>
      )}
      {state.status === 'ready' && card && (
        <CardDetail
          card={card}
          accounts={state.data.accounts}
          categories={state.data.categories}
          transactions={state.data.cardTransactions}
          today={today}
          workspaceId={workspace.id}
          eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
          reload={reload}
        />
      )}
    </>
  )
}

function CardDetail({
  card,
  accounts,
  categories,
  transactions,
  today,
  workspaceId,
  eyebrow,
  reload,
}: {
  card: CardAccount
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  today: IsoDate
  workspaceId: string
  eyebrow: string
  reload: () => Promise<void>
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [txForm, setTxForm] = useState<TxForm>({ open: false })
  const [canceling, setCanceling] = useState<Transaction | null>(null)
  const [paying, setPaying] = useState<Invoice | null>(null)
  const [editing, setEditing] = useState(false)
  const [archiving, setArchiving] = useState(false)

  const overview = cardOverview(card, transactions, today)
  // Sem mês no endereço: a fatura que precisa de atenção (a pagar) ou a aberta.
  const defaultMonth = yearMonthOf((overview.toPay ?? overview.current).dueOn)
  const month = monthParam(searchParams.get('fatura')) ?? defaultMonth
  const invoice = invoiceInMonth(overview.invoices, month, card.card, today)
  const archived = card.archivedAt !== null
  const categoriesById = new Map(categories.map((c) => [c.id, c]))

  function goTo(next: YearMonth) {
    setSearchParams(
      (params) => {
        const copy = new URLSearchParams(params)
        if (next === defaultMonth) copy.delete('fatura')
        else copy.set('fatura', next)
        return copy
      },
      { replace: true },
    )
  }

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title={card.name}
        description={
          <>
            Fecha dia {card.card.closingDay} e vence dia {card.card.dueDay}.
            {card.card.limit !== null && overview.usage.available !== null && (
              <>
                {' '}
                Limite disponível:{' '}
                <MoneyValue cents={overview.usage.available} className="text-foreground" /> de{' '}
                <MoneyValue cents={card.card.limit} />.
              </>
            )}
            {archived && ' Cartão arquivado: não recebe novas compras.'}
          </>
        }
        actions={
          <>
            {!archived && (
              <Button size="lg" onClick={() => setTxForm({ open: true })}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                Nova compra
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon-lg" aria-label={`Opções de ${card.name}`}>
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditing(true)}>
                  <Pencil aria-hidden="true" />
                  Editar cartão
                </DropdownMenuItem>
                {!archived && (
                  <DropdownMenuItem onSelect={() => setArchiving(true)}>
                    <Archive aria-hidden="true" />
                    Arquivar cartão
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <nav aria-label="Fatura" className="mt-6 flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="Fatura anterior"
          onClick={() => goTo(addYearMonths(month, -1))}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <h2
          aria-live="polite"
          className="font-display min-w-56 text-center text-2xl tracking-tight"
        >
          Fatura de {formatYearMonthBR(yearMonthOf(invoice.dueOn))}
        </h2>
        <Button
          variant="outline"
          size="icon"
          aria-label="Próxima fatura"
          onClick={() => goTo(addYearMonths(month, 1))}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
        <InvoiceStatusBadge status={invoice.status} partial={invoice.paid > 0} />
        {month !== defaultMonth && (
          <Button variant="ghost" size="sm" onClick={() => goTo(defaultMonth)}>
            Voltar para a fatura atual
          </Button>
        )}
      </nav>

      <div className="mt-6 grid gap-6">
        <InvoiceStrip invoice={invoice} onPay={() => setPaying(invoice)} />

        <section aria-labelledby="fatura-compras">
          <h2 id="fatura-compras" className="text-muted-foreground mb-2 text-sm font-medium">
            Compras ({invoice.purchases.length})
          </h2>
          {invoice.purchases.length === 0 ? (
            <p className="border-border bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-sm">
              Nenhuma compra nesta fatura.
              {invoice.status === 'open' &&
                !archived &&
                ' Compras feitas até a véspera do fechamento entram aqui.'}
            </p>
          ) : (
            <ul className="border-border bg-card divide-border divide-y overflow-hidden rounded-xl border shadow-xs">
              {invoice.purchases.map((t) => (
                <li
                  key={t.id}
                  aria-label={t.description}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 px-4 py-3 sm:gap-x-4 sm:px-5"
                >
                  <span className="text-muted-foreground numeric w-12 text-xs">
                    {formatDateBR(t.occurredOn).slice(0, 5)}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium break-words">{t.description}</p>
                    <p className="text-muted-foreground flex flex-wrap gap-x-2 text-xs">
                      <span>
                        {t.categoryId
                          ? (categoriesById.get(t.categoryId)?.name ?? 'Sem categoria')
                          : 'Sem categoria'}
                      </span>
                      {t.installment && (
                        <span className="numeric">
                          Parcela {t.installment.number}/{t.installment.count}
                        </span>
                      )}
                    </p>
                  </div>
                  <MoneyValue
                    cents={negateCents(t.amount)}
                    colorNegative={false}
                    className="text-expense font-semibold"
                  />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Ações de “${t.description}”`}
                      >
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setTxForm({ open: true, transaction: t })}>
                        <Pencil aria-hidden="true" />
                        Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={() => setCanceling(t)}>
                        <Ban aria-hidden="true" />
                        {t.installment ? 'Cancelar compra (todas as parcelas)' : 'Cancelar compra'}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          )}
        </section>

        {invoice.payments.length > 0 && (
          <section aria-labelledby="fatura-pagamentos">
            <h2 id="fatura-pagamentos" className="text-muted-foreground mb-2 text-sm font-medium">
              Pagamentos ({invoice.payments.length})
            </h2>
            <ul className="border-border bg-card divide-border divide-y rounded-xl border">
              {invoice.payments.map((t) => (
                <li
                  key={t.id}
                  aria-label={t.description}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <span className="flex items-center gap-2 text-sm">
                    <Wallet className="text-muted-foreground size-4" aria-hidden="true" />
                    {formatDateBR(t.paidOn ?? t.occurredOn)} · de{' '}
                    {accounts.find((a) => a.id === t.accountId)?.name ?? 'conta'}
                  </span>
                  <MoneyValue cents={t.amount} className="font-semibold" />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <TransactionFormDialog
        open={txForm.open}
        onOpenChange={(open) => !open && setTxForm({ open: false })}
        workspaceId={workspaceId}
        today={today}
        accounts={accounts}
        categories={categories}
        transaction={txForm.open ? txForm.transaction : undefined}
        defaultAccountId={card.id}
        onSaved={reload}
      />
      <CancelTransactionDialog
        transaction={canceling}
        onOpenChange={(open) => !open && setCanceling(null)}
        onCanceled={reload}
      />
      <PayInvoiceDialog
        invoice={paying}
        onOpenChange={(open) => !open && setPaying(null)}
        workspaceId={workspaceId}
        today={today}
        card={card}
        accounts={accounts}
        onPaid={reload}
      />
      <CardFormDialog
        open={editing}
        onOpenChange={setEditing}
        workspaceId={workspaceId}
        today={today}
        card={card}
        onSaved={reload}
      />
      <ArchiveCardDialog
        card={archiving ? card : null}
        owed={overview.usage.used}
        onOpenChange={setArchiving}
        onArchived={reload}
      />
    </>
  )
}

function InvoiceStrip({ invoice, onPay }: { invoice: Invoice; onPay: () => void }) {
  return (
    <section
      aria-labelledby="fatura-resumo"
      className="bg-navy-900 bg-dots overflow-hidden rounded-xl text-white"
    >
      <h2 id="fatura-resumo" className="sr-only">
        Resumo da fatura
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <dl className="grid flex-1 grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-white/75">Total da fatura</dt>
            <dd className="mt-1 text-xl font-semibold sm:text-2xl">
              <MoneyValue cents={invoice.total} colorNegative={false} />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-white/75">Pago</dt>
            <dd className="mt-1 text-xl font-semibold sm:text-2xl">
              <MoneyValue cents={invoice.paid} colorNegative={false} />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-white/75">Falta pagar</dt>
            <dd className="mt-1 text-xl font-semibold sm:text-2xl">
              <MoneyValue cents={invoice.remaining} colorNegative={false} />
            </dd>
          </div>
        </dl>
        {invoice.remaining > 0 && (
          <Button variant="secondary" size="lg" onClick={onPay}>
            Pagar fatura
          </Button>
        )}
      </div>
      <p className="border-t border-white/10 px-5 py-2 text-xs text-white/70">
        Fecha em {formatDateBR(invoice.closingOn)} e vence em {formatDateBR(invoice.dueOn)}.
        {invoice.creditApplied > 0 && (
          <>
            {' '}
            Crédito de faturas anteriores abatido:{' '}
            <MoneyValue cents={invoice.creditApplied} colorNegative={false} />.
          </>
        )}
      </p>
    </section>
  )
}

function ArchiveCardDialog({
  card,
  owed,
  onOpenChange,
  onArchived,
}: {
  card: CardAccount | null
  owed: number
  onOpenChange: (open: boolean) => void
  onArchived: () => Promise<void>
}) {
  const [submitting, setSubmitting] = useState(false)
  async function confirm(event: React.MouseEvent) {
    event.preventDefault()
    if (!card) return
    setSubmitting(true)
    const result = await setAccountArchived(card.id, true)
    setSubmitting(false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await onArchived()
    toast.success('Cartão arquivado')
    onOpenChange(false)
  }
  return (
    <AlertDialog open={!!card} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Arquivar “{card?.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            O cartão não recebe novas compras. Compras, faturas e pagamentos continuam no histórico,
            e você pode reativá-lo depois.
            {owed > 0 && ' Atenção: ainda há valor devido neste cartão.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Manter</AlertDialogCancel>
          <AlertDialogAction disabled={submitting} aria-busy={submitting} onClick={confirm}>
            {submitting ? 'Arquivando…' : 'Arquivar cartão'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
