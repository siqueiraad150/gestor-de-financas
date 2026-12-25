import { Link } from 'react-router'
import {
  Archive,
  CalendarRange,
  CircleCheck,
  MoreHorizontal,
  Pencil,
  PiggyBank,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatYearMonthBR } from '@/lib/finance/dates'
import type { GoalPlan } from '@/features/planning/goals'
import { GoalStateBadge } from '@/features/planning/components/GoalStateBadge'
import { MonthStatusBadge } from '@/features/planning/components/MonthStatusBadge'
import type { Goal } from '@/features/planning/types'

/** Cartão de uma meta ativa: progresso, mês atual do plano e sugestão. */
export function GoalCard({
  goal,
  plan,
  planPath,
  onDeposit,
  onEdit,
  onComplete,
  onArchive,
}: {
  goal: Goal
  plan: GoalPlan
  planPath: string
  onDeposit: () => void
  onEdit: () => void
  onComplete: () => void
  onArchive: () => void
}) {
  const percent = Math.floor(plan.share * 100)
  return (
    <li
      aria-label={goal.name}
      className="border-border bg-card grid content-start gap-4 rounded-xl border p-5 shadow-xs sm:p-6"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold break-words">{goal.name}</h2>
          <p className="text-muted-foreground mt-0.5 flex items-center gap-1.5 text-xs">
            <CalendarRange className="size-3.5" aria-hidden="true" />
            Até {formatYearMonthBR(goal.targetMonth)}
          </p>
        </div>
        <GoalStateBadge state={plan.state} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Ações de “${goal.name}”`}>
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil aria-hidden="true" />
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onComplete}>
              <CircleCheck aria-hidden="true" />
              Concluir meta
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onArchive}>
              <Archive aria-hidden="true" />
              Arquivar meta
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <MoneyValue cents={plan.saved} className="text-2xl font-semibold" />{' '}
          <span className="text-muted-foreground text-sm">
            de <MoneyValue cents={goal.target} /> <span className="numeric">({percent}%)</span>
          </span>
        </p>
        <div className="bg-muted mt-2 h-2 overflow-hidden rounded-full" role="presentation">
          <div
            className={cn(
              'h-full rounded-full',
              plan.state === 'reached'
                ? 'bg-income'
                : plan.state === 'late'
                  ? 'bg-pending'
                  : 'bg-workspace',
            )}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <div className="grid gap-1 text-sm">
        {plan.state === 'reached' ? (
          <p className="text-muted-foreground">
            Você chegou ao valor da meta. Conclua quando usar o dinheiro.
          </p>
        ) : plan.state === 'late' ? (
          <p className="text-muted-foreground">
            O prazo era {formatYearMonthBR(goal.targetMonth)}. Faltam{' '}
            <MoneyValue cents={plan.remaining} className="text-foreground font-medium" />. Edite a
            meta para definir um novo prazo.
          </p>
        ) : (
          <>
            {plan.current && (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-muted-foreground">Este mês:</span>{' '}
                <span>
                  <MoneyValue cents={plan.current.saved} className="font-medium" />
                  <span className="text-muted-foreground">
                    {' '}
                    de <MoneyValue cents={plan.current.planned} />
                  </span>
                </span>
                <MonthStatusBadge status={plan.current.status} />
              </p>
            )}
            <p className="text-muted-foreground">
              Faltam <MoneyValue cents={plan.remaining} className="text-foreground font-medium" />
              {plan.suggestion !== null && (
                <>
                  {' · para chegar no prazo, guarde '}
                  <MoneyValue cents={plan.suggestion} className="text-foreground font-medium" /> por
                  mês daqui em diante
                </>
              )}
            </p>
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {(plan.state === 'active' || plan.state === 'late') && (
          <Button size="sm" onClick={onDeposit}>
            <PiggyBank data-icon="inline-start" aria-hidden="true" />
            Guardar
          </Button>
        )}
        <Button asChild size="sm" variant="outline">
          <Link to={planPath} aria-label={`Ver plano de ${goal.name}`}>
            Ver plano
          </Link>
        </Button>
      </div>
    </li>
  )
}
