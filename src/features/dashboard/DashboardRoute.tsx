import { Link } from 'react-router'
import { ReceiptText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { formatYearMonthBR, todayInTimeZone, yearMonthOf } from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { moduleLabels } from '@/features/workspaces/navigation'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'

const emptyCopy = {
  personal:
    'O lançamento de receitas e despesas será liberado na próxima atualização. Enquanto isso, cadastre suas contas e carteiras com o saldo atual de cada uma.',
  mei: 'O registro de recebimentos e despesas do MEI será liberado na próxima atualização. Enquanto isso, cadastre as contas e caixas do negócio com o saldo atual de cada uma.',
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
        <EmptyContent>
          <Button asChild variant="outline">
            <Link to={`/app/${workspace.id}/contas`}>
              Ir para {moduleLabels[workspace.kind].accounts}
            </Link>
          </Button>
        </EmptyContent>
      </Empty>
    </>
  )
}
