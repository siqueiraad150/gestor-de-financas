import { useMemo, useState } from 'react'
import { Archive, MoreHorizontal, Pencil, Plus, RotateCcw, Search, UsersRound } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { normalizeSearch } from '@/features/transactions/rules'
import { setClientArchived } from '@/features/mei/api'
import { ClientFormDialog } from '@/features/mei/components/ClientFormDialog'
import { clientKindLabels } from '@/features/mei/labels'
import { formatTaxId } from '@/features/mei/taxId'
import type { Client } from '@/features/mei/types'
import { useClients } from '@/features/mei/useClients'

type FormState = { open: false } | { open: true; client?: Client }

export function ClientsRoute() {
  const workspace = useCurrentWorkspace()
  const { clients, error, loaded, reload } = useClients(workspace.id)
  const [form, setForm] = useState<FormState>({ open: false })
  const [search, setSearch] = useState('')
  const [showArchived, setShowArchived] = useState(false)

  const visible = useMemo(() => {
    const words = normalizeSearch(search).split(/\s+/).filter(Boolean)
    return clients.filter((c) => {
      if (c.archived !== showArchived) return false
      const hay = normalizeSearch(`${c.name} ${c.document ?? ''} ${c.email ?? ''}`)
      return words.every((w) => hay.includes(w))
    })
  }, [clients, search, showArchived])
  const archivedCount = clients.filter((c) => c.archived).length

  async function toggleArchive(c: Client) {
    const result = await setClientArchived(c.id, !c.archived)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await reload()
    toast.success(c.archived ? 'Cliente reativado' : 'Cliente arquivado')
  }

  return (
    <>
      <PageHeader
        eyebrow="Ambiente MEI"
        title="Clientes"
        description="Quem compra ou contrata seus serviços. Ligue recebimentos e notas ao cliente para saber quanto cada um representa."
        actions={
          <Button size="lg" onClick={() => setForm({ open: true })}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Novo cliente
          </Button>
        }
      />
      <div className="mt-6 grid gap-4">
        {error && (
          <p
            role="alert"
            className="border-expense/30 bg-expense-soft rounded-xl border p-4 text-sm"
          >
            {error}
          </p>
        )}
        {!loaded ? (
          <div role="status">
            <span className="sr-only">Carregando clientes…</span>
            <Skeleton className="h-32 rounded-xl" />
          </div>
        ) : clients.length === 0 && !error ? (
          <section className="border-border bg-card rounded-xl border p-6 sm:p-10">
            <UsersRound className="text-muted-foreground size-6" aria-hidden="true" />
            <h2 className="font-display mt-3 text-3xl tracking-tight">Nenhum cliente ainda</h2>
            <p className="text-muted-foreground mt-3 max-w-lg">
              Cadastre quem paga você. Depois, escolha o cliente ao registrar um recebimento ou uma
              nota fiscal.
            </p>
            <Button size="lg" className="mt-6" onClick={() => setForm({ open: true })}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Cadastrar cliente
            </Button>
          </section>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  aria-label="Buscar cliente"
                  placeholder="Buscar por nome, CPF/CNPJ ou e-mail"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 pl-8"
                />
              </div>
              {archivedCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-pressed={showArchived}
                  onClick={() => setShowArchived((v) => !v)}
                >
                  {showArchived ? 'Ver ativos' : `Ver arquivados (${archivedCount})`}
                </Button>
              )}
            </div>
            {visible.length === 0 ? (
              <p className="border-border text-muted-foreground rounded-xl border border-dashed px-5 py-8 text-center text-sm">
                Nenhum cliente encontrado.
              </p>
            ) : (
              <ul
                aria-label="Clientes"
                className="border-border bg-card divide-border divide-y rounded-xl border"
              >
                {visible.map((c) => (
                  <li
                    key={c.id}
                    aria-label={c.name}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-5"
                  >
                    <div className="min-w-0">
                      <p className="text-foreground font-medium break-words">{c.name}</p>
                      <p className="text-muted-foreground flex flex-wrap gap-x-2 text-xs">
                        <span>{clientKindLabels[c.kind]}</span>
                        {c.document && <span className="numeric">{formatTaxId(c.document)}</span>}
                        {c.email && <span className="break-all">{c.email}</span>}
                        {c.phone && <span>{c.phone}</span>}
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Ações de “${c.name}”`}>
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {!c.archived && (
                          <DropdownMenuItem onSelect={() => setForm({ open: true, client: c })}>
                            <Pencil aria-hidden="true" />
                            Alterar
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={() => void toggleArchive(c)}>
                          {c.archived ? (
                            <RotateCcw aria-hidden="true" />
                          ) : (
                            <Archive aria-hidden="true" />
                          )}
                          {c.archived ? 'Reativar' : 'Arquivar'}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      <ClientFormDialog
        open={form.open}
        onOpenChange={(open) => !open && setForm({ open: false })}
        workspaceId={workspace.id}
        client={form.open ? form.client : undefined}
        onSaved={reload}
      />
    </>
  )
}
