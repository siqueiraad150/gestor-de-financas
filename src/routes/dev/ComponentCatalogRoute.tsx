import { useState, type ReactNode } from 'react'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Clock,
  Plus,
  ReceiptText,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatBRL, toCents } from '@/lib/finance/money'

/**
 * Catálogo do design system — APENAS EM DESENVOLVIMENTO.
 * Todos os valores abaixo são exemplos para validação visual, não dados reais.
 */

const swatches = [
  { name: 'Primária / texto', token: 'bg-primary', note: 'navy-900 · 14,6:1' },
  { name: 'Texto secundário', token: 'bg-muted-foreground', note: 'navy-600 · 6,1:1' },
  { name: 'Fundo', token: 'bg-background', note: 'canvas #F2F5F8' },
  { name: 'Superfície', token: 'bg-card', note: 'branco' },
  { name: 'Receita', token: 'bg-income', note: 'texto · 6,2:1' },
  { name: 'Receita (marca)', token: 'bg-income-strong', note: 'só preenchimento' },
  { name: 'Despesa', token: 'bg-expense', note: 'texto · 5,4:1' },
  { name: 'Despesa (marca)', token: 'bg-expense-strong', note: 'só preenchimento' },
  { name: 'Pendente', token: 'bg-pending', note: 'texto · 5,8:1' },
  { name: 'Transferência', token: 'bg-transfer', note: 'texto · 6,1:1' },
]

const sampleRows = [
  { id: 1, date: '02/12', description: 'Exemplo: serviço prestado', kind: 'income', cents: 185000 },
  { id: 2, date: '05/12', description: 'Exemplo: aluguel', kind: 'expense', cents: -120000 },
  {
    id: 3,
    date: '08/12',
    description: 'Exemplo: conta de energia',
    kind: 'pending',
    cents: -23490,
  },
  { id: 4, date: '10/12', description: 'Exemplo: para poupança', kind: 'transfer', cents: -50000 },
] as const

const kindBadge = {
  income: { label: 'Receita', icon: ArrowDownLeft },
  expense: { label: 'Despesa', icon: ArrowUpRight },
  pending: { label: 'Pendente', icon: Clock },
  transfer: { label: 'Transferência', icon: ArrowLeftRight },
} as const

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-border border-t py-8 first:border-t-0">
      <h2 className="text-muted-foreground mb-4 text-sm font-semibold tracking-wide uppercase">
        {title}
      </h2>
      {children}
    </section>
  )
}

