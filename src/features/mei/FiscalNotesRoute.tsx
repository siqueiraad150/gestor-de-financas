import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Ban,
  CircleAlert,
  ExternalLink,
  FileText,
  Info,
  Link2,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  ReceiptText,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { MonthNav } from '@/components/shared/MonthNav'
import { PageHeader } from '@/components/shared/PageHeader'
import { SectionTabs } from '@/components/shared/SectionTabs'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { sumCents } from '@/lib/finance/money'
import {
  formatDateBR,
  formatYearMonthBR,
  monthRange,
  todayInTimeZone,
  yearMonthOf,
  type YearMonth,
} from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { listDocuments } from '@/features/documents/api'
import { UploadDocumentDialog } from '@/features/documents/components/UploadDocumentDialog'
import { openDocument } from '@/features/documents/openDocument'
import type { FinanceDocument } from '@/features/documents/types'
import { listFiscalNotes, setFiscalNoteDocument } from '@/features/mei/api'
import { CancelNoteDialog } from '@/features/mei/components/CancelNoteDialog'
import { FiscalNoteFormDialog } from '@/features/mei/components/FiscalNoteFormDialog'
import { fiscalNoteKindLabels, revenueKindShort } from '@/features/mei/labels'
import type { FiscalNote } from '@/features/mei/types'
import { useClients } from '@/features/mei/useClients'

/** Subnavegação: notas (controle) e arquivos guardados do MEI. */
export function FiscalNotesTabs({ workspaceId }: { workspaceId: string }) {
  const base = `/app/${workspaceId}/notas-fiscais`
  return (
    <SectionTabs
      label="Seções de notas fiscais"
      tabs={[
        { to: base, label: 'Notas', icon: ReceiptText },
        { to: `${base}/arquivos`, label: 'Arquivos', icon: FileText },
      ]}
    />
  )
}

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; notes: FiscalNote[]; documents: Map<string, FinanceDocument> }

async function load(workspaceId: string, month: YearMonth): Promise<State> {
  const [notes, docs] = await Promise.all([
    listFiscalNotes(workspaceId, monthRange(month)),
    listDocuments(workspaceId),
  ])
  if (!notes.ok) return { status: 'error', message: notes.message }
  if (!docs.ok) return { status: 'error', message: docs.message }
  return { status: 'ready', notes: notes.data, documents: new Map(docs.data.map((d) => [d.id, d])) }
}

type FormState = { open: false } | { open: true; note?: FiscalNote }

