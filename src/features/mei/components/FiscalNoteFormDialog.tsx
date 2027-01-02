import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { formatBRL, formatCentsForInput } from '@/lib/finance/money'
import { addDays, formatDateBR, toIsoDate, type IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { listTransactions } from '@/features/transactions/api'
import type { Transaction } from '@/features/transactions/types'
import { createFiscalNote, updateFiscalNote } from '@/features/mei/api'
import {
  FISCAL_NOTE_KINDS,
  fiscalNoteKindLabels,
  REVENUE_KINDS,
  revenueKindLabels,
} from '@/features/mei/labels'
import type { Client, FiscalNote } from '@/features/mei/types'
import {
  validateFiscalNoteForm,
  type FiscalNoteFormErrors,
  type FiscalNoteFormValues,
} from '@/features/mei/validation'

const NONE = 'none'

export function FiscalNoteFormDialog({
  open,
  onOpenChange,
  workspaceId,
  today,
  clients,
  note,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  today: IsoDate
  clients: Client[]
  note?: FiscalNote
  onSaved: () => void | Promise<void>
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        {open && (
          <NoteForm
            workspaceId={workspaceId}
            today={today}
            clients={clients}
            note={note}
            onSaved={onSaved}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function NoteForm({
  workspaceId,
  today,
  clients,
  note,
  onSaved,
  onDone,
}: {
  workspaceId: string
  today: IsoDate
  clients: Client[]
  note?: FiscalNote
  onSaved: () => void | Promise<void>
  onDone: () => void
}) {
  const [values, setValues] = useState<FiscalNoteFormValues>({
    kind: note?.kind ?? 'nfse',
    number: note?.number ?? '',
    series: note?.series ?? '',
    issuedOn: note?.issuedOn ?? today,
    clientId: note?.clientId ?? '',
    amount: note ? formatCentsForInput(note.amount) : '',
    revenueKind: note?.revenueKind ?? '',
    description: note?.description ?? '',
    verificationCode: note?.verificationCode ?? '',
    transactionId: note?.transactionId ?? '',
    notes: note?.notes ?? '',
  })
  const [incomes, setIncomes] = useState<Transaction[]>([])
  const [errors, setErrors] = useState<FiscalNoteFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Recebimentos de 60 dias antes a 30 dias depois da emissão, para ligar a nota.
  const issued = /^\d{4}-\d{2}-\d{2}$/.test(values.issuedOn) ? toIsoDate(values.issuedOn) : today
  useEffect(() => {
    let active = true
    void listTransactions(workspaceId, {
      start: addDays(issued, -60),
      end: addDays(issued, 30),
    }).then((r) => {
      if (active && r.ok) {
        setIncomes(
          r.data.filter((t) => t.type === 'income' && t.status !== 'canceled' && !t.reversalOf),
        )
      }
    })
    return () => {
      active = false
    }
  }, [workspaceId, issued])

  const set = <K extends keyof FiscalNoteFormValues>(k: K, v: FiscalNoteFormValues[K]) => {
    setValues((s) => ({ ...s, [k]: v }))
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }))
  }

  function linkIncome(id: string) {
    const t = incomes.find((i) => i.id === id)
    setValues((s) => ({
      ...s,
      transactionId: id,
      // Preenche o que estiver vazio a partir do recebimento.
      amount: s.amount || (t ? formatCentsForInput(t.amount) : ''),
      clientId: s.clientId || t?.clientId || '',
      revenueKind:
        s.revenueKind ||
        (t?.revenueKind && REVENUE_KINDS.includes(t.revenueKind) ? t.revenueKind : ''),
    }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateFiscalNoteForm(values, note?.documentId ?? null)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setSubmitting(true)
    const result = note
      ? await updateFiscalNote(note.id, validation.data)
      : await createFiscalNote(workspaceId, validation.data)
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success(note ? 'Nota alterada' : 'Nota registrada')
    onDone()
  }

  const err = (k: keyof FiscalNoteFormValues) =>
    errors[k] ? <FieldError id={`note-${k}-error`}>{errors[k]}</FieldError> : null
  const aria = (k: keyof FiscalNoteFormValues) => ({
    'aria-invalid': !!errors[k],
    'aria-describedby': errors[k] ? `note-${k}-error` : undefined,
  })
  const activeClients = clients.filter((c) => !c.archived || c.id === values.clientId)

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>
          {note ? `Alterar nota nº ${note.number}` : 'Registrar nota emitida'}
        </DialogTitle>
        <DialogDescription>
          Copie os dados da nota que você emitiu no emissor oficial. Este sistema não emite nota:
          ele guarda o controle e liga a nota ao recebimento.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <FormAlert message={formError} />
        <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr_0.7fr]">
          <Field>
            <FieldLabel htmlFor="note-kind">Tipo</FieldLabel>
            <Select
              value={values.kind}
              onValueChange={(v) => set('kind', v as FiscalNoteFormValues['kind'])}
            >
              <SelectTrigger id="note-kind" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FISCAL_NOTE_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {fiscalNoteKindLabels[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field data-invalid={!!errors.number}>
            <FieldLabel htmlFor="note-number">Número</FieldLabel>
            <Input
              id="note-number"
              className="numeric"
              maxLength={60}
              value={values.number}
              onChange={(e) => set('number', e.target.value)}
              {...aria('number')}
            />
            {err('number')}
          </Field>
          <Field data-invalid={!!errors.series}>
            <FieldLabel htmlFor="note-series">Série</FieldLabel>
            <Input
              id="note-series"
              maxLength={20}
              value={values.series}
              onChange={(e) => set('series', e.target.value)}
              {...aria('series')}
            />
            {err('series')}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.issuedOn}>
            <FieldLabel htmlFor="note-issued">Data de emissão</FieldLabel>
            <Input
              id="note-issued"
              type="date"
              className="numeric"
              value={values.issuedOn}
              onChange={(e) => set('issuedOn', e.target.value)}
              {...aria('issuedOn')}
            />
            {err('issuedOn')}
          </Field>
          <Field data-invalid={!!errors.amount}>
            <FieldLabel htmlFor="note-amount">Valor da nota</FieldLabel>
            <Input
              id="note-amount"
              inputMode="decimal"
              className="numeric"
              placeholder="0,00"
              value={values.amount}
              onChange={(e) => set('amount', e.target.value)}
              {...aria('amount')}
            />
            {err('amount')}
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="note-income">Recebimento ligado (opcional)</FieldLabel>
          <Select
            value={values.transactionId || NONE}
            onValueChange={(v) => (v === NONE ? set('transactionId', '') : linkIncome(v))}
          >
            <SelectTrigger id="note-income" className="w-full" aria-describedby="note-income-hint">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Nenhum</SelectItem>
              {incomes.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.description} · {formatBRL(t.amount)} ·{' '}
                  {formatDateBR(t.paidOn ?? t.dueOn ?? t.occurredOn)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription id="note-income-hint">
            Recebimento com nota ligada aparece como “com documento fiscal” no relatório mensal.
          </FieldDescription>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="note-client">Cliente (opcional)</FieldLabel>
            <Select
              value={values.clientId || NONE}
              onValueChange={(v) => set('clientId', v === NONE ? '' : v)}
            >
              <SelectTrigger id="note-client" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Sem cliente</SelectItem>
                {activeClients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="note-revenue">Natureza (opcional)</FieldLabel>
            <Select
              value={values.revenueKind || NONE}
              onValueChange={(v) =>
                set('revenueKind', v === NONE ? '' : (v as FiscalNoteFormValues['revenueKind']))
              }
            >
              <SelectTrigger id="note-revenue" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Não informada</SelectItem>
                {REVENUE_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {revenueKindLabels[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="note-description">Descrição (opcional)</FieldLabel>
          <Input
            id="note-description"
            maxLength={300}
            value={values.description}
            onChange={(e) => set('description', e.target.value)}
            {...aria('description')}
          />
          {err('description')}
        </Field>
        <Field>
          <FieldLabel htmlFor="note-code">Código de verificação ou chave (opcional)</FieldLabel>
          <Input
            id="note-code"
            maxLength={100}
            className="numeric"
            value={values.verificationCode}
            onChange={(e) => set('verificationCode', e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="note-notes">Observações (opcional)</FieldLabel>
          <Textarea
            id="note-notes"
            rows={2}
            maxLength={1000}
            value={values.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        </Field>
      </FieldGroup>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={submitting}>
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={submitting} aria-busy={submitting}>
          {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {submitting ? 'Salvando…' : note ? 'Salvar' : 'Registrar nota'}
        </Button>
      </DialogFooter>
    </form>
  )
}
