import { useState, type FormEvent } from 'react'
import { Repeat } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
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
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { formatCentsForInput } from '@/lib/finance/money'
import { formatDateBR, isIsoDate, type IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import type { Account } from '@/features/accounts/types'
import { createTransaction, updateTransaction } from '@/features/transactions/api'
import { TRANSACTION_TYPES, transactionTypeInfo } from '@/features/transactions/typeInfo'
import { EntryBasicsFields } from '@/features/transactions/components/EntryBasicsFields'
import { createRecurrence } from '@/features/recurrences/api'
import {
  describeRule,
  GENERATION_WINDOW_DAYS,
  monthlyRuleFrom,
} from '@/features/recurrences/schedule'
import { regenerateRecurrences } from '@/features/recurrences/sync'
import type { Category, Transaction, TransactionType } from '@/features/transactions/types'
import {
  NOTES_MAX,
  validateTransactionForm,
  type TransactionFormErrors,
  type TransactionFormValues,
} from '@/features/transactions/validation'

interface TransactionFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  today: IsoDate
  accounts: Account[]
  categories: Category[]
  /** Movimentação a editar; ausente = nova. */
  transaction?: Transaction
  onSaved: () => void | Promise<void>
}

/** Criação/edição de movimentação. O conteúdo é remontado a cada abertura (estado limpo). */
export function TransactionFormDialog({
  open,
  onOpenChange,
  ...props
}: TransactionFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        {open && <TransactionForm {...props} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function initialValues(
  transaction: Transaction | undefined,
  today: IsoDate,
): TransactionFormValues {
  if (!transaction) {
    return {
      type: 'expense',
      description: '',
      amount: '',
      accountId: '',
      destinationAccountId: '',
      categoryId: '',
      occurredOn: today,
      settled: true,
      paidOn: today,
      dueOn: '',
      notes: '',
    }
  }
  return {
    type: transaction.type,
    description: transaction.description,
    amount: formatCentsForInput(transaction.amount),
    accountId: transaction.accountId,
    destinationAccountId: transaction.destinationAccountId ?? '',
    categoryId: transaction.categoryId ?? '',
    occurredOn: transaction.occurredOn,
    settled: transaction.status === 'paid',
    paidOn: transaction.paidOn ?? today,
    dueOn: transaction.dueOn ?? '',
    notes: transaction.notes ?? '',
  }
}

function TransactionForm({
  workspaceId,
  today,
  accounts,
  categories,
  transaction,
  onSaved,
  onDone,
}: Omit<TransactionFormDialogProps, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const isEdit = !!transaction
  const [values, setValues] = useState(() => initialValues(transaction, today))
  const [errors, setErrors] = useState<TransactionFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [repeat, setRepeat] = useState(false)

  const info = transactionTypeInfo[values.type]
  // Dia da repetição: o vencimento (se pendente com vencimento) ou a data do lançamento.
  const anchor = !values.settled && isIsoDate(values.dueOn) ? values.dueOn : values.occurredOn
  const repeatPlan = isIsoDate(anchor) ? monthlyRuleFrom(anchor) : null

  // Opções: só ativas, exceto a que já está no lançamento em edição (o banco aceita manter).
  const accountOptions = accounts.filter(
    (a) =>
      a.archivedAt === null ||
      a.id === transaction?.accountId ||
      a.id === transaction?.destinationAccountId,
  )
  const categoryOptions = categories.filter(
    (c) =>
      c.kind === (values.type === 'income' ? 'income' : 'expense') &&
      (!c.archived || c.id === transaction?.categoryId),
  )

  function update<K extends keyof TransactionFormValues>(
    field: K,
    value: TransactionFormValues[K],
  ) {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  function changeType(type: TransactionType) {
    setErrors({})
    setValues((v) => ({
      ...v,
      type,
      // Categoria de despesa não serve para receita (e transferência não tem categoria).
      categoryId: categories.find((c) => c.id === v.categoryId)?.kind === type ? v.categoryId : '',
      destinationAccountId: type === 'transfer' ? v.destinationAccountId : '',
    }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateTransactionForm(values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setSubmitting(true)
    const result = transaction
      ? await updateTransaction(transaction.id, validation.data)
      : await createTransaction(workspaceId, validation.data)
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    if (!transaction && repeat && repeatPlan) {
      const recurrence = await createRecurrence(workspaceId, {
        type: validation.data.type,
        description: validation.data.description,
        amount: validation.data.amount,
        accountId: validation.data.accountId,
        destinationAccountId: validation.data.destinationAccountId,
        categoryId: validation.data.categoryId,
        ...repeatPlan.rule,
        startOn: repeatPlan.startOn,
        endOn: null,
        notes: validation.data.notes,
      })
      if (!recurrence.ok) {
        // O lançamento já foi salvo: avisa sem perder o que deu certo.
        toast.error(
          `${info.label} registrada, mas a repetição não foi criada: ${recurrence.message}`,
        )
      } else {
        await regenerateRecurrences(workspaceId)
      }
      await onSaved()
      if (recurrence.ok) toast.success(`${info.label} registrada e repetição criada`)
      onDone()
      return
    }
    await onSaved()
    toast.success(isEdit ? 'Movimentação atualizada' : `${info.label} registrada`)
    onDone()
  }

  const fieldError = (field: keyof TransactionFormValues) =>
    errors[field] ? <FieldError id={`tx-${field}-error`}>{errors[field]}</FieldError> : null
  const describedBy = (field: keyof TransactionFormValues, hint?: string) =>
    [errors[field] ? `tx-${field}-error` : null, hint].filter(Boolean).join(' ') || undefined

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>
          {isEdit ? `Editar ${info.label.toLowerCase()}` : 'Nova movimentação'}
        </DialogTitle>
        <DialogDescription>
          {isEdit
            ? 'As alterações ficam registradas no histórico. O tipo não pode ser trocado.'
            : 'Registre uma receita, uma despesa ou uma transferência entre suas contas.'}
        </DialogDescription>
      </DialogHeader>

      {!isEdit && (
        <SegmentedControl
          label="Tipo de movimentação"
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
          idPrefix="tx"
          values={values}
          errors={errors}
          onChange={update}
          accountOptions={accountOptions}
          categoryOptions={categoryOptions}
        />

        <Field data-invalid={!!errors.occurredOn}>
          <FieldLabel htmlFor="tx-occurred">Data</FieldLabel>
          <Input
            id="tx-occurred"
            type="date"
            className="numeric"
            value={values.occurredOn}
            onChange={(e) => update('occurredOn', e.target.value)}
            aria-invalid={!!errors.occurredOn}
            aria-describedby={describedBy('occurredOn', 'tx-occurred-hint')}
          />
          <FieldDescription id="tx-occurred-hint">
            Quando aconteceu: a compra, a venda, o serviço ou a transferência.
          </FieldDescription>
          {fieldError('occurredOn')}
        </Field>

        <div
          className={cn(
            'grid gap-4 rounded-lg border p-4 transition-colors duration-(--duration-fast)',
            values.settled
              ? 'border-border bg-muted/40'
              : 'border-pending-strong/40 bg-pending-soft',
          )}
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <label htmlFor="tx-settled" className="text-sm font-medium">
                {info.settledQuestion}
              </label>
              <p id="tx-settled-hint" className="text-muted-foreground text-xs">
                {values.settled
                  ? 'Entra no saldo atual da conta.'
                  : 'Fica pendente: não altera o saldo atual, só o previsto.'}
              </p>
            </div>
            <Switch
              id="tx-settled"
              checked={values.settled}
              onCheckedChange={(checked) => update('settled', checked)}
              aria-describedby="tx-settled-hint"
            />
          </div>

          {values.settled ? (
            <Field data-invalid={!!errors.paidOn}>
              <FieldLabel htmlFor="tx-paid">{info.settledDateLabel}</FieldLabel>
              <Input
                id="tx-paid"
                type="date"
                className="numeric bg-card"
                value={values.paidOn}
                onChange={(e) => update('paidOn', e.target.value)}
                aria-invalid={!!errors.paidOn}
                aria-describedby={describedBy('paidOn')}
              />
              {fieldError('paidOn')}
            </Field>
          ) : (
            <Field data-invalid={!!errors.dueOn}>
              <FieldLabel htmlFor="tx-due">Vencimento (opcional)</FieldLabel>
              <Input
                id="tx-due"
                type="date"
                className="numeric bg-card"
                value={values.dueOn}
                onChange={(e) => update('dueOn', e.target.value)}
                aria-invalid={!!errors.dueOn}
                aria-describedby={describedBy('dueOn')}
              />
              {fieldError('dueOn')}
            </Field>
          )}
        </div>

        {!isEdit && (
          <div className="grid gap-1">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="tx-repeat" className="flex items-center gap-2 text-sm font-medium">
                <Repeat className="text-muted-foreground size-4" aria-hidden="true" />
                Repetir todo mês
              </label>
              <Switch
                id="tx-repeat"
                checked={repeat}
                onCheckedChange={setRepeat}
                aria-describedby="tx-repeat-hint"
              />
            </div>
            <p id="tx-repeat-hint" className="text-muted-foreground text-xs">
              {repeat && repeatPlan
                ? `Cria também uma recorrência: ${describeRule(repeatPlan.rule).toLowerCase()}, a partir de ${formatDateBR(repeatPlan.startOn)}. Os próximos lançamentos aparecem como pendentes, até ${GENERATION_WINDOW_DAYS} dias antes do vencimento.`
                : 'Para contas fixas, salário e assinaturas. Você ajusta ou encerra em Recorrências.'}
            </p>
          </div>
        )}

        <Field data-invalid={!!errors.notes}>
          <FieldLabel htmlFor="tx-notes">Observações (opcional)</FieldLabel>
          <Textarea
            id="tx-notes"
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
              : `Registrar ${info.label.toLowerCase()}`}
        </Button>
      </DialogFooter>
    </form>
  )
}
