import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  CircleAlert,
  MoreHorizontal,
  Pencil,
  Plus,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { sumCents } from '@/lib/finance/money'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { moduleLabels } from '@/features/workspaces/navigation'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import { accountKindInfo } from '@/features/accounts/accountKinds'
import { setAccountArchived } from '@/features/accounts/api'
import { AccountFormDialog } from '@/features/accounts/components/AccountFormDialog'
import { AccountsIllustration } from '@/features/accounts/components/AccountsIllustration'
import { ArchiveAccountDialog } from '@/features/accounts/components/ArchiveAccountDialog'
import { BalancePanel } from '@/features/accounts/components/BalancePanel'
import { summarizeAccounts } from '@/features/accounts/summary'
import { isCreditCard, type Account } from '@/features/accounts/types'
import { useAccounts } from '@/features/accounts/useAccounts'

type FormState = { open: false } | { open: true; account?: Account }

const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })
// Entrada/saída de linhas (transitions.dev "List row enter and exit"): curta e sem atraso.
const rowTransition = { duration: 0.22, ease: [0.23, 1, 0.32, 1] as const }

export function AccountsRoute() {
  const workspace = useCurrentWorkspace()
  const { state, reload, retry } = useAccounts(workspace.id)
  const [form, setForm] = useState<FormState>({ open: false })
  const [archiving, setArchiving] = useState<Account | null>(null)

  const openNew = () => setForm({ open: true })
  // Cartões de crédito têm tela própria (Cartões).
  const accounts = state.status === 'ready' ? state.accounts.filter((a) => !isCreditCard(a)) : []
  const hasAccounts = accounts.length > 0

  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title={moduleLabels[workspace.kind].accounts}
        description="Onde o dinheiro deste ambiente está guardado. Os saldos são calculados a partir das movimentações."
        actions={
          hasAccounts && (
            <Button size="lg" onClick={openNew}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Nova conta
            </Button>
          )
        }
      />

      <div className="mt-8">
        {state.status === 'loading' && <AccountsLoading />}
        {state.status === 'error' && <AccountsError message={state.message} onRetry={retry} />}
        {state.status === 'ready' &&
          (accounts.length === 0 ? (
            <AccountsEmpty onCreate={openNew} />
          ) : (
            <AccountsContent
              accounts={accounts}
              onEdit={(account) => setForm({ open: true, account })}
              onArchive={setArchiving}
              reload={reload}
            />
          ))}
      </div>

      <AccountFormDialog
        open={form.open}
        onOpenChange={(open) => !open && setForm({ open: false })}
        workspaceId={workspace.id}
        account={form.open ? form.account : undefined}
        onSaved={reload}
      />
      <ArchiveAccountDialog
        account={archiving}
        onOpenChange={(open) => !open && setArchiving(null)}
        onArchived={reload}
      />
    </>
  )
}

