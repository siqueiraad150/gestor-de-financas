import { useState } from 'react'
import { Link } from 'react-router'
import { CalendarCheck, CircleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { Button } from '@/components/ui/button'
import { negateCents, sumCents } from '@/lib/finance/money'
import { formatDateBR, yearMonthOf, type IsoDate } from '@/lib/finance/dates'
import { DUE_SOON_DAYS, type DueAgenda } from '@/features/dashboard/insights'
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
  today,
  transactionsPath,
  onChanged,
}: {
  agenda: DueAgenda
  today: IsoDate
  transactionsPath: string
  onChanged: () => Promise<void>
}) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const empty =
    agenda.overdue.length === 0 && agenda.dueToday.length === 0 && agenda.upcoming.length === 0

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
            busyId={busyId}
            onMarkPaid={markPaid}
            transactionsPath={transactionsPath}
          />
          <DueGroup
            id="vence-hoje"
            title="Vence hoje"
            tone="today"
            items={agenda.dueToday}
            busyId={busyId}
            onMarkPaid={markPaid}
            transactionsPath={transactionsPath}
          />
          <DueGroup
            id="proximos"
            title={`Próximos ${DUE_SOON_DAYS} dias`}
            tone="upcoming"
            items={agenda.upcoming}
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
  busyId,
  onMarkPaid,
  transactionsPath,
}: {
  id: string
  title: string
  tone: 'overdue' | 'today' | 'upcoming'
  items: Transaction[]
  busyId: string | null
  onMarkPaid: (t: Transaction) => void
  transactionsPath: string
}) {
  if (items.length === 0) return null
  // Total com sinal: o que entra (+) menos o que sai (−).
  const net = sumCents(items.map((t) => (t.type === 'income' ? t.amount : negateCents(t.amount))))
  const hidden = items.length - MAX_PER_GROUP
  const oldestMonth = yearMonthOf(items[0].dueOn ?? items[0].referenceOn)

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
          {title} ({items.length})
        </h3>
        <MoneyValue cents={net} signDisplay="always" colorNegative={false} className="text-xs" />
      </div>
      <ul className="divide-border mt-2 divide-y">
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
      {hidden > 0 && (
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
