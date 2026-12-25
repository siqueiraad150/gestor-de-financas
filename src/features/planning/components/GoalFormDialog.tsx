import { useState, type FormEvent } from 'react'
import { CalendarRange } from 'lucide-react'
import { toast } from 'sonner'
import { MoneyValue } from '@/components/shared/MoneyValue'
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
import { formatCentsForInput, parseBRL, toCents, ZERO_CENTS, type Cents } from '@/lib/finance/money'
import { formatYearMonthBR, yearMonthOf, type IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { createGoal, updateGoal } from '@/features/planning/api'
import { planSchedule, planSummary } from '@/features/planning/goals'
import type { Goal } from '@/features/planning/types'
import {
  GOAL_NAME_MAX,
  parseMonthInput,
  validateGoalForm,
  type GoalFormErrors,
  type GoalFormValues,
  type StartMode,
} from '@/features/planning/validation'

interface GoalFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  today: IsoDate
  goal?: Goal
  /** Só na edição: depósitos feitos antes do mês atual (descontados do novo plano). */
  savedBeforeCurrent?: Cents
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

const START_OPTIONS = [
  { value: 'zero', label: 'Começar do zero' },
  { value: 'initial', label: 'Já tenho um valor' },
] as const

function GoalForm({
  workspaceId,
  today,
  goal,
  savedBeforeCurrent = ZERO_CENTS,
  onSaved,
  onDone,
}: Omit<GoalFormDialogProps, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const [values, setValues] = useState<GoalFormValues>(() => ({
    name: goal?.name ?? '',
    target: goal ? formatCentsForInput(goal.target) : '',
    targetMonth: goal?.targetMonth ?? '',
    startMode: goal && goal.initial > 0 ? 'initial' : 'zero',
    initial: goal && goal.initial > 0 ? formatCentsForInput(goal.initial) : '',
  }))
  const [errors, setErrors] = useState<GoalFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const currentMonth = yearMonthOf(today)

  function update<K extends keyof GoalFormValues>(field: K, value: GoalFormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  // Prévia do plano: mesmo cálculo do banco (do mês atual até o prazo).
  const target = parseBRL(values.target)
  const initial = values.startMode === 'initial' ? parseBRL(values.initial) : null
  const month = parseMonthInput(values.targetMonth)
  const toPlan =
    target.ok && (!initial || initial.ok)
      ? target.value - (initial?.ok ? initial.value : 0) - savedBeforeCurrent
      : null
  const plan =
    toPlan !== null && toPlan > 0 && month && month >= currentMonth
      ? planSummary(planSchedule(toCents(toPlan), currentMonth, month))
      : null

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateGoalForm(values, currentMonth)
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
    toast.success(goal ? 'Meta atualizada' : 'Meta criada com o plano mês a mês')
    onDone()
  }

  const fieldError = (field: keyof GoalFormValues) =>
    errors[field] ? <FieldError id={`goal-${field}-error`}>{errors[field]}</FieldError> : null
  const describedBy = (field: keyof GoalFormValues, hint?: string) =>
    [errors[field] ? `goal-${field}-error` : null, hint].filter(Boolean).join(' ') || undefined

  const moneyInput = (id: string, field: 'target' | 'initial', hint?: string) => (
    <div className="relative">
      <span
        aria-hidden="true"
        className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center"
      >
        R$
      </span>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        className="numeric pl-10"
        value={values[field]}
        onChange={(e) => update(field, e.target.value)}
        aria-invalid={!!errors[field]}
        aria-describedby={describedBy(field, hint)}
      />
    </div>
  )

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{goal ? `Editar “${goal.name}”` : 'Nova meta'}</DialogTitle>
        <DialogDescription>
          {goal
            ? 'Mudar o valor ou o prazo refaz o plano a partir deste mês. O que você já guardou continua contando.'
            : 'O sistema divide o valor pelos meses até o prazo. A cada mês você registra quanto guardou.'}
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

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.target}>
            <FieldLabel htmlFor="goal-target">Quanto juntar</FieldLabel>
            {moneyInput('goal-target', 'target')}
            {fieldError('target')}
          </Field>
          <Field data-invalid={!!errors.targetMonth}>
            <FieldLabel htmlFor="goal-month">Até quando</FieldLabel>
            <Input
              id="goal-month"
              type="month"
              placeholder="MM/AAAA"
              className="numeric"
              min={currentMonth}
              value={values.targetMonth}
              onChange={(e) => update('targetMonth', e.target.value)}
              aria-invalid={!!errors.targetMonth}
              aria-describedby={describedBy('targetMonth')}
            />
            {fieldError('targetMonth')}
          </Field>
        </div>

        <Field data-invalid={!!errors.initial}>
          <span className="text-sm font-medium" aria-hidden="true">
            Você já tem algum valor guardado para esta meta?
          </span>
          <SegmentedControl<StartMode>
            label="Você já tem algum valor guardado para esta meta?"
            options={START_OPTIONS}
            value={values.startMode}
            onChange={(v) => update('startMode', v)}
            className="w-full [&>*]:flex-1"
          />
          {values.startMode === 'initial' && (
            <>
              <FieldLabel htmlFor="goal-initial" className="mt-2">
                Quanto você já tem
              </FieldLabel>
              {moneyInput('goal-initial', 'initial', 'goal-initial-hint')}
              <FieldDescription id="goal-initial-hint">
                Entra como ponto de partida. Não muda o saldo de nenhuma conta.
              </FieldDescription>
            </>
          )}
          {fieldError('initial')}
        </Field>

        {plan && month && (
          <p aria-live="polite" className="bg-muted flex items-start gap-2 rounded-lg p-3 text-sm">
            <CalendarRange
              className="text-muted-foreground mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>
              Plano de {plan.count} {plan.count === 1 ? 'mês' : 'meses'}, de{' '}
              {formatYearMonthBR(currentMonth)} a {formatYearMonthBR(month)}:{' '}
              {plan.count === 1 ? (
                <MoneyValue cents={plan.last} className="font-semibold" />
              ) : plan.regular === plan.last ? (
                <>
                  <MoneyValue cents={plan.regular} className="font-semibold" /> por mês.
                </>
              ) : (
                <>
                  {plan.count - 1} × <MoneyValue cents={plan.regular} className="font-semibold" /> e
                  o último de <MoneyValue cents={plan.last} className="font-semibold" />.
                </>
              )}
            </span>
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