function AccountsContent({
  accounts,
  onEdit,
  onArchive,
  reload,
}: {
  accounts: Account[]
  onEdit: (account: Account) => void
  onArchive: (account: Account) => void
  reload: () => Promise<void>
}) {
  const summary = summarizeAccounts(accounts)
  const positiveTotal = sumCents(
    summary.active.filter((a) => a.currentBalance > 0).map((a) => a.currentBalance),
  )

  return (
    <div className="grid gap-8">
      <BalancePanel summary={summary} />

      <section aria-labelledby="contas-ativas">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="contas-ativas" className="text-lg font-semibold tracking-tight">
            Contas ativas
          </h2>
          <p className="text-muted-foreground text-sm">
            {summary.active.length} {summary.active.length === 1 ? 'conta' : 'contas'}
          </p>
        </div>

        {summary.active.length > 0 ? (
          <ul className="border-border bg-card divide-border mt-3 divide-y overflow-hidden rounded-xl border shadow-xs">
            <AnimatePresence initial={false}>
              {summary.active.map((account) => (
                <motion.li
                  key={account.id}
                  layout="position"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={rowTransition}
                  aria-label={account.name}
                >
                  <AccountRow
                    account={account}
                    share={
                      positiveTotal > 0 && account.currentBalance > 0
                        ? account.currentBalance / positiveTotal
                        : null
                    }
                    onEdit={() => onEdit(account)}
                    onArchive={() => onArchive(account)}
                  />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        ) : (
          <p className="text-muted-foreground border-border bg-card mt-3 rounded-xl border border-dashed p-5 text-sm">
            Todas as contas estão arquivadas. Reative uma conta abaixo ou crie uma nova.
          </p>
        )}
      </section>

      {summary.archived.length > 0 && (
        <ArchivedAccounts accounts={summary.archived} reload={reload} />
      )}
    </div>
  )
}

function AccountIcon({ account, muted = false }: { account: Account; muted?: boolean }) {
  const Icon = accountKindInfo[account.kind].icon
  return (
    <span
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-lg',
        muted ? 'bg-muted text-muted-foreground' : 'bg-workspace-soft text-workspace',
      )}
    >
      <Icon className="size-5" aria-hidden="true" />
    </span>
  )
}

function AccountRow({
  account,
  share,
  onEdit,
  onArchive,
}: {
  account: Account
  /** Fatia do saldo positivo total (0–1), ou null se a conta não tem saldo positivo. */
  share: number | null
  onEdit: () => void
  onArchive: () => void
}) {
  const hasPending = account.projectedBalance !== account.currentBalance

  return (
    <div className="hover:bg-muted/40 grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-4 px-4 py-4 transition-colors duration-(--duration-fast) sm:px-5">
      <AccountIcon account={account} />

      <div className="min-w-0">
        <p className="text-foreground font-medium break-words">{account.name}</p>
        <p className="text-muted-foreground text-xs">
          {accountKindInfo[account.kind].label}
          {share !== null && (
            <span className="hidden sm:inline"> · {percent.format(share)} do saldo</span>
          )}
        </p>
        {share !== null && (
          <div
            className="bg-muted mt-2 hidden h-1 max-w-56 overflow-hidden rounded-full sm:block"
            aria-hidden="true"
          >
            <motion.div
              className="bg-workspace h-full rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${share * 100}%` }}
              transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
            />
          </div>
        )}
      </div>

      <div className="text-right">
        <p className="text-base font-semibold">
          <span className="sr-only">Saldo atual: </span>
          <MoneyValue cents={account.currentBalance} />
        </p>
        <p className="text-muted-foreground text-xs">
          {hasPending ? (
            <>
              Previsto <MoneyValue cents={account.projectedBalance} />
            </>
          ) : (
            'Sem pendências'
          )}
        </p>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Ações da conta ${account.name}`}>
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil aria-hidden="true" />
            Editar
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onArchive}>
            <Archive aria-hidden="true" />
            Arquivar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function ArchivedAccounts({
  accounts,
  reload,
}: {
  accounts: Account[]
  reload: () => Promise<void>
}) {
  const [expanded, setExpanded] = useState(false)
  const [restoringId, setRestoringId] = useState<string | null>(null)

  async function restore(account: Account) {
    setRestoringId(account.id)
    const result = await setAccountArchived(account.id, false)
    if (result.ok) {
      await reload()
      toast.success(`Conta “${account.name}” reativada`)
    } else {
      toast.error(result.message)
    }
    setRestoringId(null)
  }

  return (
    <section aria-labelledby="contas-arquivadas">
      <h2 id="contas-arquivadas">
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground -ml-2"
          aria-expanded={expanded}
          aria-controls="lista-contas-arquivadas"
          onClick={() => setExpanded((v) => !v)}
        >
          <ChevronDown
            data-icon="inline-start"
            aria-hidden="true"
            className={cn(
              'transition-transform duration-(--duration-fast)',
              expanded ? 'rotate-0' : '-rotate-90',
            )}
          />
          Contas arquivadas ({accounts.length})
        </Button>
      </h2>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.ul
            id="lista-contas-arquivadas"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={rowTransition}
            className="border-border bg-card divide-border mt-2 divide-y overflow-hidden rounded-xl border border-dashed"
          >
            {accounts.map((account) => (
              <li key={account.id} className="flex items-center gap-4 px-4 py-3 sm:px-5">
                <AccountIcon account={account} muted />
                <div className="min-w-0 flex-1">
                  <p className="text-muted-foreground font-medium break-words">{account.name}</p>
                  <p className="text-muted-foreground text-xs">
                    {accountKindInfo[account.kind].label} · arquivada
                  </p>
                </div>
                <MoneyValue
                  cents={account.currentBalance}
                  className="text-muted-foreground hidden text-sm sm:inline"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={restoringId !== null}
                  aria-busy={restoringId === account.id}
                  aria-label={`Reativar ${account.name}`}
                  onClick={() => restore(account)}
                >
                  <ArchiveRestore data-icon="inline-start" aria-hidden="true" />
                  Reativar
                </Button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </section>
  )
}

function AccountsEmpty({ onCreate }: { onCreate: () => void }) {
  return (
    <section
      aria-labelledby="contas-vazio"
      className="border-border bg-card grid items-center gap-8 overflow-hidden rounded-xl border p-6 sm:p-10 md:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="max-w-md">
        <h2 id="contas-vazio" className="font-display text-3xl leading-tight tracking-tight">
          Comece pelas contas que você já usa
        </h2>
        <p className="text-muted-foreground mt-3">
          Cadastre a conta corrente, a poupança, a carteira digital ou o dinheiro em espécie, com o
          saldo de hoje. Depois disso, cada movimentação atualiza os saldos automaticamente.
        </p>
        <ol className="text-muted-foreground mt-5 space-y-2 text-sm">
          <li className="flex gap-3">
            <span className="bg-workspace-soft text-foreground grid size-5 shrink-0 place-items-center rounded-full text-xs font-semibold">
              1
            </span>
            Dê um nome que você reconheça, como “Nubank” ou “Carteira”.
          </li>
          <li className="flex gap-3">
            <span className="bg-workspace-soft text-foreground grid size-5 shrink-0 place-items-center rounded-full text-xs font-semibold">
              2
            </span>
            Informe quanto a conta tem hoje (pode ser negativo).
          </li>
        </ol>
        <Button size="lg" className="mt-6" onClick={onCreate}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Cadastrar primeira conta
        </Button>
      </div>
      <AccountsIllustration className="mx-auto hidden w-56 sm:block md:w-64" />
    </section>
  )
}

function AccountsLoading() {
  return (
    <div role="status" aria-live="polite" className="grid gap-8">
      <span className="sr-only">Carregando contas…</span>
      <Skeleton className="bg-navy-900/90 h-52 rounded-xl" />
      <div className="border-border bg-card grid gap-5 rounded-xl border p-5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="size-10 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-5 w-28" />
          </div>
        ))}
      </div>
    </div>
  )
}

function AccountsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="border-border bg-card flex flex-col items-start gap-3 rounded-xl border p-5 sm:flex-row sm:items-center"
    >
      <CircleAlert className="text-expense size-5 shrink-0" aria-hidden="true" />
      <p className="flex-1 text-sm">{message}</p>
      <Button variant="outline" onClick={onRetry}>
        Tentar novamente
      </Button>
    </div>
  )
}
