import { CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { formatDateBR } from '@/lib/finance/dates'
import { toCents, type Cents } from '@/lib/finance/money'
import { limitLevelLabels, limitStatus } from '@/features/mei/revenue'
import type { FiscalParameter } from '@/features/mei/types'

const levelStyle = {
  ok: { icon: CircleCheck, text: 'text-income-strong', bar: 'bg-income' },
  attention: { icon: TriangleAlert, text: 'text-pending-strong', bar: 'bg-pending' },
  over: { icon: CircleAlert, text: 'text-expense', bar: 'bg-expense' },
} as const

/** Faturamento × teto do ano, com a base legal e a data em que a fonte foi verificada. */
export function LimitMeter({
  revenue,
  limit,
  compact = false,
}: {
  revenue: Cents
  limit: FiscalParameter | null
  compact?: boolean
}) {
  if (!limit) {
    return (
      <p className="text-muted-foreground text-sm">
        Não há limite cadastrado para este ano. Confira o teto vigente com seu contador.
      </p>
    )
  }
  const cents = toCents(limit.value)
  const status = limitStatus(revenue, cents)
  const style = levelStyle[status.level]
  const Icon = style.icon
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <span className={cn('inline-flex items-center gap-1.5 font-medium', style.text)}>
          <Icon className="size-4" aria-hidden="true" />
          {limitLevelLabels[status.level]} · <span className="numeric">{status.percent}%</span>
        </span>
        <span className="text-muted-foreground">
          {status.level === 'over' ? (
            <>
              Passou <MoneyValue cents={toCents(revenue - cents)} className="text-foreground" /> do
              limite
            </>
          ) : (
            <>
              Faltam <MoneyValue cents={status.remaining} className="text-foreground" /> para o
              limite
            </>
          )}
        </span>
      </div>
      <div
        className="bg-muted h-2 overflow-hidden rounded-full"
        role="meter"
        aria-label="Faturamento em relação ao limite anual"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(status.percent, 100)}
      >
        <div
          className={cn('h-full rounded-full', style.bar)}
          style={{ width: `${Math.min(status.percent, 100)}%` }}
        />
      </div>
      {!compact && (
        <p className="text-muted-foreground text-xs">
          Limite de <MoneyValue cents={cents} className="text-foreground" /> por ano ·{' '}
          {limit.legalBasis} ·{' '}
          <a
            href={limit.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
          >
            fonte oficial
          </a>{' '}
          verificada em {formatDateBR(limit.verifiedOn)}.
        </p>
      )}
    </div>
  )
}
