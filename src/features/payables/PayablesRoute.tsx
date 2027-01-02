import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { CalendarCheck, CheckCheck, CircleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
import { SegmentedControl } from '@/components/shared/SegmentedControl'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { negateCents, sumCents } from '@/lib/finance/money'
import { formatDateBR, todayInTimeZone, type IsoDate } from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import { listAccounts } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'
import { listPending, markTransactionPaid } from '@/features/transactions/api'
import type { Transaction } from '@/features/transactions/types'
import { groupPayables, payableGroupLabels, type PayableGroup } from '@/features/payables/groups'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; pending: Transaction[]; accounts: Account[] }

async function load(workspaceId: string): Promise<State> {
  const [pending, accounts] = await Promise.all([
    listPending(workspaceId),
    listAccounts(workspaceId),
  ])
  if (!pending.ok) return { status: 'error', message: pending.message }
  if (!accounts.ok) return { status: 'error', message: accounts.message }
  return { status: 'ready', pending: pending.data, accounts: accounts.data }
}

export function PayablesRoute() {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const [state, setState] = useState<State>({ status: 'loading' })
  const [tab, setTab] = useState<'expense' | 'income'>('expense')

  useEffect(() => {
    let active = true
    void load(workspace.id).then((s) => active && setState(s))
    return () => {
      active = false
    }
  }, [workspace.id])
  const reload = useCallback(async () => setState(await load(workspace.id)), [workspace.id])

  const groups = state.status === 'ready' ? groupPayables(state.pending, tab, today) : []
  const overdue = groups.find((g) => g.key === 'overdue')
  const total = sumCents(groups.map((g) => g.total))
  const accountName = (id: string) =>
    state.status === 'ready' ? (state.accounts.find((a) => a.id === id)?.name ?? 'Conta') : ''

  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title="Contas a pagar"
        description="Tudo o que está pendente, de qualquer mês, por vencimento. Pendente não entra no saldo atual nem no realizado até ser pago."
      />

      <div className="mt-6 grid gap-5">
        <SegmentedControl<'expense' | 'income'>
          label="Tipo de pendência"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'expense', label: 'A pagar' },
            { value: 'income', label: 'A receber' },
          ]}
          className="w-full sm:w-72"
        />

        {state.status === 'loading' && (
          <div role="status" className="grid gap-3">
            <span className="sr-only">Carregando pendências…</span>
            <Skeleton className="h-24 rounded-xl" />
          </div>
        )}
        {state.status === 'error' && (
          <div
            role="alert"
            className="border-expense/30 bg-expense-soft flex flex-wrap items-center gap-4 rounded-xl border p-5"
          >
            <CircleAlert className="text-expense size-5" aria-hidden="true" />
            <p className="text-foreground flex-1 text-sm">{state.message}</p>
            <Button variant="outline" onClick={() => void reload()}>
              Tentar novamente
            </Button>
          </div>
        )}
        {state.status === 'ready' &&
          (groups.length === 0 ? (
            <section className="border-border bg-card rounded-xl border p-6 sm:p-10">
              <CalendarCheck className="text-income size-6" aria-hidden="true" />
              <h2 className="font-display mt-3 text-3xl tracking-tight">
                {tab === 'expense' ? 'Nada a pagar' : 'Nada a receber'}
              </h2>
              <p className="text-muted-foreground mt-3 max-w-lg">
                Lançamentos registrados como pendentes em Movimentações aparecem aqui, do mais
                urgente ao mais distante.
              </p>
              <Button asChild size="lg" variant="outline" className="mt-6">
                <Link to={`/app/${workspace.id}/movimentacoes`}>Ir para Movimentações</Link>
              </Button>
            </section>
          ) : (
            <>
              <p className="text-muted-foreground text-sm" aria-live="polite">
                Total {tab === 'expense' ? 'a pagar' : 'a receber'}:{' '}
                <MoneyValue cents={total} className="text-foreground font-semibold" />
                {overdue && (
                  <>
                    {' '}
                    ·{' '}
                    <span className="text-expense font-medium">
                      {overdue.items.length} vencida(s)
                    </span>
                    , <MoneyValue cents={overdue.total} className="text-foreground" />
                  </>
                )}
              </p>
              {groups.map((g) => (
                <PayableSection
                  key={g.key}
                  group={g}
                  today={today}
                  accountName={accountName}
                  onChanged={reload}
                />
              ))}
            </>
          ))}
      </div>
    </>
  )
}

function PayableSection({
  group,
  today,
  accountName,
  onChanged,
}: {
  group: PayableGroup
  today: IsoDate
  accountName: (id: string) => string
  onChanged: () => Promise<void>
}) {
  const [busy, setBusy] = useState<string | null>(null)
  async function markPaid(t: Transaction) {
    setBusy(t.id)
    const result = await markTransactionPaid(t.id, today)
    setBusy(null)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await onChanged()
    toast.success(
      t.type === 'income' ? `“${t.description}” recebida hoje` : `“${t.description}” paga hoje`,
    )
  }
  const id = `grupo-${group.key}`
  return (
    <section aria-labelledby={id}>
      <h2
        id={id}
        className={cn(
          'mb-2 flex items-baseline justify-between gap-3 text-sm font-medium',
          group.key === 'overdue' ? 'text-expense' : 'text-muted-foreground',
        )}
      >
        <span>
          {group.key === 'overdue' && (
            <CircleAlert className="mr-1 inline size-4 align-[-3px]" aria-hidden="true" />
          )}
          {payableGroupLabels[group.key]} ({group.items.length})
        </span>
        <MoneyValue cents={group.total} className="text-foreground numeric" />
      </h2>
      <ul className="border-border bg-card divide-border divide-y rounded-xl border">
        {group.items.map((t) => (
          <li
            key={t.id}
            aria-label={t.description}
            className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 px-4 py-3 sm:px-5"
          >
            <div className="min-w-0">
              <p className="text-foreground font-medium break-words">{t.description}</p>
              <p className="text-muted-foreground text-xs">
                {t.dueOn
                  ? `vence ${formatDateBR(t.dueOn)}`
                  : `lançada em ${formatDateBR(t.occurredOn)}`}{' '}
                · {accountName(t.accountId)}
              </p>
            </div>
            <MoneyValue
              cents={t.type === 'income' ? t.amount : negateCents(t.amount)}
              signDisplay="always"
              colorNegative={false}
              className={cn('font-semibold', t.type === 'income' ? 'text-income' : 'text-expense')}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={busy === t.id}
              aria-label={`${t.type === 'income' ? 'Recebida' : 'Paga'} hoje: ${t.description}`}
              onClick={() => void markPaid(t)}
            >
              <CheckCheck data-icon="inline-start" aria-hidden="true" />
              <span className="hidden sm:inline">{t.type === 'income' ? 'Recebi' : 'Paguei'}</span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
