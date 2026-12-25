import { Link } from 'react-router'
import { CreditCard } from 'lucide-react'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { formatDateBR, type IsoDate } from '@/lib/finance/dates'
import type { Account, CardSettings } from '@/features/accounts/types'
import type { Transaction } from '@/features/transactions/types'
import { InvoiceStatusBadge } from '@/features/cards/components/InvoiceStatusBadge'
import { cardOverview } from '@/features/cards/invoice'

type CardAccount = Account & { card: CardSettings }

/**
 * Cartões ativos: fatura aberta, a próxima a pagar e o limite disponível.
 * Fica separado do saldo: dívida de cartão não é dinheiro disponível.
 */
export function CardsPanel({
  accounts,
  cardTransactions,
  today,
  cardsPath,
}: {
  accounts: Account[]
  cardTransactions: Transaction[]
  today: IsoDate
  cardsPath: string
}) {
  const cards = accounts
    .filter((a): a is CardAccount => a.card !== null && a.archivedAt === null)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  if (cards.length === 0) return null

  return (
    <section
      aria-labelledby="visao-cartoes"
      className="border-border bg-card rounded-xl border p-5 shadow-xs sm:p-6"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="visao-cartoes" className="text-lg font-semibold tracking-tight">
          Cartões
        </h2>
        <Link
          to={cardsPath}
          className="text-muted-foreground hover:text-foreground text-sm font-medium underline-offset-2 hover:underline"
        >
          Ver faturas
        </Link>
      </div>
      <ul className="divide-border mt-3 divide-y">
        {cards.map((card) => {
          const { current, toPay, usage } = cardOverview(card, cardTransactions, today)
          return (
            <li
              key={card.id}
              aria-label={card.name}
              className="grid gap-x-6 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center"
            >
              <Link
                to={`${cardsPath}/${card.id}`}
                className="flex items-center gap-2 font-medium underline-offset-2 hover:underline"
              >
                <CreditCard className="text-muted-foreground size-4" aria-hidden="true" />
                {card.name}
              </Link>
              <p className="text-sm">
                <span className="text-muted-foreground">Aberta </span>
                <MoneyValue cents={current.total} className="font-semibold" />
                <span className="text-muted-foreground numeric text-xs">
                  {' '}
                  · fecha {formatDateBR(current.closingOn).slice(0, 5)}
                </span>
              </p>
              <p className="flex items-center gap-1.5 text-sm">
                {toPay ? (
                  <>
                    <span className="text-muted-foreground">A pagar</span>
                    <MoneyValue cents={toPay.remaining} className="font-semibold" />
                    <InvoiceStatusBadge status={toPay.status} />
                  </>
                ) : (
                  <span className="text-muted-foreground">Nada a pagar agora</span>
                )}
              </p>
              <p className="text-sm">
                {usage.available !== null ? (
                  <>
                    <span className="text-muted-foreground">Disponível </span>
                    <MoneyValue cents={usage.available} className="font-semibold" />
                  </>
                ) : (
                  <span className="text-muted-foreground">Sem limite informado</span>
                )}
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
