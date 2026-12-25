import { useState, type FormEvent } from 'react'
import { Calculator } from 'lucide-react'
import { toast } from 'sonner'
import { MoneyValue } from '@/components/shared/MoneyValue'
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
import { formatBRL, formatCentsForInput, parseBRL } from '@/lib/finance/money'
import { formatYearMonthBR, yearMonthOf, type IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import type { Account } from '@/features/accounts/types'
import { createGoal, updateGoal } from '@/features/planning/api'
import { goalProgress } from '@/features/planning/goals'
import type { Goal } from '@/features/planning/types'
import {
  GOAL_NAME_MAX,
  parseMonthInput,
  validateGoalForm,
  type GoalFormErrors,
  type GoalFormValues,
} from '@/features/planning/validation'

interface GoalFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  today: IsoDate
  /** Contas de dinheiro que podem guardar a meta (ativas e sem outra meta ativa). */
  accounts: Account[]
  goal?: Goal
  onSaved: () => void | Promise<void>
}

export function GoalFormDialog({ open, onOpenChange, ...props }: GoalFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        {open && <GoalForm {...props} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function GoalForm({
  workspaceId,
  today,
  accounts,
  goal,
  onSaved,
  onDone,
}: Omit<GoalFormDialogProps, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const [values, setValues] = useState<GoalFormValues>(() => ({
    name: goal?.name ?? '',
    target: goal ? formatCentsForInput(goal.target) : '',
    targetMonth: goal?.targetMonth ?? '',
    accountId: goal?.accountId ?? '',
  }))
  const [errors, setErrors] = useState<GoalFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function update(field: keyof GoalFormValues, value: string) {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  // Prévia do quanto guardar por mês (mesmo cálculo da lista).
  const account = accounts.find((a) => a.id === values.accountId)
  const target = parseBRL(values.target)
  const month = parseMonthInput(values.targetMonth)
  const preview =
    account && target.ok && target.value > 0 && month && month >= yearMonthOf(today)
      ? goalProgress(
          {
            id: '',
            name: '',
            target: target.value,
            targetMonth: month,
            accountId: account.id,
            completedAt: null,
            archivedAt: null,
          },
          account.currentBalance,
          today,
        )
      : null

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateGoalForm(values, yearMonthOf(today))
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setSubmitting(true)
    const result = goal
      ? await updateGoal(goal.id, validation.data)
      : await createGoal(workspaceId, validation.data)
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success(goal ? 'Meta atualizada' : 'Meta criada')
    onDone()
  }

  const fieldError = (field: keyof GoalFormValues) =>
    errors[field] ? <FieldError id={`goal-${field}-error`}>{errors[field]}</FieldError> : null
  const describedBy = (field: keyof GoalFormValues, hint?: string) =>
    [errors[field] ? `goal-${field}-error` : null, hint].filter(Boolean).join(' ') || undefined

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{goal ? `Editar “${goal.name}”` : 'Nova meta'}</DialogTitle>
        <DialogDescription>
          O progresso é o saldo da conta escolhida. Para guardar, faça uma transferência para ela:
          transferência não é despesa, então o resultado do mês não muda.
        </DialogDescription>
      </DialogHeader>

      <FieldGroup>
        <FormAlert message={formError} />
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="goal-name">Nome</FieldLabel>
          <Input
            id="goal-name"
            autoComplete="off"
            maxLength={GOAL_NAME_MAX}
            placeholder="Ex.: Viagem, Reserva de emergência"
            value={values.name}
            onChange={(e) => update('name', e.target.value)}
            aria-invalid={!!errors.name}
            aria-describedby={describedBy('name')}
          />
          {fieldError('name')}
        </Field>

        <Field data-invalid={!!errors.target}>
          <FieldLabel htmlFor="goal-target">Quanto juntar</FieldLabel>
          <div className="relative">
            <span
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center"
            >
              R$
            </span>
            <Input
              id="goal-target"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              className="numeric pl-10"
              value={values.target}
              onChange={(e) => update('target', e.target.value)}
              aria-invalid={!!errors.target}
              aria-describedby={describedBy('target')}
            />
          </div>
          {fieldError('target')}
        </Field>

        <Field data-invalid={!!errors.targetMonth}>
          <FieldLabel htmlFor="goal-month">Prazo (opcional)</FieldLabel>
          <Input
            id="goal-month"
            type="month"
            placeholder="MM/AAAA"
            className="numeric"
            min={yearMonthOf(today)}
            value={values.targetMonth}
            onChange={(e) => update('targetMonth', e.target.value)}
            aria-invalid={!!errors.targetMonth}
            aria-describedby={describedBy('targetMonth', 'goal-month-hint')}
          />
          <FieldDescription id="goal-month-hint">
            Mês em que você quer ter o valor. Sem prazo, a meta só mostra quanto falta.
          </FieldDescription>
          {fieldError('targetMonth')}
        </Field>

        <Field data-invalid={!!errors.accountId}>
          <FieldLabel htmlFor="goal-account">Onde o dinheiro fica guardado</FieldLabel>
          <Select
            value={values.accountId || undefined}
            onValueChange={(v) => update('accountId', v)}
          >
            <SelectTrigger
              id="goal-account"
              className="w-full"
              aria-invalid={!!errors.accountId}
              aria-describedby={describedBy('accountId', 'goal-account-hint')}
            >
              <SelectValue placeholder="Escolha a conta" />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name} · {formatBRL(a.currentBalance)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription id="goal-account-hint">
            De preferência uma conta só para isso, como uma poupança. Cada conta guarda uma meta
            ativa por vez.
          </FieldDescription>
          {fieldError('accountId')}
        </Field>

        {preview && (
          <p aria-live="polite" className="bg-muted flex items-start gap-2 rounded-lg p-3 text-sm">
            <Calculator
              className="text-muted-foreground mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            {preview.monthly !== null ? (
              <span>
                Faltam <MoneyValue cents={preview.remaining} className="font-semibold" />. Guardando{' '}
                <MoneyValue cents={preview.monthly} className="font-semibold" /> por mês, você chega
                lá em {formatYearMonthBR(month!)} ({preview.monthsLeft}{' '}
                {preview.monthsLeft === 1 ? 'mês' : 'meses'}, contando este).
              </span>
            ) : (
              <span>A conta já tem o valor da meta.</span>
            )}
          </p>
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
          {submitting ? 'Salvando…' : goal ? 'Salvar alterações' : 'Criar meta'}
        </Button>
      </DialogFooter>
    </form>
  )
}
