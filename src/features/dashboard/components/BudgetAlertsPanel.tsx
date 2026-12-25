import { Link } from 'react-router'
import { CircleCheck } from 'lucide-react'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { negateCents } from '@/lib/finance/money'
import { budgetAlerts, type MonthBudget } from '@/features/planning/budget'
import { BudgetStatusBadge } from '@/features/planning/components/BudgetStatusBadge'

/**
 * Orçamento do mês na Visão geral: só as categorias estouradas ou perto do limite.
 * Sem limites definidos, convida a definir; com tudo em dia, diz isso.
 */
export function BudgetAlertsPanel({
  budget,
  monthLabel,
  planningPath,
}: {
  budget: MonthBudget
  monthLabel: string
  planningPath: string
}) {
  const alerts = budgetAlerts(budget)
  return (
    <section
      aria-labelledby="visao-orcamento"
      className="border-border bg-card rounded-xl border p-5 shadow-xs sm:p-6"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="visao-orcamento" className="text-lg font-semibold tracking-tight">
          Orçamento de {monthLabel}
        </h2>
        <Link
          to={planningPath}
          className="text-muted-foreground hover:text-foreground text-sm font-medium underline-offset-2 hover:underline"
        >
          {budget.lines.length === 0 ? 'Definir limites' : 'Ver orçamento'}
        </Link>
      </div>

      {budget.lines.length === 0 ? (
        <p className="text-muted-foreground mt-2 text-sm">
          Defina quanto quer gastar por mês em cada categoria e veja aqui quando estiver chegando
          perto.
        </p>
      ) : alerts.length === 0 ? (
        <p className="text-muted-foreground mt-2 flex items-center gap-2 text-sm">
          <CircleCheck className="text-income size-4" aria-hidden="true" />
          Todas as {budget.lines.length === 1
            ? 'categoria'
            : `${budget.lines.length} categorias`}{' '}
          com limite estão abaixo de 80%.
        </p>
      ) : (
        <ul aria-label="Categorias que pedem atenção" className="divide-border mt-3 divide-y">
          {alerts.map((line) => (
            <li
              key={line.categoryId}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm"
            >
              <span className="font-medium">{line.name}</span>
              <BudgetStatusBadge status={line.status} />
              <span className="text-muted-foreground ml-auto">
                <MoneyValue cents={line.spent} className="text-foreground font-semibold" /> de{' '}
                <MoneyValue cents={line.limit} />
                {' · '}
                {line.left >= 0 ? (
                  <>
                    sobram <MoneyValue cents={line.left} />
                  </>
                ) : (
                  <>
                    passou <MoneyValue cents={negateCents(line.left)} colorNegative={false} />
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
