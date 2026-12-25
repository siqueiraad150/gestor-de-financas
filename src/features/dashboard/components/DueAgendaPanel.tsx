import { useState } from 'react'
import { Link } from 'react-router'
import { CalendarCheck, CircleAlert, CreditCard } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { Button } from '@/components/ui/button'
import { negateCents, sumCents } from '@/lib/finance/money'
import { formatDateBR, yearMonthOf, type IsoDate } from '@/lib/finance/dates'
import {
  DUE_SOON_DAYS,
  type DueAgenda,
  type InvoiceAgenda,
  type InvoiceDue,
} from '@/features/dashboard/insights'
import { markTransactionPaid } from '@/features/transactions/api'
import { transactionTypeInfo } from '@/features/transactions/typeInfo'
import type { Transaction } from '@/features/transactions/types'

/** Quantas linhas por grupo antes de mandar para Movimentações. */
const MAX_PER_GROUP = 5

/**
 * Agenda de vencimentos: vencidas (de qualquer mês), hoje e próximos dias.
 * Urgência em texto + ícone, não só cor. Ação rápida: marcar como paga/recebida hoje.
 */
export function DueAgendaPanel({
  agenda,
  invoices = { overdue: [], dueToday: [], upcoming: [] },
  today,
  transactionsPath,
  cardsPath,
  onChanged,
}: {
  agenda: DueAgenda
  /** Faturas de cartão fechadas e ainda a pagar. */
  invoices?: InvoiceAgenda
  today: IsoDate
  transactionsPath: string
  cardsPath: string
  onChanged: () => Promise<void>
}) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const empty =
    agenda.overdue.length === 0 &&
    agenda.dueToday.length === 0 &&
    agenda.upcoming.length === 0 &&
    invoices.overdue.length === 0 &&
    invoices.dueToday.length === 0 &&
    invoices.upcoming.length === 0

  async function markPaid(t: Transaction) {
    setBusyId(t.id)
    const result = await markTransactionPaid(t.id, today)
    if (result.ok) {
      await onChanged()
      toast.success(
        t.type === 'income' ? `“${t.description}” recebida hoje` : `“${t.description}” paga hoje`,
      )
    } else {
      toast.error(result.message)
    }
    setBusyId(null)
  }

  return (
    <section
      aria-labelledby="visao-vencimentos"
      className="border-border bg-card self-start rounded-xl border p-5 shadow-xs sm:p-6 lg:col-start-2 lg:row-start-1"
    >
      <h2 id="visao-vencimentos" className="text-lg font-semibold tracking-tight">
        Vencimentos
      </h2>
      <p className="text-muted-foreground text-sm">
        Pendências vencidas e dos próximos {DUE_SOON_DAYS} dias.
      </p>

      {empty ? (
        <div className="mt-5 flex items-start gap-3">
          <span className="bg-income-soft text-income grid size-9 shrink-0 place-items-center rounded-lg">
            <CalendarCheck className="size-4.5" aria-hidden="true" />
          </span>
          <p className="text-muted-foreground text-sm">
            Nada vencido nem vencendo nos próximos {DUE_SOON_DAYS} dias. Lançamentos pendentes com
            vencimento aparecem aqui.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid gap-5">
          <DueGroup
            id="vencidas"
            title="Vencidas"
            tone="overdue"
            items={agenda.overdue}
            invoices={invoices.overdue}
            cardsPath={cardsPath}
            busyId={busyId}
            onMarkPaid={markPaid}
            transactionsPath={transactionsPath}
          />
          <DueGroup
            id="vence-hoje"
            title="Vence hoje"
            tone="today"
            items={agenda.dueToday}
            invoices={invoices.dueToday}
            cardsPath={cardsPath}
            busyId={busyId}
            onMarkPaid={markPaid}
            transactionsPath={transactionsPath}
          />
          <DueGroup
            id="proximos"
            title={`Próximos ${DUE_SOON_DAYS} dias`}
            tone="upcoming"
            items={agenda.upcoming}
            invoices={invoices.upcoming}
            cardsPath={cardsPath}
            busyId={busyId}
            onMarkPaid={markPaid}
            transactionsPath={transactionsPath}
          />
        </div>
      )}
    </section>
  )
}

