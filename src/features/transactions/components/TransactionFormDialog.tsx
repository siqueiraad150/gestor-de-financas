import { useState, type FormEvent } from 'react'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { formatCentsForInput } from '@/lib/finance/money'
import type { IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import type { Account } from '@/features/accounts/types'
import { createTransaction, updateTransaction } from '@/features/transactions/api'
import { TRANSACTION_TYPES, transactionTypeInfo } from '@/features/transactions/typeInfo'
import type { Category, Transaction, TransactionType } from '@/features/transactions/types'
import {
  DESCRIPTION_MAX,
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

  const info = transactionTypeInfo[values.type]
  const isTransfer = values.type === 'transfer'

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

        <Field data-invalid={!!errors.amount}>
          <FieldLabel htmlFor="tx-amount">Valor</FieldLabel>
          <div className="relative">
            <span
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center"
            >
              R$
            </span>
            <Input
              id="tx-amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              className="numeric h-11 pl-10 text-lg font-semibold"
              value={values.amount}
              onChange={(e) => update('amount', e.target.value)}
              aria-invalid={!!errors.amount}
              aria-describedby={describedBy('amount')}
            />
          </div>
          {fieldError('amount')}
        </Field>

        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="tx-description">Descrição</FieldLabel>
          <Input
            id="tx-description"
            autoComplete="off"
            maxLength={DESCRIPTION_MAX}
            placeholder={
              isTransfer
                ? 'Ex.: Reserva de emergência'
                : values.type === 'income'
                  ? 'Ex.: Salário'
                  : 'Ex.: Mercado'
            }
            value={values.description}
            onChange={(e) => update('description', e.target.value)}
            aria-invalid={!!errors.description}
            aria-describedby={describedBy('description')}
          />
          {fieldError('description')}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field data-invalid={!!errors.accountId}>
            <FieldLabel htmlFor="tx-account">
              {isTransfer ? 'Sai de' : values.type === 'income' ? 'Entra em' : 'Sai de'}
            </FieldLabel>
            <Select
              value={values.accountId || undefined}
              onValueChange={(v) => update('accountId', v)}
            >
              <SelectTrigger
                id="tx-account"
                className="w-full"
                aria-invalid={!!errors.accountId}
                aria-describedby={describedBy('accountId')}
              >
                <SelectValue placeholder="Escolha a conta" />
              </SelectTrigger>
              <SelectContent>
                {accountOptions.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                    {a.archivedAt && ' (arquivada)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldError('accountId')}
          </Field>

          {isTransfer ? (
            <Field data-invalid={!!errors.destinationAccountId}>
              <FieldLabel htmlFor="tx-destination">Entra em</FieldLabel>
              <Select
                value={values.destinationAccountId || undefined}
                onValueChange={(v) => update('destinationAccountId', v)}
              >
                <SelectTrigger
                  id="tx-destination"
                  className="w-full"
                  aria-invalid={!!errors.destinationAccountId}
                  aria-describedby={describedBy('destinationAccountId')}
                >
                  <SelectValue placeholder="Escolha a conta" />
                </SelectTrigger>
                <SelectContent>
                  {accountOptions.map((a) => (
                    <SelectItem key={a.id} value={a.id} disabled={a.id === values.accountId}>
                      {a.name}
                      {a.archivedAt && ' (arquivada)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldError('destinationAccountId')}
            </Field>
          ) : (
            <Field data-invalid={!!errors.categoryId}>
              <FieldLabel htmlFor="tx-category">Categoria</FieldLabel>
              <Select
                value={values.categoryId || undefined}
                onValueChange={(v) => update('categoryId', v)}
              >
                <SelectTrigger
                  id="tx-category"
                  className="w-full"
                  aria-invalid={!!errors.categoryId}
                  aria-describedby={describedBy('categoryId')}
                >
                  <SelectValue placeholder="Escolha a categoria" />
                </SelectTrigger>
                <SelectContent>
                  {categoryOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                      {c.archived && ' (arquivada)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldError('categoryId')}
            </Field>
          )}
        </div>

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
