import { useState, type FormEvent } from 'react'
import { CalendarRange } from 'lucide-react'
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
import { formatCentsForInput, type Cents } from '@/lib/finance/money'
import { formatYearMonthBR, type YearMonth } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import type { Category } from '@/features/transactions/types'
import { setCategoryBudget } from '@/features/planning/api'
import {
  validateBudgetForm,
  type BudgetFormErrors,
  type BudgetFormValues,
} from '@/features/planning/validation'

interface BudgetFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  month: YearMonth
  /** Categorias de despesa que podem receber limite (no modo novo). */
  categories: Category[]
  /** Linha a alterar; ausente = novo limite. */
  editing?: { categoryId: string; name: string; limit: Cents }
  onSaved: () => void | Promise<void>
}

export function BudgetFormDialog({ open, onOpenChange, ...props }: BudgetFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        {open && <BudgetForm {...props} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function BudgetForm({
  workspaceId,
  month,
  categories,
  editing,
  onSaved,
  onDone,
}: Omit<BudgetFormDialogProps, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const [values, setValues] = useState<BudgetFormValues>(() => ({
    categoryId: editing?.categoryId ?? '',
    limit: editing ? formatCentsForInput(editing.limit) : '',
  }))
  const [errors, setErrors] = useState<BudgetFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const monthLabel = formatYearMonthBR(month)

  function update(field: keyof BudgetFormValues, value: string) {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateBudgetForm(values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setSubmitting(true)
    const result = await setCategoryBudget(workspaceId, { ...validation.data, from: month })
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success(editing ? 'Limite alterado' : 'Limite definido')
    onDone()
  }

  const describedBy = (field: keyof BudgetFormValues) =>
    errors[field] ? `budget-${field}-error` : undefined

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>
          {editing ? `Alterar limite de “${editing.name}”` : 'Definir limite mensal'}
        </DialogTitle>
        <DialogDescription>
          Quanto você quer gastar no máximo por mês nesta categoria. Conta o que já foi pago; o que
          está pendente aparece à parte.
        </DialogDescription>
      </DialogHeader>

      <FieldGroup>
        <FormAlert message={formError} />
        {!editing && (
          <Field data-invalid={!!errors.categoryId}>
            <FieldLabel htmlFor="budget-category">Categoria</FieldLabel>
            <Select
              value={values.categoryId || undefined}
              onValueChange={(v) => update('categoryId', v)}
            >
              <SelectTrigger
                id="budget-category"
                className="w-full"
                aria-invalid={!!errors.categoryId}
                aria-describedby={describedBy('categoryId')}
              >
                <SelectValue placeholder="Escolha a categoria" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.categoryId && (
              <FieldError id="budget-categoryId-error">{errors.categoryId}</FieldError>
            )}
          </Field>
        )}

        <Field data-invalid={!!errors.limit}>
          <FieldLabel htmlFor="budget-limit">Limite por mês</FieldLabel>
          <div className="relative">
            <span
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center"
            >
              R$
            </span>
            <Input
              id="budget-limit"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              className="numeric pl-10"
              value={values.limit}
              onChange={(e) => update('limit', e.target.value)}
              aria-invalid={!!errors.limit}
              aria-describedby={describedBy('limit')}
            />
          </div>
          {errors.limit && <FieldError id="budget-limit-error">{errors.limit}</FieldError>}
        </Field>

        <p className="text-muted-foreground flex items-start gap-2 text-sm">
          <CalendarRange className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Vale a partir de <strong className="text-foreground">{monthLabel}</strong> e nos meses
            seguintes. Os meses anteriores mantêm o limite que tinham.
          </span>
        </p>
      </FieldGroup>

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={submitting}>
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={submitting} aria-busy={submitting}>
          {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {submitting ? 'Salvando…' : 'Salvar limite'}
        </Button>
      </DialogFooter>
    </form>
  )
}
