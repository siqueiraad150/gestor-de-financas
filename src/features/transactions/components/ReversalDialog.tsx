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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import {
  formatBRL,
  formatCentsForInput,
  parseBRL,
  parseBRLErrorMessages,
} from '@/lib/finance/money'
import { isIsoDate, type IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { createReversal } from '@/features/transactions/api'
import type { Transaction } from '@/features/transactions/types'

/**
 * Estorno (CLAUDE.md §5.4): cria uma movimentação ligada à original, com sinal contrário nos
 * totais. A original continua igual no histórico.
 */
export function ReversalDialog({
  transaction,
  today,
  onOpenChange,
  onSaved,
}: {
  transaction: Transaction | null
  today: IsoDate
  onOpenChange: (open: boolean) => void
  onSaved: () => void | Promise<void>
}) {
  return (
    <Dialog open={!!transaction} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {transaction && (
          <ReversalForm
            transaction={transaction}
            today={today}
            onSaved={onSaved}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ReversalForm({
  transaction: t,
  today,
  onSaved,
  onDone,
}: {
  transaction: Transaction
  today: IsoDate
  onSaved: () => void | Promise<void>
  onDone: () => void
}) {
  const [amount, setAmount] = useState(formatCentsForInput(t.amount))
  const [on, setOn] = useState<string>(today)
  const [errors, setErrors] = useState<{ amount?: string; on?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const income = t.type === 'income'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next: typeof errors = {}
    const parsed = parseBRL(amount)
    if (!parsed.ok) next.amount = parseBRLErrorMessages[parsed.error]
    else if (parsed.value === 0) next.amount = 'O valor precisa ser maior que zero.'
    else if (parsed.value > t.amount) next.amount = `O estorno vai até ${formatBRL(t.amount)}.`
    if (!isIsoDate(on)) next.on = 'Informe a data do estorno.'
    else if (on < (t.paidOn ?? t.occurredOn)) next.on = 'O estorno não pode ser antes da original.'
    setErrors(next)
    if (Object.keys(next).length > 0 || !parsed.ok) return
    setSubmitting(true)
    const result = await createReversal(t.id, {
      amount: parsed.value,
      on: on as IsoDate,
      description: null,
    })
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success('Estorno registrado')
    onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Estornar “{t.description}”</DialogTitle>
        <DialogDescription>
          {income
            ? 'Devolução de um valor recebido: o estorno sai da conta e reduz as receitas do mês em que acontece.'
            : 'Dinheiro que voltou de uma despesa: o estorno entra na conta (ou na fatura do cartão) e reduz as despesas do mês em que acontece.'}{' '}
          A movimentação original continua no histórico.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <FormAlert message={formError} />
        <Field data-invalid={!!errors.amount}>
          <FieldLabel htmlFor="rev-amount">Valor do estorno</FieldLabel>
          <Input
            id="rev-amount"
            inputMode="decimal"
            className="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-invalid={!!errors.amount}
            aria-describedby="rev-amount-hint"
          />
          <FieldDescription id="rev-amount-hint">
            Até {formatBRL(t.amount)}. Estorno parcial também vale; a soma dos estornos não passa da
            original.
          </FieldDescription>
          {errors.amount && <FieldError>{errors.amount}</FieldError>}
        </Field>
        <Field data-invalid={!!errors.on}>
          <FieldLabel htmlFor="rev-on">Data do estorno</FieldLabel>
          <Input
            id="rev-on"
            type="date"
            className="numeric"
            value={on}
            onChange={(e) => setOn(e.target.value)}
            aria-invalid={!!errors.on}
          />
          {errors.on && <FieldError>{errors.on}</FieldError>}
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
          {submitting ? 'Salvando…' : 'Registrar estorno'}
        </Button>
      </DialogFooter>
    </form>
  )
}
