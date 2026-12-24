import { ReceiptText } from 'lucide-react'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { formatYearMonthBR, todayInTimeZone, yearMonthOf } from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'

const emptyCopy = {
  personal:
    'O cadastro de contas e movimentações será liberado nas próximas atualizações. Quando estiver disponível, seu saldo, receitas e despesas aparecerão aqui.',
  mei: 'O registro de recebimentos e despesas do MEI será liberado nas próximas atualizações. Quando estiver disponível, o faturamento e os resultados do mês aparecerão aqui.',
} as const

export function DashboardRoute() {
  const workspace = useCurrentWorkspace()
  const info = workspaceKindInfo[workspace.kind]
  const month = formatYearMonthBR(yearMonthOf(todayInTimeZone(workspace.time_zone)))

  return (
    <>
      <header>
        <p className="text-muted-foreground text-sm font-medium">Ambiente {info.label}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Visão geral</h1>
        <p className="text-muted-foreground mt-1 first-letter:uppercase">{month}</p>
      </header>

      <Empty className="border-border bg-card mt-8 border border-dashed py-14">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ReceiptText />
          </EmptyMedia>
          <EmptyTitle>Nenhuma movimentação registrada</EmptyTitle>
          <EmptyDescription>{emptyCopy[workspace.kind]}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </>
  )
}
