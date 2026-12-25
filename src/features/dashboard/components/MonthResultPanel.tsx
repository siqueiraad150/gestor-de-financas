import { Link } from 'react-router'
import { motion } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { negateCents, type Cents } from '@/lib/finance/money'
import type { MonthSummary } from '@/features/transactions/rules'
import type { CategorySlice } from '@/features/dashboard/insights'

const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })
const grow = { duration: 0.6, ease: [0.23, 1, 0.32, 1] as const }

/**
 * Resultado do mês em regime de caixa: entrou × saiu, com barras comparativas
 * (rótulo e valor sempre em texto) e as maiores categorias de despesa paga.
 */
export function MonthResultPanel({
  monthLabel,
  summary,
  categories,
  transactionsPath,
}: {
  monthLabel: string
  summary: MonthSummary
  categories: { total: Cents; slices: CategorySlice[] }
  transactionsPath: string
}) {
  const largest = Math.max(summary.incomePaid, summary.expensePaid)
  const width = (value: Cents) => (largest > 0 ? `${(value / largest) * 100}%` : '0%')
  const nothingYet =
    summary.incomePaid === 0 &&
    summary.expensePaid === 0 &&
    summary.incomePending === 0 &&
    summary.expensePending === 0

  return (
    <section
      aria-labelledby="visao-resultado"
      className="border-border bg-card self-start rounded-xl border p-5 shadow-xs sm:p-6 lg:col-start-1 lg:row-start-1"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="visao-resultado" className="text-lg font-semibold tracking-tight">
          Resultado de {monthLabel}
        </h2>
        <Link
          to={transactionsPath}
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/40 inline-flex items-center gap-1 rounded-sm text-sm font-medium focus-visible:ring-3 focus-visible:outline-none"
        >
          Ver movimentações
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      {nothingYet ? (
        <p className="text-muted-foreground mt-4 text-sm">
          Nada lançado neste mês ainda. Ao registrar receitas e despesas, o resultado aparece aqui.
        </p>
      ) : (
        <>
          <dl className="mt-5 grid gap-4">
            <ResultBar
              label="Recebido"
              cents={summary.incomePaid}
              width={width(summary.incomePaid)}
              barClass="bg-income"
            />
            <ResultBar
              label="Pago"
              cents={negateCents(summary.expensePaid)}
              width={width(summary.expensePaid)}
              barClass="bg-expense"
            />
            <div className="border-border flex items-baseline justify-between gap-4 border-t pt-4">
              <dt className="font-medium">Resultado</dt>
              <dd className="text-2xl font-semibold tracking-tight">
                <MoneyValue cents={summary.result} />
              </dd>
            </div>
          </dl>
          <p className="text-muted-foreground mt-1 text-xs">
            Pela data do pagamento. Ainda no mês: a receber{' '}
            <MoneyValue cents={summary.incomePending} className="text-foreground" />, a pagar{' '}
            <MoneyValue cents={summary.expensePending} className="text-foreground" />.
          </p>
        </>
      )}

      {categories.slices.length > 0 && (
        <div className="border-border mt-6 border-t pt-5">
          <h3 className="text-sm font-medium">Para onde foi o dinheiro</h3>
          <ul className="mt-3 grid gap-3">
            {categories.slices.map((slice) => (
              <li key={slice.categoryId ?? slice.name} className="grid gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 break-words">{slice.name}</span>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {percent.format(slice.share)}
                  </span>
                  <MoneyValue cents={slice.total} className="ml-auto shrink-0 font-medium" />
                </div>
                <div className="bg-muted h-1.5 overflow-hidden rounded-full" aria-hidden="true">
                  <motion.div
                    className="bg-expense/70 h-full rounded-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${slice.share * 100}%` }}
                    transition={grow}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function ResultBar({
  label,
  cents,
  width,
  barClass,
}: {
  label: string
  cents: Cents
  width: string
  barClass: string
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-muted-foreground text-sm">{label}</dt>
        <dd className="font-semibold">
          <MoneyValue cents={cents} colorNegative={false} />
        </dd>
      </div>
      <div className="bg-muted h-2 overflow-hidden rounded-full" aria-hidden="true">
        <motion.div
          className={cn('h-full rounded-full', barClass)}
          initial={{ width: 0 }}
          animate={{ width }}
          transition={grow}
        />
      </div>
    </div>
  )
}
