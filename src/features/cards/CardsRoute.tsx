import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronRight, CircleAlert, CreditCard, Plus, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { negateCents } from '@/lib/finance/money'
import { formatDateBR, todayInTimeZone, type IsoDate } from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import { setAccountArchived } from '@/features/accounts/api'
import type { Account, CardSettings } from '@/features/accounts/types'
import type { Transaction } from '@/features/transactions/types'
import { CardFormDialog } from '@/features/cards/components/CardFormDialog'
import { InvoiceStatusBadge } from '@/features/cards/components/InvoiceStatusBadge'
import { cardOverview } from '@/features/cards/invoice'
import { useCardsData } from '@/features/cards/useCardsData'

type CardAccount = Account & { card: CardSettings }
const asCards = (accounts: Account[]) =>
  accounts
    .filter((a): a is CardAccount => a.card !== null)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

export function CardsRoute() {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const { state, reload, retry } = useCardsData(workspace.id, today)
  const [formOpen, setFormOpen] = useState(false)

  const cards = state.status === 'ready' ? asCards(state.data.accounts) : []
  const active = cards.filter((c) => c.archivedAt === null)
  const archived = cards.filter((c) => c.archivedAt !== null)

  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title="Cartões"
        description="Compras no cartão contam como despesa na data da compra. A fatura junta as compras, e o pagamento dela sai de uma conta sua, sem contar a despesa duas vezes."
        actions={
          active.length > 0 && (
            <Button size="lg" onClick={() => setFormOpen(true)}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Novo cartão
            </Button>
          )
        }
      />

      <div className="mt-8">
        {state.status === 'loading' && (
          <div role="status" className="grid gap-4">
            <span className="sr-only">Carregando cartões…</span>
            <Skeleton className="h-36 rounded-xl" />
            <Skeleton className="h-36 rounded-xl" />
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
        {state.status === 'ready' &&
          (active.length === 0 && archived.length === 0 ? (
            <EmptyCards onCreate={() => setFormOpen(true)} />
          ) : (
            <div className="grid gap-8">
              {active.length === 0 ? (
                <p className="border-border bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-sm">
                  Nenhum cartão ativo. Os arquivados estão abaixo.
                </p>
              ) : (
                <ul className="grid gap-4" aria-label="Cartões ativos">
                  {active.map((card) => (
                    <CardSummary
                      key={card.id}
                      card={card}
                      transactions={state.data.cardTransactions}
                      today={today}
                      path={`/app/${workspace.id}/cartoes/${card.id}`}
                    />
                  ))}
                </ul>
              )}
              {archived.length > 0 && <ArchivedCards cards={archived} reload={reload} />}
            </div>
          ))}
      </div>

      <CardFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        workspaceId={workspace.id}
        today={today}
        onSaved={reload}
      />
    </>
  )
}

function CardSummary({
  card,
  transactions,
  today,
  path,
}: {
  card: CardAccount
  transactions: Transaction[]
  today: IsoDate
  path: string
}) {
  const { current, toPay, usage } = cardOverview(card, transactions, today)
  return (
    <li
      aria-label={card.name}
      className="border-border bg-card relative rounded-xl border shadow-xs transition-shadow duration-(--duration-fast) focus-within:shadow-md hover:shadow-md"
    >
      <div className="grid gap-5 p-5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center sm:p-6">
        <div className="flex items-center gap-3">
          <span className="bg-navy-900 grid size-10 shrink-0 place-items-center rounded-lg text-white">
            <CreditCard className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-semibold break-words">
              {/* Link cobre o cartão inteiro; o texto continua sendo o nome acessível. */}
              <Link to={path} className="after:absolute after:inset-0 focus-visible:outline-none">
                {card.name}
              </Link>
            </h2>
            <p className="text-muted-foreground text-xs">
              Fecha dia {card.card.closingDay} · vence dia {card.card.dueDay}
            </p>
          </div>
        </div>

        <div>
          <p className="text-muted-foreground text-xs">Fatura aberta</p>
          <p className="text-lg font-semibold">
            <MoneyValue cents={current.total} />
          </p>
          <p className="text-muted-foreground numeric text-xs">
            fecha em {formatDateBR(current.closingOn)}
          </p>
        </div>

        <div>
          <p className="text-muted-foreground text-xs">A pagar</p>
          {toPay ? (
            <>
              <p className="text-lg font-semibold">
                <MoneyValue cents={toPay.remaining} />
              </p>
              <p className="flex flex-wrap items-center gap-1.5 text-xs">
                <InvoiceStatusBadge status={toPay.status} partial={toPay.paid > 0} />
                <span className="text-muted-foreground numeric">
                  vence {formatDateBR(toPay.dueOn)}
                </span>
              </p>
            </>
          ) : (
            <p className="text-muted-foreground text-sm">Nenhuma fatura fechada em aberto</p>
          )}
        </div>

        <ChevronRight className="text-muted-foreground hidden size-5 sm:block" aria-hidden="true" />
      </div>

      {usage.available !== null && card.card.limit !== null && (
        <div className="border-border border-t px-5 py-3 sm:px-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span className="text-muted-foreground">
              Limite usado <MoneyValue cents={usage.used} className="text-foreground" /> de{' '}
              <MoneyValue cents={card.card.limit} />
            </span>
            <span className={cn('font-medium', usage.available < 0 && 'text-expense-strong')}>
              {usage.available < 0 ? (
                <>
                  Acima do limite em <MoneyValue cents={negateCents(usage.available)} />
                </>
              ) : (
                <>
                  Disponível <MoneyValue cents={usage.available} />
                </>
              )}
            </span>
          </div>
          <div className="bg-muted mt-2 h-1.5 overflow-hidden rounded-full" role="presentation">
            <div
              className={cn(
                'h-full rounded-full',
                (usage.share ?? 0) >= 0.9 ? 'bg-expense' : 'bg-workspace',
              )}
              style={{ width: `${Math.round((usage.share ?? 0) * 100)}%` }}
            />
          </div>
        </div>
      )}
    </li>
  )
}

function ArchivedCards({ cards, reload }: { cards: CardAccount[]; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null)
  async function unarchive(card: CardAccount) {
    setBusy(card.id)
    const result = await setAccountArchived(card.id, false)
    setBusy(null)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await reload()
    toast.success('Cartão reativado')
  }
  return (
    <section aria-labelledby="cartoes-arquivados">
      <h2 id="cartoes-arquivados" className="text-muted-foreground mb-2 text-sm font-medium">
        Cartões arquivados ({cards.length})
      </h2>
      <ul className="border-border bg-card divide-border divide-y rounded-xl border">
        {cards.map((card) => (
          <li key={card.id} className="flex items-center justify-between gap-3 px-5 py-3">
            <span className="text-muted-foreground">{card.name}</span>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy !== null}
              aria-label={`Reativar ${card.name}`}
              onClick={() => unarchive(card)}
            >
              <RotateCcw data-icon="inline-start" aria-hidden="true" />
              Reativar
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function EmptyCards({ onCreate }: { onCreate: () => void }) {
  return (
    <section
      aria-labelledby="cartoes-vazio"
      className="border-border bg-card rounded-xl border p-6 sm:p-10"
    >
      <h2 id="cartoes-vazio" className="font-display text-3xl leading-tight tracking-tight">
        Nenhum cartão cadastrado
      </h2>
      <p className="text-muted-foreground mt-3 max-w-lg">
        Cadastre o cartão com o dia de fechamento e o de vencimento. Cada compra entra na fatura
        certa, e você vê quanto vai pagar antes de a fatura chegar.
      </p>
      <Button size="lg" className="mt-6" onClick={onCreate}>
        <Plus data-icon="inline-start" aria-hidden="true" />
        Cadastrar cartão
      </Button>
    </section>
  )
}
