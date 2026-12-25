import { useState, type FormEvent } from 'react'
import { CalendarClock } from 'lucide-react'
import { toast } from 'sonner'
import { SegmentedControl } from '@/components/shared/SegmentedControl'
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
import { formatCentsForInput } from '@/lib/finance/money'
import { formatDateBR, isIsoDate, type IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import type { Account } from '@/features/accounts/types'
import { EntryBasicsFields } from '@/features/transactions/components/EntryBasicsFields'
import { entryAccountOptions } from '@/features/transactions/accountOptions'
import { TRANSACTION_TYPES, transactionTypeInfo } from '@/features/transactions/typeInfo'
import type { Category, TransactionType } from '@/features/transactions/types'
import { NOTES_MAX } from '@/features/transactions/validation'
import { createRecurrence, updateRecurrence } from '@/features/recurrences/api'
import {
  appearsOn,
  GENERATION_WINDOW_DAYS,
  monthName,
  nextDueDate,
} from '@/features/recurrences/schedule'
import { regenerateRecurrences } from '@/features/recurrences/sync'
import type { Recurrence, RecurrenceFrequency } from '@/features/recurrences/types'
import {
  validateRecurrenceForm,
  type RecurrenceFormErrors,
  type RecurrenceFormValues,
} from '@/features/recurrences/validation'

interface RecurrenceFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  today: IsoDate
  accounts: Account[]
  categories: Category[]
  /** Recorrência a editar; ausente = nova. */
  recurrence?: Recurrence
  onSaved: () => void | Promise<void>
}

