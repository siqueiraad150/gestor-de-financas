import { useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  CircleAlert,
  Landmark,
  MoreHorizontal,
  Pencil,
  Plus,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { moduleLabels } from '@/features/workspaces/navigation'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import { accountKindInfo } from '@/features/accounts/accountKinds'
import { setAccountArchived } from '@/features/accounts/api'
import { AccountFormDialog } from '@/features/accounts/components/AccountFormDialog'
import { ArchiveAccountDialog } from '@/features/accounts/components/ArchiveAccountDialog'
import { summarizeAccounts } from '@/features/accounts/summary'
import type { Account } from '@/features/accounts/types'
import { useAccounts } from '@/features/accounts/useAccounts'

type FormState = { open: false } | { open: true; account?: Account }

export function AccountsRoute() {
  const workspace = useCurrentWorkspace()
  const { state, reload, retry } = useAccounts(workspace.id)
  const [form, setForm] = useState<FormState>({ open: false })
  const [archiving, setArchiving] = useState<Account | null>(null)

  const openNew = () => setForm({ open: true })

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-muted-foreground text-sm font-medium">
            Ambiente {workspaceKindInfo[workspace.kind].label}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {moduleLabels[workspace.kind].accounts}
          </h1>
          <p className="text-muted-foreground mt-1 max-w-prose">
            Onde o dinheiro deste ambiente está guardado. Os saldos são calculados a partir das
            movimentações.
          </p>
        </div>
        {state.status === 'ready' && state.accounts.length > 0 && (
          <Button onClick={openNew}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Nova conta
          </Button>
        )}
      </header>

      <div className="mt-6">
        {state.status === 'loading' && <AccountsLoading />}
        {state.status === 'error' && <AccountsError message={state.message} onRetry={retry} />}
        {state.status === 'ready' &&
          (state.accounts.length === 0 ? (
            <AccountsEmpty onCreate={openNew} />
          ) : (
            <AccountsContent
              accounts={state.accounts}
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
  const pendingDifference = summary.projectedTotal !== summary.currentTotal

  return (
    <div className="grid gap-6">
      <dl className="border-border bg-card grid rounded-lg border sm:grid-cols-2">
        <div className="p-4 sm:p-5">
          <dt className="text-muted-foreground text-sm font-medium">Saldo atual</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight">
            <MoneyValue cents={summary.currentTotal} />
          </dd>
          <dd className="text-muted-foreground mt-1 text-xs">
            Soma das contas ativas, só com valores já pagos e recebidos.
          </dd>
        </div>
        <div className="border-border border-t p-4 sm:border-t-0 sm:border-l sm:p-5">
          <dt className="text-muted-foreground text-sm font-medium">Saldo previsto</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight">
            <MoneyValue cents={summary.projectedTotal} />
          </dd>
          <dd className="text-muted-foreground mt-1 text-xs">
            {pendingDifference
              ? 'Inclui o que ainda está pendente: a receber e a pagar.'
              : 'Igual ao saldo atual: não há lançamentos pendentes.'}
          </dd>
        </div>
      </dl>

      {summary.active.length > 0 ? (
        <section
          aria-labelledby="contas-ativas"
          className="border-border bg-card rounded-lg border"
        >
          <h2 id="contas-ativas" className="sr-only">
            Contas ativas
          </h2>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Conta</TableHead>
                <TableHead className="text-right">Saldo atual</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Saldo previsto</TableHead>
                <TableHead className="w-12 pr-4">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summary.active.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  onEdit={() => onEdit(account)}
                  onArchive={() => onArchive(account)}
                />
              ))}
            </TableBody>
          </Table>
        </section>
      ) : (
        <p className="text-muted-foreground border-border bg-card rounded-lg border border-dashed p-5 text-sm">
          Todas as contas estão arquivadas. Reative uma conta abaixo ou crie uma nova.
        </p>
      )}

      {summary.archived.length > 0 && (
        <ArchivedAccounts accounts={summary.archived} reload={reload} />
      )}
    </div>
  )
}

function AccountIdentity({ account }: { account: Account }) {
  const info = accountKindInfo[account.kind]
  const Icon = info.icon
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="bg-muted text-muted-foreground grid size-8 shrink-0 place-items-center rounded-md">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-foreground font-medium break-words">{account.name}</p>
        <p className="text-muted-foreground text-xs">{info.label}</p>
      </div>
    </div>
  )
}

function AccountRow({
  account,
  onEdit,
  onArchive,
}: {
  account: Account
  onEdit: () => void
  onArchive: () => void
}) {
  const hasPending = account.projectedBalance !== account.currentBalance

  return (
    <TableRow>
      <TableCell className="py-3 pl-4 whitespace-normal">
        <AccountIdentity account={account} />
      </TableCell>
      <TableCell className="py-3 text-right align-middle">
        <MoneyValue cents={account.currentBalance} className="font-medium" />
        {/* No celular, o previsto aparece abaixo do atual (a coluna fica oculta). */}
        {hasPending && (
          <p className="text-muted-foreground text-xs sm:hidden">
            Previsto <MoneyValue cents={account.projectedBalance} />
          </p>
        )}
      </TableCell>
      <TableCell className="hidden py-3 text-right sm:table-cell">
        <MoneyValue
          cents={account.projectedBalance}
          className={cn(!hasPending && 'text-muted-foreground')}
        />
      </TableCell>
      <TableCell className="py-3 pr-4 text-right">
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
      </TableCell>
    </TableRow>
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
      {expanded && (
        <ul
          id="lista-contas-arquivadas"
          className="border-border bg-card divide-border mt-2 divide-y rounded-lg border"
        >
          {accounts.map((account) => (
            <li key={account.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <AccountIdentity account={account} />
              <div className="flex shrink-0 items-center gap-3">
                <MoneyValue
                  cents={account.currentBalance}
                  className="text-muted-foreground hidden text-sm sm:inline"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={restoringId !== null}
                  aria-busy={restoringId === account.id}
                  onClick={() => restore(account)}
                  aria-label={`Reativar ${account.name}`}
                >
                  <ArchiveRestore data-icon="inline-start" aria-hidden="true" />
                  Reativar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function AccountsEmpty({ onCreate }: { onCreate: () => void }) {
  return (
    <Empty className="border-border bg-card border border-dashed py-14">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Landmark />
        </EmptyMedia>
        <EmptyTitle>Nenhuma conta cadastrada</EmptyTitle>
        <EmptyDescription>
          Cadastre a conta corrente, a poupança, a carteira digital ou o dinheiro em espécie que
          você usa. Depois disso, as movimentações passam a atualizar os saldos.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button onClick={onCreate}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Cadastrar primeira conta
        </Button>
      </EmptyContent>
    </Empty>
  )
}

function AccountsLoading() {
  return (
    <div role="status" aria-live="polite" className="grid gap-6">
      <span className="sr-only">Carregando contas…</span>
      <Skeleton className="h-28 rounded-lg" />
      <div className="border-border bg-card grid gap-4 rounded-lg border p-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-8 rounded-md" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-24" />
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
      className="border-border bg-card flex flex-col items-start gap-3 rounded-lg border p-5 sm:flex-row sm:items-center"
    >
      <CircleAlert className="text-expense size-5 shrink-0" aria-hidden="true" />
      <p className="flex-1 text-sm">{message}</p>
      <Button variant="outline" onClick={onRetry}>
        Tentar novamente
      </Button>
    </div>
  )
}
