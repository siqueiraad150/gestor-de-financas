import { useMemo, useState, type ReactNode } from 'react'
import {
  CircleAlert,
  Download,
  ExternalLink,
  Link2,
  MoreHorizontal,
  Pencil,
  Search,
  Trash2,
  Upload,
} from 'lucide-react'
import { MonthNav } from '@/components/shared/MonthNav'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  formatDateBR,
  formatYearMonthBR,
  todayInTimeZone,
  yearMonthOf,
  type YearMonth,
} from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import { DOCUMENT_KINDS, documentKindLabels, formatBytes } from '@/features/documents/documentKinds'
import { DeleteDocumentDialog } from '@/features/documents/components/DeleteDocumentDialog'
import { FileTypeIcon } from '@/features/documents/components/FileTypeIcon'
import { EditDocumentDialog } from '@/features/documents/components/EditDocumentDialog'
import { UploadDocumentDialog } from '@/features/documents/components/UploadDocumentDialog'
import { filterDocuments, totalBytes, type KindFilter } from '@/features/documents/filter'
import { downloadDocument, openDocument } from '@/features/documents/openDocument'
import type { FinanceDocument } from '@/features/documents/types'
import { useDocuments, type DocumentsData } from '@/features/documents/useDocuments'

const kindOptions = [
  { value: 'all', label: 'Todos os tipos' },
  ...DOCUMENT_KINDS.map((k) => ({ value: k, label: documentKindLabels[k] })),
] as const satisfies readonly { value: KindFilter; label: string }[]

/** `tabs`: subnavegação opcional (no MEI, aba "Arquivos" de Notas fiscais). */
export function DocumentsRoute({
  tabs,
  title = 'Documentos',
}: {
  tabs?: ReactNode
  title?: string
}) {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const [month, setMonth] = useState<YearMonth>(() => yearMonthOf(today))
  const { state, reload, retry } = useDocuments(workspace.id)
  const [uploading, setUploading] = useState(false)

  const data = state.status === 'ready' ? state.data : null
  const hasAny = (data?.documents.length ?? 0) > 0

  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title={title}
        description="Comprovantes, notas fiscais e contratos guardados de forma privada. Dá para ligar um comprovante a uma movimentação pelo menu dela, em Movimentações."
        actions={
          hasAny && (
            <Button size="lg" onClick={() => setUploading(true)}>
              <Upload data-icon="inline-start" aria-hidden="true" />
              Enviar documento
            </Button>
          )
        }
      />

      {tabs}

      <div className="mt-6">
        {state.status === 'loading' && (
          <div role="status" className="grid gap-3">
            <span className="sr-only">Carregando documentos…</span>
            <Skeleton className="h-10 w-64 rounded-lg" />
            <Skeleton className="h-40 rounded-xl" />
          </div>
        )}
        {state.status === 'error' && (
          <div
            role="alert"
            className="border-expense/30 bg-expense-soft flex flex-wrap items-center gap-4 rounded-xl border p-5"
          >
            <CircleAlert className="text-expense size-5" aria-hidden="true" />
            <p className="text-foreground flex-1 text-sm">{state.message}</p>
            <Button variant="outline" onClick={retry}>
              Tentar novamente
            </Button>
          </div>
        )}
        {data &&
          (hasAny ? (
            <DocumentsContent
              data={data}
              month={month}
              current={yearMonthOf(today)}
              onMonthChange={setMonth}
              reload={reload}
            />
          ) : (
            <EmptyDocuments onUpload={() => setUploading(true)} />
          ))}
      </div>

      <UploadDocumentDialog
        open={uploading}
        onOpenChange={setUploading}
        workspaceId={workspace.id}
        today={today}
        onSaved={async () => {
          await reload()
        }}
      />
    </>
  )
}

