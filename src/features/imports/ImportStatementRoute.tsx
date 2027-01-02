import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, CircleAlert, FileUp, Info } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { addDays, formatDateBR } from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { listAccounts } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'
import {
  createImportedTransaction,
  listAccountTransactions,
  listCategories,
  listPending,
  reconcilePending,
} from '@/features/transactions/api'
import type { Category, Transaction } from '@/features/transactions/types'
import {
  matchStatement,
  parseStatement,
  type LineMatch,
  type StatementLine,
} from '@/features/imports/statement'

const MAX_BYTES = 2 * 1024 * 1024

interface Row {
  line: StatementLine
  match: LineMatch
  selected: boolean
  categoryId: string
}

type Setup =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; accounts: Account[]; categories: Category[] }

const matchText = (m: LineMatch) => {
  switch (m.kind) {
    case 'imported':
      return 'Já importada'
    case 'pending':
      return `Dá baixa em: ${m.transaction.description}`
    case 'possible_duplicate':
      return `Parece já lançada: ${m.transaction.description}`
    case 'new':
      return 'Nova'
  }
}

export function ImportStatementRoute() {
  const workspace = useCurrentWorkspace()
  const [setup, setSetup] = useState<Setup>({ status: 'loading' })
  const [accountId, setAccountId] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [fileInfo, setFileInfo] = useState<{ name: string; skipped: number } | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [defaults, setDefaults] = useState({ income: '', expense: '' })
  const [inputKey, setInputKey] = useState(0)

  useEffect(() => {
    let active = true
    void Promise.all([listAccounts(workspace.id), listCategories(workspace.id)]).then(
      ([accounts, categories]) => {
        if (!active) return
        if (!accounts.ok) return setSetup({ status: 'error', message: accounts.message })
        if (!categories.ok) return setSetup({ status: 'error', message: categories.message })
        const usable = accounts.data.filter((a) => !a.archivedAt && a.kind !== 'credit_card')
        const cats = categories.data.filter((c) => !c.archived)
        setSetup({ status: 'ready', accounts: usable, categories: cats })
        setAccountId((id) => id || usable[0]?.id || '')
        setDefaults({
          income: cats.find((c) => c.kind === 'income')?.id ?? '',
          expense: cats.find((c) => c.kind === 'expense')?.id ?? '',
        })
      },
    )
    return () => {
      active = false
    }
  }, [workspace.id])

  const categories = useMemo(() => (setup.status === 'ready' ? setup.categories : []), [setup])
  const byKind = useMemo(
    () => ({
      income: categories.filter((c) => c.kind === 'income'),
      expense: categories.filter((c) => c.kind === 'expense'),
    }),
    [categories],
  )

  function reset() {
    setRows(null)
    setFileInfo(null)
    setFileError(null)
    setInputKey((k) => k + 1)
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    setFileError(null)
    setRows(null)
    if (!file || !accountId) return
    if (file.size > MAX_BYTES) {
      setFileError('Arquivo grande demais (máximo 2 MB). Exporte um período menor no banco.')
      return
    }
    if (!/\.(ofx|csv|txt)$/i.test(file.name)) {
      setFileError('Use um arquivo .ofx ou .csv exportado pelo banco.')
      return
    }
    setReading(true)
    const buffer = await file.arrayBuffer()
    // Bancos brasileiros ainda exportam em Latin-1: se o UTF-8 falhar, tenta windows-1252.
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
    } catch {
      text = new TextDecoder('windows-1252').decode(buffer)
    }
    const parsed = parseStatement(file.name, text)
    if (!parsed.ok) {
      setReading(false)
      setFileError(parsed.message)
      return
    }
    if (parsed.lines.length === 0) {
      setReading(false)
      setFileError('Nenhum lançamento válido no arquivo.')
      return
    }
    const dates = parsed.lines.map((l) => l.date).sort()
    const range = { start: addDays(dates[0], -40), end: addDays(dates[dates.length - 1], 40) }
    const [existing, pending] = await Promise.all([
      listAccountTransactions(workspace.id, accountId, range),
      listPending(workspace.id),
    ])
    setReading(false)
    if (!existing.ok || !pending.ok) {
      setFileError('Não foi possível comparar com as movimentações. Tente novamente.')
      return
    }
    const pool = new Map<string, Transaction>()
    for (const t of existing.data) pool.set(t.id, t)
    for (const t of pending.data) if (t.accountId === accountId) pool.set(t.id, t)
    const matches = matchStatement(parsed.lines, [...pool.values()])
    setFileInfo({ name: file.name, skipped: parsed.skipped })
    setRows(
      parsed.lines.map((line, i) => ({
        line,
        match: matches[i],
        selected: matches[i].kind === 'new' || matches[i].kind === 'pending',
        categoryId: '',
      })),
    )
  }

  const update = (i: number, patch: Partial<Row>) =>
    setRows((rs) => rs && rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  const selected = rows?.filter((r) => r.selected) ?? []
  const missingCategory = selected.some(
    (r) =>
      r.match.kind !== 'pending' &&
      !(r.categoryId || (r.line.direction === 'in' ? defaults.income : defaults.expense)),
  )

  async function runImport() {
    if (!rows) return
    setImporting(true)
    let created = 0
    let reconciled = 0
    const failures: string[] = []
    for (const r of rows) {
      if (!r.selected || r.match.kind === 'imported') continue
      const { line } = r
      if (r.match.kind === 'pending') {
        const result = await reconcilePending(r.match.transaction.id, line.date, line.ref)
        if (result.ok) reconciled++
        else failures.push(`${line.description}: ${result.message}`)
        continue
      }
      const type = line.direction === 'in' ? 'income' : 'expense'
      const result = await createImportedTransaction(workspace.id, {
        type,
        status: 'paid',
        description: line.description,
        amount: line.amount,
        accountId,
        destinationAccountId: null,
        categoryId: r.categoryId || (type === 'income' ? defaults.income : defaults.expense),
        occurredOn: line.date,
        dueOn: null,
        paidOn: line.date,
        notes: 'Importado do extrato',
        importRef: line.ref,
      })
      if (result.ok) created++
      else failures.push(`${line.description}: ${result.message}`)
    }
    setImporting(false)
    if (created + reconciled > 0) {
      toast.success(
        `${created} lançamento(s) criado(s)` +
          (reconciled ? ` e ${reconciled} pendência(s) baixada(s)` : ''),
      )
    }
    if (failures.length > 0) {
      toast.error(`${failures.length} linha(s) não foram importadas`, {
        description: failures.slice(0, 3).join(' · '),
      })
    }
    reset()
  }

  const transactionsPath = `/app/${workspace.id}/movimentacoes`

  return (
    <>
      <PageHeader
        eyebrow="Movimentações"
        title="Importar extrato"
        description="Envie o extrato do banco (OFX ou CSV). Antes de gravar, você confere cada linha: o que já estava pendente é baixado, o que parece repetido fica desmarcado."
        actions={
          <Button variant="outline" asChild>
            <Link to={transactionsPath}>
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              Voltar às movimentações
            </Link>
          </Button>
        }
      />

      <div className="mt-8 grid gap-6">
        {setup.status === 'loading' && (
          <p role="status" className="text-muted-foreground text-sm">
            Carregando contas…
          </p>
        )}
        {setup.status === 'error' && (
          <p role="alert" className="text-expense-strong text-sm">
            {setup.message}
          </p>
        )}
        {setup.status === 'ready' && setup.accounts.length === 0 && (
          <section className="border-border bg-card rounded-xl border p-6">
            <p className="text-foreground">
              Cadastre primeiro a conta do banco (cartão de crédito não entra aqui).
            </p>
            <Button asChild className="mt-4">
              <Link to={`/app/${workspace.id}/contas`}>Cadastrar conta</Link>
            </Button>
          </section>
        )}
        {setup.status === 'ready' && setup.accounts.length > 0 && (
          <section
            aria-labelledby="import-file"
            className="border-border bg-card grid gap-4 rounded-xl border p-5 sm:grid-cols-2 sm:p-6"
          >
            <h2 id="import-file" className="sr-only">
              Arquivo e conta
            </h2>
            <Field>
              <FieldLabel htmlFor="import-account">Conta do extrato</FieldLabel>
              <Select
                value={accountId}
                onValueChange={(v) => {
                  setAccountId(v)
                  reset()
                }}
              >
                <SelectTrigger id="import-account" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {setup.accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="import-input">Arquivo do banco</FieldLabel>
              <input
                key={inputKey}
                id="import-input"
                type="file"
                accept=".ofx,.csv,.txt,text/csv,application/x-ofx"
                onChange={(e) => void onFile(e)}
                disabled={reading || importing}
                aria-describedby={fileError ? 'import-error' : 'import-hint'}
                className="border-input file:bg-muted file:text-foreground block w-full rounded-md border text-sm file:mr-3 file:border-0 file:px-3 file:py-2 file:font-medium"
              />
              {fileError ? (
                <p id="import-error" role="alert" className="text-expense-strong text-sm">
                  {fileError}
                </p>
              ) : (
                <FieldDescription id="import-hint">
                  OFX ou CSV com colunas Data, Descrição e Valor (ou Entrada/Saída). Até 2 MB.
                </FieldDescription>
              )}
            </Field>
            {reading && (
              <p role="status" className="text-muted-foreground flex items-center gap-2 text-sm">
                <Spinner aria-hidden="true" /> Lendo o arquivo e comparando…
              </p>
            )}
          </section>
        )}

        {rows && fileInfo && (
          <section aria-labelledby="import-preview" className="grid gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="import-preview" className="text-lg font-semibold tracking-tight">
                  Conferir {rows.length} linha(s) de {fileInfo.name}
                </h2>
                <p className="text-muted-foreground text-sm">
                  {selected.length} marcada(s) para importar
                  {fileInfo.skipped > 0 &&
                    ` · ${fileInfo.skipped} linha(s) ignoradas (sem data ou valor)`}
                </p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="default-income">Categoria padrão das entradas</FieldLabel>
                <Select
                  value={defaults.income}
                  onValueChange={(v) => setDefaults((d) => ({ ...d, income: v }))}
                >
                  <SelectTrigger id="default-income" className="w-full">
                    <SelectValue placeholder="Escolha" />
                  </SelectTrigger>
                  <SelectContent>
                    {byKind.income.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="default-expense">Categoria padrão das saídas</FieldLabel>
                <Select
                  value={defaults.expense}
                  onValueChange={(v) => setDefaults((d) => ({ ...d, expense: v }))}
                >
                  <SelectTrigger id="default-expense" className="w-full">
                    <SelectValue placeholder="Escolha" />
                  </SelectTrigger>
                  <SelectContent>
                    {byKind.expense.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <ul
              aria-label="Linhas do extrato"
              className="border-border bg-card divide-border divide-y rounded-xl border"
            >
              {rows.map((r, i) => {
                const incoming = r.line.direction === 'in'
                const disabled = r.match.kind === 'imported'
                const options = incoming ? byKind.income : byKind.expense
                const id = `line-${i}`
                return (
                  <li
                    key={r.line.ref}
                    className={cn(
                      'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5',
                      disabled && 'opacity-60',
                    )}
                  >
                    <input
                      id={id}
                      type="checkbox"
                      className="accent-workspace size-4"
                      checked={r.selected}
                      disabled={disabled}
                      onChange={(e) => update(i, { selected: e.target.checked })}
                      aria-describedby={`${id}-status`}
                    />
                    <label htmlFor={id} className="min-w-0">
                      <span className="text-foreground block truncate font-medium">
                        {r.line.description}
                      </span>
                      <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
                        <span className="numeric">{formatDateBR(r.line.date)}</span>
                        <span
                          id={`${id}-status`}
                          className={cn(
                            r.match.kind === 'pending' && 'text-income-strong font-medium',
                            r.match.kind === 'possible_duplicate' &&
                              'text-pending-strong font-medium',
                          )}
                        >
                          {matchText(r.match)}
                        </span>
                      </span>
                    </label>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 font-semibold',
                        incoming ? 'text-income-strong' : 'text-foreground',
                      )}
                    >
                      {incoming ? (
                        <ArrowDownLeft className="size-3.5" aria-label="Entrada" />
                      ) : (
                        <ArrowUpRight className="size-3.5" aria-label="Saída" />
                      )}
                      <MoneyValue cents={r.line.amount} />
                    </span>
                    {r.selected && r.match.kind !== 'pending' && r.match.kind !== 'imported' && (
                      <div className="col-span-3 sm:col-start-2 sm:col-end-4">
                        <Select
                          value={r.categoryId || (incoming ? defaults.income : defaults.expense)}
                          onValueChange={(v) => update(i, { categoryId: v })}
                        >
                          <SelectTrigger
                            size="sm"
                            className="w-full sm:w-72"
                            aria-label={`Categoria de ${r.line.description}`}
                          >
                            <SelectValue placeholder="Categoria" />
                          </SelectTrigger>
                          <SelectContent>
                            {options.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>

            {missingCategory && (
              <p role="alert" className="text-expense-strong flex items-center gap-2 text-sm">
                <CircleAlert className="size-4" aria-hidden="true" />
                Escolha uma categoria para as linhas marcadas (crie categorias em Configurações).
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                size="lg"
                onClick={() => void runImport()}
                disabled={importing || selected.length === 0 || missingCategory}
                aria-busy={importing}
              >
                {importing ? (
                  <Spinner data-icon="inline-start" aria-hidden="true" />
                ) : (
                  <FileUp data-icon="inline-start" aria-hidden="true" />
                )}
                {importing ? 'Importando…' : `Importar ${selected.length} linha(s)`}
              </Button>
              <Button size="lg" variant="outline" onClick={reset} disabled={importing}>
                Descartar
              </Button>
            </div>
            {workspace.kind === 'mei' && (
              <p className="text-muted-foreground flex items-start gap-2 text-xs">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                Entradas importadas ficam “a classificar”: um PIX recebido pode ser venda, serviço,
                dinheiro seu ou estorno. Classifique em Recebimentos para entrarem no faturamento.
              </p>
            )}
          </section>
        )}
        <p className="text-muted-foreground text-xs">
          Nada é gravado antes de você confirmar. As linhas entram como pagas na data do extrato e
          guardam a referência da linha, para não serem importadas duas vezes.
        </p>
      </div>
    </>
  )
}
