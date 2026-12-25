import { useState, type FormEvent } from 'react'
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
import { formatCentsForInput } from '@/lib/finance/money'
import { formatDateBR, type IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { isCreditCard, type Account } from '@/features/accounts/types'
import { payInvoice } from '@/features/cards/api'
import type { Invoice } from '@/features/cards/invoice'
import {
  validatePaymentForm,
  type PaymentFormErrors,
  type PaymentFormValues,
} from '@/features/cards/validation'

interface PayInvoiceDialogProps {
  invoice: Invoice | null
  onOpenChange: (open: boolean) => void
  workspaceId: string
  today: IsoDate
  card: Account
  accounts: Account[]
  onPaid: () => void | Promise<void>
}

/** Pagamento da fatura: transferência da conta para o cartão (não é uma nova despesa). */
export function PayInvoiceDialog({ invoice, onOpenChange, ...props }: PayInvoiceDialogProps) {
  return (
    <Dialog open={invoice !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {invoice && <PayForm {...props} invoice={invoice} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function PayForm({
  invoice,
  workspaceId,
  today,
  card,
  accounts,
  onPaid,
  onDone,
}: Omit<PayInvoiceDialogProps, 'invoice' | 'onOpenChange'> & {
  invoice: Invoice
  onDone: () => void
}) {
  const sources = accounts.filter((a) => a.archivedAt === null && !isCreditCard(a))
  const [values, setValues] = useState<PaymentFormValues>({
    amount: formatCentsForInput(invoice.remaining),
    fromAccountId: sources.length === 1 ? sources[0].id : '',
    paidOn: today,
  })
  const [errors, setErrors] = useState<PaymentFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function update(field: keyof PaymentFormValues, value: string) {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validatePaymentForm(values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setSubmitting(true)
    const result = await payInvoice(workspaceId, {
      cardId: card.id,
      cardName: card.name,
      invoiceOn: invoice.dueOn,
      ...validation.data,
    })
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onPaid()
    toast.success(
      validation.data.amount >= invoice.remaining ? 'Fatura paga' : 'Pagamento parcial registrado',
    )
    onDone()
  }

  const fieldError = (field: keyof PaymentFormValues) =>
    errors[field] ? <FieldError id={`pay-${field}-error`}>{errors[field]}</FieldError> : null
  const describedBy = (field: keyof PaymentFormValues, hint?: string) =>
    [errors[field] ? `pay-${field}-error` : null, hint].filter(Boolean).join(' ') || undefined

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Pagar fatura de {card.name}</DialogTitle>
        <DialogDescription>
          Fatura que vence em {formatDateBR(invoice.dueOn)}. Faltam{' '}
          <MoneyValue cents={invoice.remaining} className="text-foreground font-medium" />. O
          pagamento é uma transferência da conta para o cartão: não conta como despesa, porque as
          compras já contaram.
        </DialogDescription>
      </DialogHeader>

      <FieldGroup>
        <FormAlert message={formError} />
        <Field data-invalid={!!errors.amount}>
          <FieldLabel htmlFor="pay-amount">Valor pago</FieldLabel>
          <div className="relative">
            <span
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center"
            >
              R$
            </span>
            <Input
              id="pay-amount"
              inputMode="decimal"
              autoComplete="off"
              className="numeric h-11 pl-10 text-lg font-semibold"
              value={values.amount}
              onChange={(e) => update('amount', e.target.value)}
              aria-invalid={!!errors.amount}
              aria-describedby={describedBy('amount', 'pay-amount-hint')}
            />
          </div>
          <FieldDescription id="pay-amount-hint">
            Pagou menos? A diferença continua em aberto nesta fatura. Juros você lança como despesa
            no cartão.
          </FieldDescription>
          {fieldError('amount')}
        </Field>

        <Field data-invalid={!!errors.fromAccountId}>
          <FieldLabel htmlFor="pay-from">Sai de</FieldLabel>
          <Select
            value={values.fromAccountId || undefined}
            onValueChange={(v) => update('fromAccountId', v)}
          >
            <SelectTrigger
              id="pay-from"
              className="w-full"
              aria-invalid={!!errors.fromAccountId}
              aria-describedby={describedBy('fromAccountId')}
            >
              <SelectValue placeholder="Escolha a conta" />
            </SelectTrigger>
            <SelectContent>
              {sources.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fieldError('fromAccountId')}
        </Field>

        <Field data-invalid={!!errors.paidOn}>
          <FieldLabel htmlFor="pay-date">Data do pagamento</FieldLabel>
          <Input
            id="pay-date"
            type="date"
            className="numeric"
            value={values.paidOn}
            onChange={(e) => update('paidOn', e.target.value)}
            aria-invalid={!!errors.paidOn}
            aria-describedby={describedBy('paidOn')}
          />
          {fieldError('paidOn')}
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
          {submitting ? 'Registrando…' : 'Registrar pagamento'}
        </Button>
      </DialogFooter>
    </form>
  )
}