function DueGroup({
  id,
  title,
  tone,
  items,
  invoices,
  cardsPath,
  busyId,
  onMarkPaid,
  transactionsPath,
}: {
  id: string
  title: string
  tone: 'overdue' | 'today' | 'upcoming'
  items: Transaction[]
  invoices: InvoiceDue[]
  cardsPath: string
  busyId: string | null
  onMarkPaid: (t: Transaction) => void
  transactionsPath: string
}) {
  if (items.length === 0 && invoices.length === 0) return null
  // Total com sinal: o que entra (+) menos o que sai (−), incluindo faturas a pagar.
  const net = sumCents([
    ...items.map((t) => (t.type === 'income' ? t.amount : negateCents(t.amount))),
    ...invoices.map((d) => negateCents(d.invoice.remaining)),
  ])
  const hidden = items.length - MAX_PER_GROUP
  const oldestMonth = items.length > 0 ? yearMonthOf(items[0].dueOn ?? items[0].referenceOn) : null

  return (
    <section aria-labelledby={`agenda-${id}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h3
          id={`agenda-${id}`}
          className={cn(
            'flex items-center gap-1.5 text-sm font-semibold',
            tone === 'overdue' && 'text-expense-strong',
            tone === 'today' && 'text-pending-strong',
          )}
        >
          {tone === 'overdue' && <CircleAlert className="size-4" aria-hidden="true" />}
          {title} ({items.length + invoices.length})
        </h3>
        <MoneyValue cents={net} signDisplay="always" colorNegative={false} className="text-xs" />
      </div>
      <ul className="divide-border mt-2 divide-y">
        {invoices.map(({ cardId, cardName, invoice }) => (
          <li
            key={`${cardId}-${invoice.dueOn}`}
            aria-label={`Fatura ${cardName}`}
            className="flex items-center gap-3 py-2.5"
          >
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm font-medium break-words">
                <CreditCard className="text-muted-foreground size-3.5" aria-hidden="true" />
                Fatura {cardName}
              </p>
              <p className="text-muted-foreground text-xs">
                Cartão · vence {formatDateBR(invoice.dueOn)}
                {invoice.paid > 0 && ' · paga em parte'}
              </p>
            </div>
            <MoneyValue
              cents={negateCents(invoice.remaining)}
              signDisplay="always"
              colorNegative={false}
              className="text-expense text-sm font-semibold"
            />
            <Button asChild variant="outline" size="sm">
              <Link
                to={`${cardsPath}/${cardId}?fatura=${yearMonthOf(invoice.dueOn)}`}
                aria-label={`Pagar fatura de ${cardName}`}
              >
                Pagar
              </Link>
            </Button>
          </li>
        ))}
        {items.slice(0, MAX_PER_GROUP).map((t) => {
          const income = t.type === 'income'
          return (
            <li key={t.id} aria-label={t.description} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium break-words">{t.description}</p>
                <p className="text-muted-foreground text-xs">
                  {transactionTypeInfo[t.type].label} · vence {formatDateBR(t.dueOn!)}
                </p>
              </div>
              <MoneyValue
                cents={income ? t.amount : negateCents(t.amount)}
                signDisplay="always"
                colorNegative={false}
                className={cn('text-sm font-semibold', income ? 'text-income' : 'text-expense')}
              />
              <Button
                variant="outline"
                size="sm"
                disabled={busyId !== null}
                aria-busy={busyId === t.id}
                aria-label={`${income ? 'Marcar como recebida' : 'Marcar como paga'}: ${t.description}`}
                onClick={() => onMarkPaid(t)}
              >
                {income ? 'Recebi' : 'Paguei'}
              </Button>
            </li>
          )
        })}
      </ul>
      {hidden > 0 && oldestMonth && (
        <Link
          to={`${transactionsPath}?mes=${oldestMonth}`}
          className="text-muted-foreground hover:text-foreground mt-1 inline-block text-xs font-medium underline-offset-2 hover:underline"
        >
          e mais {hidden} em Movimentações
        </Link>
      )}
    </section>
  )
}
