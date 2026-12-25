import { CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { budgetStatusLabels, type BudgetStatus } from '@/features/planning/budget'

const styles: Record<BudgetStatus, string> = {
  ok: 'bg-income-soft text-income',
  near: 'bg-pending-soft text-pending-strong',
  over: 'bg-expense-soft text-expense-strong',
}
const icons = { ok: CircleCheck, near: TriangleAlert, over: CircleAlert }

/** Situação do orçamento com ícone + texto (não depende só da cor). */
export function BudgetStatusBadge({
  status,
  className,
}: {
  status: BudgetStatus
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
      {budgetStatusLabels[status]}
    </span>
  )
}
