import { Archive, CircleAlert, CircleCheck, Flag, Hourglass } from 'lucide-react'
import { cn } from '@/lib/utils'
import { goalStateLabels, type GoalState } from '@/features/planning/goals'

const styles: Record<GoalState, string> = {
  active: 'bg-transfer-soft text-transfer',
  reached: 'bg-income-soft text-income',
  late: 'bg-pending-soft text-pending-strong',
  completed: 'bg-income-soft text-income',
  archived: 'bg-muted text-muted-foreground',
}
const icons = {
  active: Hourglass,
  reached: Flag,
  late: CircleAlert,
  completed: CircleCheck,
  archived: Archive,
}

/** Situação da meta com ícone + texto. */
export function GoalStateBadge({ state, className }: { state: GoalState; className?: string }) {
  const Icon = icons[state]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap',
        styles[state],
        className,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {goalStateLabels[state]}
    </span>
  )
}