export function RecurrenceFormDialog({ open, onOpenChange, ...props }: RecurrenceFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        {open && <RecurrenceForm {...props} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function initialValues(r: Recurrence | undefined, today: IsoDate): RecurrenceFormValues {
  if (!r) {
    return {
      type: 'expense',
      description: '',
      amount: '',
      accountId: '',
      destinationAccountId: '',
      categoryId: '',
      frequency: 'monthly',
      dayOfMonth: today.slice(8, 10).replace(/^0/, ''),
      monthOfYear: '',
      startOn: today,
      endOn: '',
      notes: '',
    }
  }
  return {
    type: r.type,
    description: r.description,
    amount: formatCentsForInput(r.amount),
    accountId: r.accountId,
    destinationAccountId: r.destinationAccountId ?? '',
    categoryId: r.categoryId ?? '',
    frequency: r.frequency,
    dayOfMonth: String(r.dayOfMonth),
    monthOfYear: r.monthOfYear ? String(r.monthOfYear) : '',
    startOn: r.startOn,
    endOn: r.endOn ?? '',
    notes: r.notes ?? '',
  }
}

/** Próximo vencimento pelos valores do formulário (só quando dia/mês/datas são válidos). */
function previewNextDue(values: RecurrenceFormValues, today: IsoDate): IsoDate | null {
  const day = Number(values.dayOfMonth)
  const month = Number(values.monthOfYear)
  if (!Number.isInteger(day) || day < 1 || day > 31 || !isIsoDate(values.startOn)) return null
  if (values.frequency === 'yearly' && !(month >= 1 && month <= 12)) return null
  if (values.endOn !== '' && !isIsoDate(values.endOn)) return null
  return nextDueDate(
    {
      frequency: values.frequency,
      dayOfMonth: day,
      monthOfYear: values.frequency === 'yearly' ? month : null,
      startOn: values.startOn,
      endOn: values.endOn === '' ? null : (values.endOn as IsoDate),
    },
    today,
  )
}

function RecurrenceForm({
  workspaceId,
  today,
  accounts,
  categories,
  recurrence,
  onSaved,
  onDone,
}: Omit<RecurrenceFormDialogProps, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const isEdit = !!recurrence
  const [values, setValues] = useState(() => initialValues(recurrence, today))
  const [errors, setErrors] = useState<RecurrenceFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const info = transactionTypeInfo[values.type]
  const options = entryAccountOptions(accounts, values.type, [
    recurrence?.accountId,
    recurrence?.destinationAccountId,
  ])
  const categoryOptions = categories.filter(
    (c) =>
      c.kind === (values.type === 'income' ? 'income' : 'expense') &&
      (!c.archived || c.id === recurrence?.categoryId),
  )
  const nextDue = previewNextDue(values, today)

  function update<K extends keyof RecurrenceFormValues>(field: K, value: RecurrenceFormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  function changeType(type: TransactionType) {
    setErrors({})
    setValues((v) => ({
      ...v,
      type,
      categoryId: categories.find((c) => c.id === v.categoryId)?.kind === type ? v.categoryId : '',
      destinationAccountId: type === 'transfer' ? v.destinationAccountId : '',
      // Cartão só serve para despesa.
      accountId:
        type !== 'expense' && accounts.find((a) => a.id === v.accountId)?.kind === 'credit_card'
          ? ''
          : v.accountId,
    }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateRecurrenceForm(values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setSubmitting(true)
    const result = recurrence
      ? await updateRecurrence(recurrence.id, validation.data)
      : await createRecurrence(workspaceId, validation.data)
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await regenerateRecurrences(workspaceId)
    await onSaved()
    toast.success(isEdit ? 'Recorrência atualizada' : 'Recorrência criada')
    onDone()
  }

  const fieldError = (field: keyof RecurrenceFormValues) =>
    errors[field] ? <FieldError id={`rec-${field}-error`}>{errors[field]}</FieldError> : null
  const describedBy = (field: keyof RecurrenceFormValues, hint?: string) =>
    [errors[field] ? `rec-${field}-error` : null, hint].filter(Boolean).join(' ') || undefined

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>
          {isEdit ? `Editar “${recurrence.description}”` : 'Nova recorrência'}
        </DialogTitle>
        <DialogDescription>
          {isEdit
            ? 'Vale para os próximos lançamentos. Os que já foram criados não mudam: ajuste-os em Lançamentos.'
            : `Cada lançamento é criado como pendente até ${GENERATION_WINDOW_DAYS} dias antes do vencimento. Você confirma quando pagar ou receber.`}
        </DialogDescription>
      </DialogHeader>

      {!isEdit && (
        <SegmentedControl
          label="Tipo de lançamento"
          value={values.type}
          onChange={changeType}
          options={TRANSACTION_TYPES.map((type) => ({
            value: type,
            label: transactionTypeInfo[type].label,
            icon: transactionTypeInfo[type].icon,
          }))}
          className="w-full"
        />
      )}

      <FieldGroup>
        <FormAlert message={formError} />

        <EntryBasicsFields
          idPrefix="rec"
          values={values}
          errors={errors}
          onChange={update}
          accountOptions={options.origin}
          destinationOptions={options.destination}
          categoryOptions={categoryOptions}
        />

        <fieldset className="border-border bg-muted/40 grid gap-4 rounded-lg border p-4">
          <legend className="sr-only">Quando vence</legend>
          <SegmentedControl<RecurrenceFrequency>
            label="Repetição"
            size="sm"
            value={values.frequency}
            onChange={(frequency) => update('frequency', frequency)}
            options={[
              { value: 'monthly', label: 'Todo mês' },
              { value: 'yearly', label: 'Todo ano' },
            ]}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={!!errors.dayOfMonth}>
              <FieldLabel htmlFor="rec-day">Dia do vencimento</FieldLabel>
              <Input
                id="rec-day"
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                className="numeric bg-card"
                value={values.dayOfMonth}
                onChange={(e) => update('dayOfMonth', e.target.value.replace(/\D/g, ''))}
                aria-invalid={!!errors.dayOfMonth}
                aria-describedby={describedBy('dayOfMonth', 'rec-day-hint')}
              />
              <FieldDescription id="rec-day-hint">
                De 1 a 31. Se o mês for mais curto, vence no último dia.
              </FieldDescription>
              {fieldError('dayOfMonth')}
            </Field>

            {values.frequency === 'yearly' && (
              <Field data-invalid={!!errors.monthOfYear}>
                <FieldLabel htmlFor="rec-month">Mês</FieldLabel>
                <Select
                  value={values.monthOfYear || undefined}
                  onValueChange={(v) => update('monthOfYear', v)}
                >
                  <SelectTrigger
                    id="rec-month"
                    className="bg-card w-full"
                    aria-invalid={!!errors.monthOfYear}
                    aria-describedby={describedBy('monthOfYear')}
                  >
                    <SelectValue placeholder="Escolha o mês" />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 12 }, (_, i) => (
                      <SelectItem key={i + 1} value={String(i + 1)}>
                        {capitalize(monthName(i + 1))}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldError('monthOfYear')}
              </Field>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={!!errors.startOn}>
              <FieldLabel htmlFor="rec-start">Começa em</FieldLabel>
              <Input
                id="rec-start"
                type="date"
                className="numeric bg-card"
                value={values.startOn}
                onChange={(e) => update('startOn', e.target.value)}
                aria-invalid={!!errors.startOn}
                aria-describedby={describedBy('startOn')}
              />
              {fieldError('startOn')}
            </Field>
            <Field data-invalid={!!errors.endOn}>
              <FieldLabel htmlFor="rec-end">Termina em (opcional)</FieldLabel>
              <Input
                id="rec-end"
                type="date"
                className="numeric bg-card"
                value={values.endOn}
                onChange={(e) => update('endOn', e.target.value)}
                aria-invalid={!!errors.endOn}
                aria-describedby={describedBy('endOn')}
              />
              {fieldError('endOn')}
            </Field>
          </div>

          <p
            aria-live="polite"
            className="text-muted-foreground flex items-start gap-2 text-sm"
            data-testid="rec-preview"
          >
            <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {nextDue ? (
              <span>
                Próximo vencimento:{' '}
                <strong className="text-foreground numeric">{formatDateBR(nextDue)}</strong>.
                Aparece como pendente em {formatDateBR(appearsOn(nextDue, today))}.
              </span>
            ) : (
              <span>Preencha o dia e as datas para ver o próximo vencimento.</span>
            )}
          </p>
        </fieldset>

        <Field data-invalid={!!errors.notes}>
          <FieldLabel htmlFor="rec-notes">Observações (opcional)</FieldLabel>
          <Textarea
            id="rec-notes"
            rows={2}
            maxLength={NOTES_MAX}
            value={values.notes}
            onChange={(e) => update('notes', e.target.value)}
            aria-invalid={!!errors.notes}
            aria-describedby={describedBy('notes')}
          />
          {fieldError('notes')}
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
          {submitting
            ? 'Salvando…'
            : isEdit
              ? 'Salvar alterações'
              : `Criar ${info.label.toLowerCase()} recorrente`}
        </Button>
      </DialogFooter>
    </form>
  )
}
