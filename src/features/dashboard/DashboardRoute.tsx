import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, CircleAlert, ListChecks, Plus } from 'lucide-react'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  formatYearMonthBR,
  hourInTimeZone,
  todayInTimeZone,
  yearMonthOf,
} from '@/lib/finance/dates'
import { useAuth } from '@/features/auth/useAuth'
import { greetingFor } from '@/features/dashboard/greeting'
import { accountKindInfo } from '@/features/accounts/accountKinds'
import { AccountsIllustration } from '@/features/accounts/components/AccountsIllustration'
import { BalancePanel } from '@/features/accounts/components/BalancePanel'
import { summarizeAccounts } from '@/features/accounts/summary'
import { useAccounts } from '@/features/accounts/useAccounts'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { moduleLabels } from '@/features/workspaces/navigation'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'

const nextStepCopy = {
  personal:
    'Registre receitas, despesas e transferências, marque o que já foi pago e acompanhe o que está pendente. O resumo do mês nesta tela chega na próxima atualização.',
  mei: 'Registre recebimentos, despesas e transferências do MEI, marque o que já foi pago e acompanhe o que está pendente. O resumo do mês nesta tela chega na próxima atualização.',
} as const

export function DashboardRoute() {
  const workspace = useCurrentWorkspace()
  const auth = useAuth()
  const { state, retry } = useAccounts(workspace.id)

  const info = workspaceKindInfo[workspace.kind]
  const month = formatYearMonthBR(yearMonthOf(todayInTimeZone(workspace.time_zone)))
  const fullName =
    auth.status === 'signedIn'
      ? (auth.user.user_metadata?.full_name as string | undefined)?.trim()
      : undefined
  const firstName = fullName?.split(/\s+/)[0]
  // Hora calculada uma vez ao abrir a tela (render deve ser puro).
  const [openedAt] = useState(() => new Date())
  const greeting = greetingFor(hourInTimeZone(openedAt, workspace.time_zone))
  const accountsPath = `/app/${workspace.id}/contas`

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
          <div role="status" aria-live="polite">
            <span className="sr-only">Carregando visão geral…</span>
            <Skeleton className="bg-navy-900/90 h-52 rounded-xl" />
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

        {state.status === 'ready' && state.accounts.length === 0 && (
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
                tem e onde o dinheiro está.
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

        {state.status === 'ready' && state.accounts.length > 0 && (
          <ReadyOverview
            accounts={state.accounts}
            accountsPath={accountsPath}
            accountsLabel={moduleLabels[workspace.kind].accounts}
            nextStep={nextStepCopy[workspace.kind]}
          />
        )}
      </div>
    </>
  )
}

function ReadyOverview({
  accounts,
  accountsPath,
  accountsLabel,
  nextStep,
}: {
  accounts: Parameters<typeof summarizeAccounts>[0]
  accountsPath: string
  accountsLabel: string
  nextStep: string
}) {
  const summary = summarizeAccounts(accounts)
  const topAccounts = [...summary.active]
    .sort((a, b) => b.currentBalance - a.currentBalance)
    .slice(0, 5)

  return (
    <div className="grid gap-8">
      <BalancePanel summary={summary} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="visao-contas">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="visao-contas" className="text-lg font-semibold tracking-tight">
              Maiores saldos
            </h2>
            <Link
              to={accountsPath}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/40 inline-flex items-center gap-1 rounded-sm text-sm font-medium focus-visible:ring-3 focus-visible:outline-none"
            >
              Ver {accountsLabel.toLowerCase()}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          {topAccounts.length > 0 ? (
            <ul className="border-border bg-card divide-border mt-3 divide-y rounded-xl border shadow-xs">
              {topAccounts.map((account) => {
                const Icon = accountKindInfo[account.kind].icon
                return (
                  <li key={account.id} className="flex items-center gap-4 px-4 py-3 sm:px-5">
                    <span className="bg-workspace-soft text-workspace grid size-9 shrink-0 place-items-center rounded-lg">
                      <Icon className="size-4.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium break-words">{account.name}</p>
                      <p className="text-muted-foreground text-xs">
                        {accountKindInfo[account.kind].label}
                      </p>
                    </div>
                    <MoneyValue cents={account.currentBalance} className="font-semibold" />
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-muted-foreground border-border bg-card mt-3 rounded-xl border border-dashed p-5 text-sm">
              Todas as contas estão arquivadas.
            </p>
          )}
        </section>

        <aside
          aria-labelledby="visao-proxima-etapa"
          className="border-border bg-card self-start rounded-xl border p-5"
        >
          <span className="bg-workspace-soft text-workspace grid size-9 place-items-center rounded-lg">
            <ListChecks className="size-4.5" aria-hidden="true" />
          </span>
          <h2 id="visao-proxima-etapa" className="mt-4 font-semibold tracking-tight">
            Lançar movimentações
          </h2>
          <p className="text-muted-foreground mt-2 text-sm">{nextStep}</p>
          <Button asChild variant="outline" size="sm" className="mt-4">
            <Link to="movimentacoes">
              Ir para movimentações
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        </aside>
      </div>
    </div>
  )
}
