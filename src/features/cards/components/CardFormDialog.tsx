import { useState, type FormEvent } from 'react'
import { CalendarClock } from 'lucide-react'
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
import { Spinner } from '@/components/ui/spinner'
import { formatCentsForInput } from '@/lib/finance/money'
import { addDays, formatDateBR, type IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import type { Account } from '@/features/accounts/types'
import { createCard, updateCard } from '@/features/cards/api'
import { closingForDue, invoiceForPurchase } from '@/features/cards/invoice'
import {
  CARD_NAME_MAX,
  validateCardForm,
  type CardFormErrors,
  type CardFormValues,
} from '@/features/cards/validation'

interface CardFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  today: IsoDate
  /** Cartão a editar; ausente = novo. */
  card?: Account
  onSaved: () => void | Promise<void>
}

export function CardFormDialog({ open, onOpenChange, ...props }: CardFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        {open && <CardForm {...props} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

const validDay = (value: string) => /^\d{1,2}$/.test(value) && +value >= 1 && +value <= 31

function CardForm({
  workspaceId,
  today,
  card,
  onSaved,
  onDone,
}: Omit<CardFormDialogProps, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const [values, setValues] = useState<CardFormValues>(() => ({
    name: card?.name ?? '',
    closingDay: card?.card ? String(card.card.closingDay) : '',
    dueDay: card?.card ? String(card.card.dueDay) : '',
    limit: card?.card?.limit != null ? formatCentsForInput(card.card.limit) : '',
  }))
  const [errors, setErrors] = useState<CardFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function update(field: keyof CardFormValues, value: string) {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  // Prévia: até quando comprar para cair na próxima fatura.
  const preview =
    validDay(values.closingDay) && validDay(values.dueDay)
      ? (() => {
          const settings = { closingDay: +values.closingDay, dueDay: +values.dueDay }
          const due = invoiceForPurchase(today, settings)
          return { due, lastDay: addDays(closingForDue(due, settings), -1) }
        })()
      : null

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateCardForm(values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setSubmitting(true)
    const result = card
      ? await updateCard(card.id, validation.data)
      : await createCard(workspaceId, validation.data)
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success(card ? 'Cartão atualizado' : 'Cartão cadastrado')
    onDone()
  }

  const fieldError = (field: keyof CardFormValues) =>
    errors[field] ? <FieldError id={`card-${field}-error`}>{errors[field]}</FieldError> : null
  const describedBy = (field: keyof CardFormValues, hint?: string) =>
    [errors[field] ? `card-${field}-error` : null, hint].filter(Boolean).join(' ') || undefined

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{card ? `Editar “${card.name}”` : 'Novo cartão'}</DialogTitle>
        <DialogDescription>
          {card
            ? 'Novas datas valem para as próximas compras. As já lançadas continuam na fatura em que estão.'
            : 'As compras entram na fatura pelo dia de fechamento. O pagamento da fatura sai de uma conta sua.'}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup>
        <FormAlert message={formError} />
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="card-name">Nome</FieldLabel>
          <Input
            id="card-name"
            autoComplete="off"
            maxLength={CARD_NAME_MAX}
            placeholder="Ex.: Nubank, Inter"
            value={values.name}
            onChange={(e) => update('name', e.target.value)}
            aria-invalid={!!errors.name}
            aria-describedby={describedBy('name')}
          />
          {fieldError('name')}
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field data-invalid={!!errors.closingDay}>
            <FieldLabel htmlFor="card-closing">Dia do fechamento</FieldLabel>
            <Input
              id="card-closing"
              inputMode="numeric"
              maxLength={2}
              className="numeric"
              value={values.closingDay}
              onChange={(e) => update('closingDay', e.target.value.replace(/\D/g, ''))}
              aria-invalid={!!errors.closingDay}
              aria-describedby={describedBy('closingDay')}
            />
            {fieldError('closingDay')}
          </Field>
          <Field data-invalid={!!errors.dueDay}>
            <FieldLabel htmlFor="card-due">Dia do vencimento</FieldLabel>
            <Input
              id="card-due"
              inputMode="numeric"
              maxLength={2}
              className="numeric"
              value={values.dueDay}
              onChange={(e) => update('dueDay', e.target.value.replace(/\D/g, ''))}
              aria-invalid={!!errors.dueDay}
              aria-describedby={describedBy('dueDay')}
            />
            {fieldError('dueDay')}
          </Field>
        </div>

        <p aria-live="polite" className="text-muted-foreground flex items-start gap-2 text-sm">
          <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {preview ? (
            <span>
              Compras feitas até{' '}
              <strong className="text-foreground numeric">{formatDateBR(preview.lastDay)}</strong>{' '}
              entram na fatura que vence em{' '}
              <strong className="text-foreground numeric">{formatDateBR(preview.due)}</strong>.
            </span>
          ) : (
            <span>Os dias estão na fatura ou no aplicativo do banco.</span>
          )}
        </p>

        <Field data-invalid={!!errors.limit}>
          <FieldLabel htmlFor="card-limit">Limite (opcional)</FieldLabel>
          <div className="relative">
            <span
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center"
            >
              R$
            </span>
            <Input
              id="card-limit"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              className="numeric pl-10"
              value={values.limit}
              onChange={(e) => update('limit', e.target.value)}
              aria-invalid={!!errors.limit}
              aria-describedby={describedBy('limit', 'card-limit-hint')}
            />
          </div>
          <FieldDescription id="card-limit-hint">
            Só para mostrar quanto ainda está disponível. Não bloqueia compras.
          </FieldDescription>
          {fieldError('limit')}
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
          {submitting ? 'Salvando…' : card ? 'Salvar alterações' : 'Cadastrar cartão'}
        </Button>
      </DialogFooter>
    </form>
  )
}