export function ComponentCatalogRoute() {
  const [saving, setSaving] = useState(false)
  const [amountError, setAmountError] = useState(true)

  function simulateSave() {
    setSaving(true)
    window.setTimeout(() => {
      setSaving(false)
      toast.success('Exemplo salvo', { description: 'Feedback de sucesso após salvar.' })
    }, 900)
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <header className="mb-2">
        <p className="text-pending text-sm font-medium">
          Somente desenvolvimento · dados de exemplo
        </p>
        <h1 className="mt-1 text-2xl font-semibold">Catálogo do design system</h1>
        <p className="text-muted-foreground mt-1 max-w-prose">
          Tokens e componentes base. Use esta página para validar contraste, alinhamento e estados
          antes de compor telas.
        </p>
      </header>

      <Section title="Cores e contraste">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {swatches.map((s) => (
            <li key={s.token} className="text-sm">
              <div className={`border-border h-12 rounded-md border ${s.token}`} />
              <p className="mt-1.5 font-medium">{s.name}</p>
              <p className="text-muted-foreground text-xs">{s.note}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Tipografia">
        <div className="space-y-2">
          <p className="text-2xl font-semibold">Título de página · 24px semibold</p>
          <p className="text-lg font-semibold">Título de seção · 18px semibold</p>
          <p>Texto padrão · 16px para leitura e formulários.</p>
          <p className="text-muted-foreground text-sm">Texto auxiliar · 14px, contraste AA.</p>
          <p className="numeric text-2xl font-semibold">{formatBRL(toCents(1234567))}</p>
        </div>
      </Section>

      <Section title="Botões">
        <div className="flex flex-wrap items-center gap-3">
          <Button>
            <Plus data-icon="inline-start" />
            Nova movimentação
          </Button>
          <Button variant="secondary">Secundário</Button>
          <Button variant="outline">Contorno</Button>
          <Button variant="ghost">Discreto</Button>
          <Button variant="link">Link</Button>
          <Button variant="destructive">
            <Trash2 data-icon="inline-start" />
            Excluir
          </Button>
          <Button disabled>Desabilitado</Button>
          <Button onClick={simulateSave} disabled={saving} aria-busy={saving}>
            {saving && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {saving ? 'Salvando…' : 'Salvar (testar feedback)'}
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Anexar comprovante">
                <ReceiptText />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Anexar comprovante</TooltipContent>
          </Tooltip>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button size="sm">Pequeno</Button>
          <Button>Padrão</Button>
          <Button size="lg">Grande</Button>
        </div>
      </Section>

      <Section title="Campos de formulário">
        <FieldGroup className="max-w-md">
          <Field>
            <FieldLabel htmlFor="ex-desc">Descrição</FieldLabel>
            <Input id="ex-desc" placeholder="Ex.: Aluguel de dezembro" />
          </Field>
          <Field data-invalid={amountError}>
            <FieldLabel htmlFor="ex-amount">Valor</FieldLabel>
            <Input
              id="ex-amount"
              inputMode="decimal"
              className="numeric"
              aria-invalid={amountError}
              aria-describedby={amountError ? 'ex-amount-error' : 'ex-amount-help'}
              onChange={(e) => setAmountError(e.target.value.trim() === '')}
            />
            {amountError ? (
              <FieldError id="ex-amount-error">Informe um valor maior que zero.</FieldError>
            ) : (
              <FieldDescription id="ex-amount-help">Em reais. Ex.: 1.234,56</FieldDescription>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="ex-type">Tipo</FieldLabel>
            <Select defaultValue="expense">
              <SelectTrigger id="ex-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="income">Receita</SelectItem>
                <SelectItem value="expense">Despesa</SelectItem>
                <SelectItem value="transfer">Transferência</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </FieldGroup>
      </Section>

      <Section title="Status (cor + texto + ícone)">
        <div className="flex flex-wrap gap-2">
          {Object.entries(kindBadge).map(([kind, { label, icon: Icon }]) => (
            <Badge key={kind} variant={kind as keyof typeof kindBadge}>
              <Icon data-icon="inline-start" aria-hidden="true" />
              {label}
            </Badge>
          ))}
        </div>
      </Section>

      <Section title="Tabela financeira">
        <div className="border-border bg-card overflow-x-auto rounded-lg border">
          <Table>
            <TableCaption className="pb-3">Exemplo · dezembro de 2026 · valores em R$</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">Data</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sampleRows.map((row) => {
                const { label, icon: Icon } = kindBadge[row.kind]
                const tone =
                  row.kind === 'income'
                    ? 'text-income'
                    : row.kind === 'transfer'
                      ? 'text-transfer'
                      : row.kind === 'pending'
                        ? 'text-pending'
                        : 'text-foreground'
                return (
                  <TableRow key={row.id}>
                    <TableCell className="numeric text-muted-foreground">{row.date}</TableCell>
                    <TableCell className="font-medium">{row.description}</TableCell>
                    <TableCell>
                      <Badge variant={row.kind}>
                        <Icon data-icon="inline-start" aria-hidden="true" />
                        {label}
                      </Badge>
                    </TableCell>
                    <TableCell className={`numeric text-right font-medium ${tone}`}>
                      {formatBRL(toCents(row.cents))}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </Section>

      <Section title="Estados: carregando, vazio">
        <div className="grid gap-6 md:grid-cols-2">
          <div
            className="border-border bg-card space-y-3 rounded-lg border p-4"
            aria-busy="true"
            aria-label="Carregando exemplo"
          >
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-8 w-1/2" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
          <Empty className="border-border bg-card border border-dashed">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ReceiptText />
              </EmptyMedia>
              <EmptyTitle>Nenhuma movimentação neste período</EmptyTitle>
              <EmptyDescription>
                Registre a primeira receita ou despesa para acompanhar seu saldo.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm">
                <Plus data-icon="inline-start" />
                Nova movimentação
              </Button>
            </EmptyContent>
          </Empty>
        </div>
      </Section>

      <Section title="Diálogo e notificações">
        <div className="flex flex-wrap gap-3">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline">Abrir confirmação</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Cancelar lançamento?</DialogTitle>
                <DialogDescription>
                  O lançamento deixa de contar nos totais, mas continua no histórico.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Voltar</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button variant="destructive">Cancelar lançamento</Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Button
            variant="outline"
            onClick={() =>
              toast.error('Não foi possível salvar', {
                description: 'Verifique sua conexão e tente novamente.',
              })
            }
          >
            Notificação de erro
          </Button>
        </div>
      </Section>
    </main>
  )
}
