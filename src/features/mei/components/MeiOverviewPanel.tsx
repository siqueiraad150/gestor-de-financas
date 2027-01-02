import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, CalendarClock } from 'lucide-react'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateBR, formatYearMonthBR, toYearMonth, type IsoDate } from '@/lib/finance/dates'
import { listObligations } from '@/features/mei/api'
import { LimitMeter } from '@/features/mei/components/LimitMeter'
import {
  obligationStateLabels,
  yearSchedule,
  type ScheduledObligation,
} from '@/features/mei/obligations'
import { parameterOn } from '@/features/mei/revenue'
import type { Obligation } from '@/features/mei/types'
import { useMeiYear } from '@/features/mei/useMeiYear'

const title = (o: ScheduledObligation) =>
  o.kind === 'das'
    ? `DAS de ${formatYearMonthBR(toYearMonth(o.referenceOn.slice(0, 7)))}`
    : `DASN-SIMEI de ${o.referenceOn.slice(0, 4)}`

/** Visão geral do MEI: faturamento do ano frente ao teto e as próximas obrigações em aberto. */
export function MeiOverviewPanel({ workspaceId, today }: { workspaceId: string; today: IsoDate }) {
  const year = Number(today.slice(0, 4))
  const { state } = useMeiYear(workspaceId, year)
  const [records, setRecords] = useState<Obligation[] | null>(null)
  useEffect(() => {
    let active = true
    void listObligations(workspaceId).then((r) => active && setRecords(r.ok ? r.data : []))
    return () => {
      active = false
    }
  }, [workspaceId])

  if (state.status === 'error') return null
  if (state.status === 'loading' || records === null) {
    return (
      <div role="status">
        <span className="sr-only">Carregando faturamento…</span>
        <Skeleton className="h-36 rounded-xl" />
      </div>
    )
  }
  const { revenue, params, profile } = state.data
  const limit = parameterOn(params, 'mei_annual_revenue_limit', today)
  const dasDay = parameterOn(params, 'das_due_day', today)
  const dasnDay = parameterOn(params, 'dasn_simei_due_month_day', today)
  const open =
    dasDay && dasnDay
      ? yearSchedule(
          year,
          records,
          today,
          { dasDueDay: dasDay.value, dasnMonthDay: dasnDay.value },
          profile?.openedOn ?? null,
        )
          .filter((o) => o.state !== 'done')
          .slice(0, 3)
      : []

  return (
    <section
      aria-labelledby="mei-visao"
      className="border-border bg-card grid gap-6 rounded-xl border p-5 shadow-xs sm:p-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
    >
      <div className="grid content-start gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="mei-visao" className="text-lg font-semibold tracking-tight">
            Faturamento de {year}
          </h2>
          <Link
            to={`/app/${workspaceId}/faturamento`}
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
          >
            Detalhes
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
        <LimitMeter revenue={revenue.revenue} limit={limit} compact />
        {revenue.unclassifiedCount > 0 && (
          <p className="text-pending-strong text-sm">
            {revenue.unclassifiedCount} recebimento(s) sem classificação (
            <MoneyValue cents={revenue.unclassified} />) fora do total.{' '}
            <Link
              to={`/app/${workspaceId}/recebimentos`}
              className="text-foreground font-medium underline underline-offset-2"
            >
              Classificar
            </Link>
          </p>
        )}
      </div>
      <div className="grid content-start gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-foreground font-semibold">Obrigações em aberto</h3>
          <Link
            to={`/app/${workspaceId}/obrigacoes`}
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
          >
            Ver todas
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
        {open.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nada em aberto até agora.</p>
        ) : (
          <ul className="divide-border grid divide-y text-sm">
            {open.map((o) => (
              <li key={`${o.kind}-${o.referenceOn}`} className="flex items-center gap-3 py-2">
                <CalendarClock
                  className="text-muted-foreground size-4 shrink-0"
                  aria-hidden="true"
                />
                <span className="text-foreground min-w-0 flex-1 truncate">{title(o)}</span>
                <span
                  className={
                    o.state === 'overdue'
                      ? 'text-expense-strong text-xs font-medium'
                      : o.state === 'upcoming'
                        ? 'text-muted-foreground text-xs'
                        : 'text-pending-strong text-xs font-medium'
                  }
                >
                  {obligationStateLabels[o.state]} ·{' '}
                  <span className="numeric">{formatDateBR(o.dueOn)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
