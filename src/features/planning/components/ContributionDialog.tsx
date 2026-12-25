import { useState, type FormEvent } from 'react'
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
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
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
import { formatCentsForInput, type Cents } from '@/lib/finance/money'
import type { IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { isCreditCard, type Account } from '@/features/accounts/types'
import { addContribution } from '@/features/planning/api'
import type { Goal } from '@/features/planning/types'
import {
  validateContributionForm,
  type ContributionFormErrors,
  type ContributionFormValues,
} from '@/features/planning/validation'

interface ContributionDialogProps {
  goal: Goal | null
  onOpenChange: (open: boolean) => void
  today: IsoDate
  accounts: Account[]
  /** Valor sugerido (o que falta no mês do plano). */
  suggested: Cents | null
  onSaved: () => void | Promise<void>
}

export function ContributionDialog({ goal, onOpenChange, ...props }: ContributionDialogProps) {
  return (
    <Dialog open={!!goal} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        {goal && <ContributionForm goal={goal} {...props} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

type ErrorField = keyof ContributionFormErrors

function ContributionForm({
  goal,
  today,
  accounts,
  suggested,
  onSaved,
  onDone,
}: Omit<ContributionDialogProps, 'goal' | 'onOpenChange'> & { goal: Goal; onDone: () => void }) {
  const [values, setValues] = useState<ContributionFormValues>(() => ({
    amount: suggested && suggested > 0 ? formatCentsForInput(suggested) : '',
    on: today,
    withTransfer: false,
    fromAccountId: '',
    toAccountId: '',
  }))
  const [errors, setErrors] = useState<ContributionFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const moneyAccounts = accounts.filter((a) => !isCreditCard(a) && a.archivedAt === null)

  function update<K extends keyof ContributionFormValues>(
    field: K,
    value: ContributionFormValues[K],
  ) {
    setValues((v) => ({ ...v, [field]: value }))
    if (field !== 'withTransfer' && errors[field as ErrorField])
      setErrors((e) => ({ ...e, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateContributionForm(values, today)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setSubmitting(true)
    const result = await addContribution({ goalId: goal.id, ...validation.data })
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success(
      validation.data.transfer ? 'Guardado, com a transferência lançada' : 'Valor guardado na meta',
    )
    onDone()
  }

  const fieldError = (field: ErrorField) =>
    errors[field] ? <FieldError id={`contrib-${field}-error`}>{errors[field]}</FieldError> : null
  const describedBy = (field: ErrorField) => (errors[field] ? `contrib-${field}-error` : undefined)

  const accountSelect = (id: string, field: 'fromAccountId' | 'toAccountId', label: string) => (
    <Field data-invalid={!!errors[field]}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={values[field] || undefined} onValueChange={(v) => update(field, v)}>
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={!!errors[field]}
          aria-describedby={describedBy(field)}
        >
          <SelectValue placeholder="Escolha a conta" />
        </SelectTrigger>
        <SelectContent>
          {moneyAccounts.map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {fieldError(field)}
    </Field>
  )

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Guardar em “{goal.name}”</DialogTitle>
        <DialogDescription>
          Registre quanto você separou para a meta. O valor entra no mês da data informada.
        </DialogDescription>
      </DialogHeader>

      <FieldGroup>
        <FormAlert message={formError} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.amount}>
            <FieldLabel htmlFor="contrib-amount">Valor</FieldLabel>
            <div className="relative">
              <span
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center"
              >
                R$
              </span>
              <Input
                id="contrib-amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0,00"
                className="numeric pl-10"
                value={values.amount}
                onChange={(e) => update('amount', e.target.value)}
                aria-invalid={!!errors.amount}
                aria-describedby={describedBy('amount')}
              />
            </div>
            {fieldError('amount')}
          </Field>
          <Field data-invalid={!!errors.on}>
            <FieldLabel htmlFor="contrib-date">Data</FieldLabel>
            <Input
              id="contrib-date"
              type="date"
              className="numeric"
              max={today}
              value={values.on}
              onChange={(e) => update('on', e.target.value)}
              aria-invalid={!!errors.on}
              aria-describedby={describedBy('on')}
            />
            {fieldError('on')}
          </Field>
        </div>

        <div className="border-border flex items-start justify-between gap-4 rounded-lg border p-3">
          <div>
            <label htmlFor="contrib-transfer" className="text-sm font-medium">
              Também lançar transferência entre minhas contas
            </label>
            <p id="contrib-transfer-hint" className="text-muted-foreground text-xs">
              {values.withTransfer
                ? 'Lança uma transferência paga. Transferência não é despesa: só muda o saldo das contas.'
                : 'Use se você separa o dinheiro numa conta própria, como uma poupança.'}
            </p>
          </div>
          <Switch
            id="contrib-transfer"
            checked={values.withTransfer}
            onCheckedChange={(checked) => update('withTransfer', checked)}
            aria-describedby="contrib-transfer-hint"
          />
        </div>

        {values.withTransfer && (
          <div className="grid gap-4 sm:grid-cols-2">
            {accountSelect('contrib-from', 'fromAccountId', 'Sai de')}
            {accountSelect('contrib-to', 'toAccountId', 'Vai para')}
          </div>
        )}
      </FieldGroup>

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={submitting}>
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={submitting} aria-busy={submitting}>
          {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {submitting ? 'Salvando…' : 'Guardar'}
        </Button>
      </DialogFooter>
    </form>
  )
}
