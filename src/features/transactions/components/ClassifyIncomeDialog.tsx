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
import { Spinner } from '@/components/ui/spinner'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { classifyIncome } from '@/features/transactions/api'
import type { Transaction } from '@/features/transactions/types'
import { MeiIncomeFields } from '@/features/mei/components/MeiIncomeFields'
import { meiValuesFrom, meiValuesToInput } from '@/features/mei/meiIncome'
import type { Client } from '@/features/mei/types'

export function ClassifyIncomeDialog({
  transaction,
  clients,
  onOpenChange,
  onSaved,
}: {
  transaction: Transaction | null
  clients: Client[]
  onOpenChange: (open: boolean) => void
  onSaved: () => void | Promise<void>
}) {
  return (
    <Dialog open={!!transaction} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        {transaction && (
          <ClassifyForm
            transaction={transaction}
            clients={clients}
            onSaved={onSaved}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ClassifyForm({
  transaction: t,
  clients,
  onSaved,
  onDone,
}: {
  transaction: Transaction
  clients: Client[]
  onSaved: () => void | Promise<void>
  onDone: () => void
}) {
  const [values, setValues] = useState(() => meiValuesFrom(t))
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = meiValuesToInput(values)
    if (!input.ok) {
      setError(input.error)
      return
    }
    setSubmitting(true)
    const result = await classifyIncome(t.id, input.data)
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success('Recebimento classificado')
    onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Classificar recebimento</DialogTitle>
        <DialogDescription>
          “{t.description}” · <MoneyValue cents={t.amount} className="text-foreground" />. Diga o
          que é este dinheiro: só venda e serviço contam como faturamento.
        </DialogDescription>
      </DialogHeader>
      <FormAlert message={formError} />
      <MeiIncomeFields
        idPrefix="classify"
        values={values}
        onChange={(v) => {
          setValues(v)
          setError(undefined)
        }}
        clients={clients}
        error={error}
      />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={submitting}>
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={submitting} aria-busy={submitting}>
          {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {submitting ? 'Salvando…' : 'Salvar classificação'}
        </Button>
      </DialogFooter>
    </form>
  )
}