function DocumentsContent({
  data,
  month,
  current,
  onMonthChange,
  reload,
}: {
  data: DocumentsData
  month: YearMonth
  current: YearMonth
  onMonthChange: (month: YearMonth) => void
  reload: () => Promise<void>
}) {
  const [kind, setKind] = useState<KindFilter>('all')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<FinanceDocument | null>(null)
  const [deleting, setDeleting] = useState<FinanceDocument | null>(null)

  const label = (id: string) => data.transactions.get(id)?.description
  const visible = useMemo(
    () =>
      filterDocuments(data.documents, {
        month,
        kind,
        search,
        transactionLabel: (id) => data.transactions.get(id)?.description,
      }),
    [data, month, kind, search],
  )
  const searching = search.trim() !== ''
  const used = totalBytes(data.documents)

  return (
    <div className="grid gap-5">
      <p className="text-muted-foreground text-sm">
        <span className="numeric text-foreground font-medium">{data.documents.length}</span>{' '}
        {data.documents.length === 1 ? 'documento' : 'documentos'} neste ambiente ·{' '}
        <span className="numeric text-foreground font-medium">{formatBytes(used)}</span> usados
      </p>

      {!searching && <MonthNav month={month} current={current} onChange={onMonthChange} />}

      <div
        role="group"
        aria-label="Filtros"
        className="flex flex-wrap items-center gap-x-3 gap-y-2"
      >
        <div className="relative w-full sm:w-64">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Buscar em todos os meses"
            placeholder="Buscar em todos os meses"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8"
          />
        </div>
        <Select value={kind} onValueChange={(v) => setKind(v as KindFilter)}>
          <SelectTrigger size="sm" aria-label="Filtrar por tipo" className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {kindOptions.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {visible.length === 0 ? (
        <p className="border-border text-muted-foreground rounded-xl border border-dashed px-5 py-8 text-center text-sm">
          {searching
            ? 'Nenhum documento encontrado com essa busca.'
            : kind !== 'all'
              ? `Nenhum documento do tipo “${documentKindLabels[kind]}” em ${formatYearMonthBR(month)}.`
              : `Nenhum documento com data em ${formatYearMonthBR(month)}. Use as setas para ver outros meses.`}
        </p>
      ) : (
        <section
          aria-label={
            searching ? 'Resultado da busca' : `Documentos de ${formatYearMonthBR(month)}`
          }
        >
          {searching && (
            <h2 className="text-muted-foreground mb-2 text-sm font-medium">
              {visible.length} {visible.length === 1 ? 'resultado' : 'resultados'} em todos os meses
            </h2>
          )}
          <ul className="border-border bg-card divide-border divide-y rounded-xl border">
            {visible.map((doc) => (
              <li key={doc.id} aria-label={doc.name}>
                <DocumentRow
                  doc={doc}
                  linkedTo={doc.transactionId ? label(doc.transactionId) : undefined}
                  onEdit={() => setEditing(doc)}
                  onDelete={() => setDeleting(doc)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <EditDocumentDialog
        document={editing}
        onOpenChange={(open) => !open && setEditing(null)}
        onSaved={reload}
      />
      <DeleteDocumentDialog
        document={deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        onDeleted={reload}
      />
    </div>
  )
}

function DocumentRow({
  doc,
  linkedTo,
  onEdit,
  onDelete,
}: {
  doc: FinanceDocument
  linkedTo: string | undefined
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 sm:gap-x-4 sm:px-5">
      <span className="bg-muted text-muted-foreground grid size-9 place-items-center rounded-lg">
        <FileTypeIcon mimeType={doc.mimeType} className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-foreground font-medium break-words">{doc.name}</p>
        <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          <span className="bg-muted text-foreground/80 rounded px-1.5 py-0.5 font-medium">
            {documentKindLabels[doc.kind]}
          </span>
          <span className="numeric">{formatDateBR(doc.documentOn)}</span>
          <span className="numeric">{formatBytes(doc.size)}</span>
          {doc.transactionId && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <Link2 className="size-3 shrink-0" aria-hidden="true" />
              <span className="break-words">{linkedTo ?? 'Movimentação'}</span>
            </span>
          )}
        </p>
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Abrir ${doc.name}`}
          onClick={() => void openDocument(doc)}
        >
          <ExternalLink data-icon="inline-start" aria-hidden="true" />
          <span className="hidden sm:inline">Abrir</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Ações de “${doc.name}”`}>
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => void downloadDocument(doc)}>
              <Download aria-hidden="true" />
              Baixar
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil aria-hidden="true" />
              Alterar nome, tipo ou data
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 aria-hidden="true" />
              Excluir
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}

function EmptyDocuments({ onUpload }: { onUpload: () => void }) {
  return (
    <section
      aria-labelledby="documentos-vazio"
      className="border-border bg-card rounded-xl border p-6 sm:p-10"
    >
      <h2 id="documentos-vazio" className="font-display text-3xl leading-tight tracking-tight">
        Nenhum documento ainda
      </h2>
      <p className="text-muted-foreground mt-3 max-w-lg">
        Guarde aqui comprovantes de pagamento, notas fiscais e contratos (PDF ou imagem, até 10 MB).
        Para ligar um comprovante a um pagamento, abra o menu da movimentação e escolha “Anexar
        comprovante”.
      </p>
      <Button size="lg" className="mt-6" onClick={onUpload}>
        <Upload data-icon="inline-start" aria-hidden="true" />
        Enviar documento
      </Button>
    </section>
  )
}
