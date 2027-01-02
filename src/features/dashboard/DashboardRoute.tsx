import { useState } from 'react'
import { Link } from 'react-router'
import { CircleAlert, Plus } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  formatYearMonthBR,
  hourInTimeZone,
  todayInTimeZone,
  yearMonthOf,
  type IsoDate,
} from '@/lib/finance/dates'
import { useAuth } from '@/features/auth/useAuth'
import { DueAgendaPanel } from '@/features/dashboard/components/DueAgendaPanel'
import { MonthResultPanel } from '@/features/dashboard/components/MonthResultPanel'
import { greetingFor } from '@/features/dashboard/greeting'
import { dueAgenda, expensesByCategory, invoiceAgenda } from '@/features/dashboard/insights'
import { CardsPanel } from '@/features/dashboard/components/CardsPanel'
import { BudgetAlertsPanel } from '@/features/dashboard/components/BudgetAlertsPanel'
import { buildMonthBudget } from '@/features/planning/budget'
import { useDashboardData, type DashboardData } from '@/features/dashboard/useDashboardData'
import { AccountsIllustration } from '@/features/accounts/components/AccountsIllustration'
import { BalancePanel } from '@/features/accounts/components/BalancePanel'
import { summarizeAccounts } from '@/features/accounts/summary'
import { summarizeMonth } from '@/features/transactions/rules'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { MeiOverviewPanel } from '@/features/mei/components/MeiOverviewPanel'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'

export function DashboardRoute() {
  const workspace = useCurrentWorkspace()
  const auth = useAuth()
  // Instante calculado uma vez ao abrir a tela (render deve ser puro).
  const [openedAt] = useState(() => new Date())
  const today = todayInTimeZone(workspace.time_zone, openedAt)
  const { state, reload, retry } = useDashboardData(workspace.id, today)

  const info = workspaceKindInfo[workspace.kind]
  const month = formatYearMonthBR(yearMonthOf(today))
  const fullName =
    auth.status === 'signedIn'
      ? (auth.user.user_metadata?.full_name as string | undefined)?.trim()
      : undefined
  const firstName = fullName?.split(/\s+/)[0]
  const greeting = greetingFor(hourInTimeZone(openedAt, workspace.time_zone))
  const accountsPath = `/app/${workspace.id}/contas`
  const transactionsPath = `/app/${workspace.id}/movimentacoes`

  return (
    <>
      <PageHeader
        eyebrow={
          <>
            Ambiente {info.label}
            <span aria-hidden="true">·</span>
            <span className="first-letter:uppercase">{month}</span>
          </>
        }
        title={
          <>
            <span className="sr-only">Visão geral: </span>
            {firstName ? `${greeting}, ${firstName}` : greeting}
          </>
        }
        description="Um retrato do dinheiro deste ambiente, só com o que já foi registrado."
      />

      <div className="mt-8">
        {state.status === 'loading' && (
          <div role="status" aria-live="polite" className="grid gap-6">
            <span className="sr-only">Carregando visão geral…</span>
            <Skeleton className="bg-navy-900/90 h-52 rounded-xl" />
            <div className="grid gap-6 lg:grid-cols-2">
              <Skeleton className="h-64 rounded-xl" />
              <Skeleton className="h-64 rounded-xl" />
            </div>
          </div>
        )}

        {state.status === 'error' && (
          <div
            role="alert"
            className="border-border bg-card flex flex-col items-start gap-3 rounded-xl border p-5 sm:flex-row sm:items-center"
          >
            <CircleAlert className="text-expense size-5 shrink-0" aria-hidden="true" />
            <p className="flex-1 text-sm">{state.message}</p>
            <Button variant="outline" onClick={retry}>
              Tentar novamente
            </Button>
          </div>
        )}

        {state.status === 'ready' && state.data.accounts.length === 0 && (
          <section
            aria-labelledby="visao-vazia"
            className="border-border bg-card grid items-center gap-8 rounded-xl border p-6 sm:p-10 md:grid-cols-[minmax(0,1fr)_auto]"
          >
            <div className="max-w-md">
              <h2 id="visao-vazia" className="font-display text-3xl leading-tight tracking-tight">
                O primeiro passo é cadastrar suas contas
              </h2>
              <p className="text-muted-foreground mt-3">
                Com as contas e o saldo de hoje de cada uma, esta tela passa a mostrar quanto você
                tem, o resultado do mês e o que está para vencer.
              </p>
              <Button asChild size="lg" className="mt-6">
                <Link to={accountsPath}>
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Cadastrar contas
                </Link>
              </Button>
            </div>
            <AccountsIllustration className="mx-auto hidden w-56 sm:block md:w-64" />
          </section>
        )}

        {state.status === 'ready' && state.data.accounts.length > 0 && (
          <ReadyOverview
            data={state.data}
            today={today}
            monthLabel={month}
            transactionsPath={transactionsPath}
            cardsPath={`/app/${workspace.id}/cartoes`}
            planningPath={
              workspace.kind === 'personal' ? `/app/${workspace.id}/planejamento` : null
            }
            reload={reload}
            meiWorkspaceId={workspace.kind === 'mei' ? workspace.id : null}
          />
        )}
      </div>
    </>
  )
}

function ReadyOverview({
  data,
  today,
  monthLabel,
  transactionsPath,
  cardsPath,
  planningPath,
  reload,
  meiWorkspaceId,
}: {
  meiWorkspaceId: string | null
  data: DashboardData
  today: IsoDate
  monthLabel: string
  transactionsPath: string
  cardsPath: string
  /** Só no ambiente Pessoal (Planejamento ainda não existe no MEI). */
  planningPath: string | null
  reload: () => Promise<void>
}) {
  return (
    <div className="grid gap-6">
      <BalancePanel summary={summarizeAccounts(data.accounts)} />
      {meiWorkspaceId && <MeiOverviewPanel workspaceId={meiWorkspaceId} today={today} />}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Vencimentos primeiro no DOM: é o mais urgente (leitores de tela e celular). */}
        <DueAgendaPanel
          agenda={dueAgenda(data.pendingDue, today)}
          invoices={invoiceAgenda(data.accounts, data.cardTransactions, today)}
          today={today}
          transactionsPath={transactionsPath}
          cardsPath={cardsPath}
          onChanged={reload}
        />
        <MonthResultPanel
          monthLabel={monthLabel}
          summary={summarizeMonth(data.monthTransactions)}
          categories={expensesByCategory(data.monthTransactions, data.categories)}
          transactionsPath={transactionsPath}
        />
      </div>
      {planningPath && (
        <BudgetAlertsPanel
          budget={buildMonthBudget(
            yearMonthOf(today),
            data.budgetEntries,
            data.categories,
            data.monthTransactions,
          )}
          monthLabel={monthLabel}
          planningPath={planningPath}
        />
      )}
      <CardsPanel
        accounts={data.accounts}
        cardTransactions={data.cardTransactions}
        today={today}
        cardsPath={cardsPath}
      />
    </div>
  )
}