export function FiscalNotesRoute() {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const [month, setMonth] = useState<YearMonth>(() => yearMonthOf(today))
  const [state, setState] = useState<State>({ status: 'loading' })
  const [loadedMonth, setLoadedMonth] = useState(month)
  const { clients } = useClients(workspace.id)
  const [form, setForm] = useState<FormState>({ open: false })
  const [canceling, setCanceling] = useState<FiscalNote | null>(null)
  const [attaching, setAttaching] = useState<FiscalNote | null>(null)

  useEffect(() => {
    let active = true
    void load(workspace.id, month).then((s) => {
      if (!active) return
      setLoadedMonth(month)
      setState(s)
    })
    return () => {
      active = false
    }
  }, [workspace.id, month])
  const reload = useCallback(
    async () => setState(await load(workspace.id, month)),
    [workspace.id, month],
  )
  const view: State = loadedMonth === month ? state : { status: 'loading' }
  const clientName = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients])

  const active = view.status === 'ready' ? view.notes.filter((n) => !n.canceled) : []
  const canceledCount = view.status === 'ready' ? view.notes.length - active.length : 0

  return (
    <>
      <PageHeader
        eyebrow="Ambiente MEI"
        title="Notas fiscais"
        description="Controle das notas que você emite no emissor oficial: número, cliente, valor e o recebimento ligado. O sistema não emite nem cancela notas."
        actions={
          <Button size="lg" onClick={() => setForm({ open: true })}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Registrar nota
          </Button>
        }
      />
      <FiscalNotesTabs workspaceId={workspace.id} />
      <MonthNav month={month} current={yearMonthOf(today)} onChange={setMonth} />

      <div className="mt-6 grid gap-4">
        {view.status === 'loading' && (
          <div role="status">
            <span className="sr-only">Carregando notas…</span>
            <Skeleton className="h-32 rounded-xl" />
          </div>
        )}
        {view.status === 'error' && (
          <div
            role="alert"
            className="border-expense/30 bg-expense-soft flex flex-wrap items-center gap-4 rounded-xl border p-5"
          >
            <CircleAlert className="text-expense size-5" aria-hidden="true" />
            <p className="text-foreground flex-1 text-sm">{view.message}</p>
            <Button variant="outline" onClick={() => void reload()}>
              Tentar novamente
            </Button>
          </div>
        )}
        {view.status === 'ready' &&
          (view.notes.length === 0 ? (
            <section className="border-border bg-card rounded-xl border p-6 sm:p-10">
              <h2 className="font-display text-3xl tracking-tight">
                Nenhuma nota em {formatYearMonthBR(month)}
              </h2>
              <p className="text-muted-foreground mt-3 max-w-lg">
                Depois de emitir a nota no emissor oficial, registre aqui o número, o valor e o
                cliente. Ligada ao recebimento, ela aparece no relatório mensal como “com documento
                fiscal”.
              </p>
              <Button size="lg" className="mt-6" onClick={() => setForm({ open: true })}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                Registrar nota
              </Button>
            </section>
          ) : (
            <>
              <p className="text-muted-foreground text-sm">
                <span className="numeric text-foreground font-medium">{active.length}</span>{' '}
                {active.length === 1 ? 'nota emitida' : 'notas emitidas'} ·{' '}
                <MoneyValue
                  cents={sumCents(active.map((n) => n.amount))}
                  className="text-foreground font-medium"
                />
                {canceledCount > 0 && ` · ${canceledCount} cancelada(s)`}
              </p>
              <ul
                aria-label={`Notas de ${formatYearMonthBR(month)}`}
                className="border-border bg-card divide-border divide-y rounded-xl border"
              >
                {view.notes.map((n) => {
                  const doc = n.documentId ? view.documents.get(n.documentId) : undefined
                  const label = `${fiscalNoteKindLabels[n.kind].split(' ')[0]} nº ${n.number}`
                  return (
                    <li
                      key={n.id}
                      aria-label={label}
                      className={cn(
                        'grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 px-4 py-3 sm:px-5',
                        n.canceled && 'opacity-70',
                      )}
                    >
                      <div className="min-w-0">
                        <p
                          className={cn(
                            'text-foreground font-medium',
                            n.canceled && 'text-muted-foreground line-through',
                          )}
                        >
                          {label}
                          {n.series && (
                            <span className="text-muted-foreground font-normal">
                              {' '}
                              · série {n.series}
                            </span>
                          )}
                        </p>
                        <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className="numeric">{formatDateBR(n.issuedOn)}</span>
                          {n.clientId && <span>{clientName.get(n.clientId) ?? 'Cliente'}</span>}
                          {n.revenueKind && <span>{revenueKindShort[n.revenueKind]}</span>}
                          {n.canceled ? (
                            <span className="bg-muted text-foreground/80 rounded px-1.5 py-0.5 font-medium">
                              Cancelada{n.cancelReason ? `: ${n.cancelReason}` : ''}
                            </span>
                          ) : n.transactionId ? (
                            <span className="inline-flex items-center gap-1">
                              <Link2 className="size-3" aria-hidden="true" />
                              Recebimento ligado
                            </span>
                          ) : (
                            <span className="text-pending-strong">Sem recebimento ligado</span>
                          )}
                          {doc && (
                            <span className="inline-flex items-center gap-1">
                              <Paperclip className="size-3" aria-hidden="true" />
                              Arquivo
                            </span>
                          )}
                        </p>
                      </div>
                      <MoneyValue
                        cents={n.amount}
                        className={cn(
                          'font-semibold',
                          n.canceled && 'text-muted-foreground line-through',
                        )}
                      />
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Ações da ${label}`}>
                            <MoreHorizontal aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {doc && (
                            <DropdownMenuItem onSelect={() => void openDocument(doc)}>
                              <ExternalLink aria-hidden="true" />
                              Abrir arquivo
                            </DropdownMenuItem>
                          )}
                          {!n.canceled && (
                            <>
                              {!doc && (
                                <DropdownMenuItem onSelect={() => setAttaching(n)}>
                                  <Paperclip aria-hidden="true" />
                                  Anexar arquivo da nota
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem onSelect={() => setForm({ open: true, note: n })}>
                                <Pencil aria-hidden="true" />
                                Alterar
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => setCanceling(n)}
                              >
                                <Ban aria-hidden="true" />
                                Marcar como cancelada
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </li>
                  )
                })}
              </ul>
            </>
          ))}
        <p className="text-muted-foreground flex items-start gap-2 text-xs">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Quando a nota é obrigatória depende da operação, do cliente e das regras do seu município
          e da sua atividade. Em caso de dúvida, confirme com seu contador ou com a prefeitura.
        </p>
      </div>

      <FiscalNoteFormDialog
        open={form.open}
        onOpenChange={(open) => !open && setForm({ open: false })}
        workspaceId={workspace.id}
        today={today}
        clients={clients}
        note={form.open ? form.note : undefined}
        onSaved={reload}
      />
      <CancelNoteDialog
        note={canceling}
        onOpenChange={(open) => !open && setCanceling(null)}
        onCanceled={reload}
      />
      <UploadDocumentDialog
        open={attaching !== null}
        onOpenChange={(open) => !open && setAttaching(null)}
        workspaceId={workspace.id}
        today={attaching?.issuedOn ?? today}
        title={attaching ? `Arquivo da nota nº ${attaching.number}` : undefined}
        defaultKind="invoice"
        onUploaded={async (documentId) => {
          if (attaching) await setFiscalNoteDocument(attaching.id, documentId)
        }}
        onSaved={reload}
      />
    </>
  )
}
