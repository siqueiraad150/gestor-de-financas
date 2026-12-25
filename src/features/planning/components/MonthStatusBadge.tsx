import { CircleAlert, CircleCheck, CircleDashed, CircleDot } from 'lucide-react'
import { cn } from '@/lib/utils'
import { monthStatusLabels, type MonthStatus } from '@/features/planning/goals'

const styles: Record<MonthStatus, string> = {
  saved: 'bg-income-soft text-income',
  partial: 'bg-transfer-soft text-transfer',
  pending: 'bg-muted text-muted-foreground',
  late: 'bg-pending-soft text-pending-strong',
}
const icons = { saved: CircleCheck, partial: CircleDot, pending: CircleDashed, late: CircleAlert }

/** Situação de um mês do plano da meta (ícone + texto). */
export function MonthStatusBadge({
  status,
  className,
}: {
  status: MonthStatus
  className?: string
}) {
  const Icon = icons[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap',
        styles[status],
        className,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {monthStatusLabels[status]}
    </span>
  )
}
