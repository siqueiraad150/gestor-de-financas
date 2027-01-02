import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight } from 'lucide-react'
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
import { parseBRL, parseBRLErrorMessages } from '@/lib/finance/money'
import { isIsoDate, type IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { listAccounts } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'
import { createWorkspaceTransfer } from '@/features/transactions/api'
import type { Workspace } from '@/features/workspaces/types'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'

const usable = (a: Account) => a.archivedAt === null && !a.card

/**
 * Transferência entre ambientes (CLAUDE.md §5.8): um lançamento em cada ambiente, ligados,
 * fora de receitas e despesas. Os ambientes continuam separados.
 */
export function WorkspaceTransferDialog({
  open,
  onOpenChange,
  workspace,
  other,
  accounts,
  today,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspace: Workspace
  other: Workspace
  accounts: Account[]
  today: IsoDate
  onSaved: () => void | Promise<void>
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        {open && (
          <TransferForm
            workspace={workspace}
            other={other}
            accounts={accounts.filter(usable)}
            today={today}
            onSaved={onSaved}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

type Errors = Partial<Record<'from' | 'to' | 'amount' | 'on' | 'description', string>>

function TransferForm({
  workspace,
  other,
  accounts,
  today,
  onSaved,
  onDone,
}: {
  workspace: Workspace
  other: Workspace
  accounts: Account[]
  today: IsoDate
  onSaved: () => void | Promise<void>
  onDone: () => void
}) {
  const [direction, setDirection] = useState<'out' | 'in'>('out')
  const [otherAccounts, setOtherAccounts] = useState<Account[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [here, setHere] = useState('')
  const [there, setThere] = useState('')
  const [amount, setAmount] = useState('')
  const [on, setOn] = useState<string>(today)
  const [description, setDescription] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const hereLabel = workspaceKindInfo[workspace.kind].label
  const thereLabel = workspaceKindInfo[other.kind].label

  useEffect(() => {
    let active = true
    void listAccounts(other.id).then((r) => {
      if (!active) return
      if (r.ok) setOtherAccounts(r.data.filter(usable))
      else setLoadError(r.message)
    })
    return () => {
      active = false
    }
  }, [other.id])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next: Errors = {}
    if (!here) next.from = 'Escolha a conta.'
    if (!there) next.to = 'Escolha a conta.'
    const parsed = parseBRL(amount)
    if (!parsed.ok) next.amount = parseBRLErrorMessages[parsed.error]
    else if (parsed.value === 0) next.amount = 'O valor precisa ser maior que zero.'
    if (!isIsoDate(on)) next.on = 'Informe a data.'
    else if (on > today) next.on = 'A transferência precisa já ter acontecido.'
    if (!description.trim()) next.description = 'Descreva a transferência (ex.: Aporte no MEI).'
    setErrors(next)
    if (Object.keys(next).length > 0 || !parsed.ok) return
    setSubmitting(true)
    const result = await createWorkspaceTransfer({
      fromAccountId: direction === 'out' ? here : there,
      toAccountId: direction === 'out' ? there : here,
      amount: parsed.value,
      on: on as IsoDate,
      description: description.trim(),
    })
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success('Transferência entre ambientes registrada')
    onDone()
  }

  const accountSelect = (
    id: string,
    label: string,
    value: string,
    onChange: (v: string) => void,
    list: Account[] | null,
    error?: string,
  ) => (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value || undefined} onValueChange={onChange} disabled={!list}>
        <SelectTrigger id={id} className="w-full" aria-invalid={!!error}>
          <SelectValue placeholder={list ? 'Escolha a conta' : 'Carregando…'} />
        </SelectTrigger>
        <SelectContent>
          {(list ?? []).map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )

  const hereSelect = accountSelect(
    'wt-here',
    `Conta no ${hereLabel}`,
    here,
    setHere,
    accounts,
    direction === 'out' ? errors.from : errors.to,
  )
  const thereSelect = accountSelect(
    'wt-there',
    `Conta no ${thereLabel}`,
    there,
    setThere,
    otherAccounts,
    direction === 'out' ? errors.to : errors.from,
  )

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Transferir entre ambientes</DialogTitle>
        <DialogDescription>
          Registra a saída num ambiente e a entrada no outro, ligadas. Não conta como receita,
          despesa nem faturamento; os ambientes continuam separados.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <FormAlert message={formError ?? loadError} />
        <Field>
          <FieldLabel htmlFor="wt-direction">Sentido</FieldLabel>
          <Select value={direction} onValueChange={(v) => setDirection(v as 'out' | 'in')}>
            <SelectTrigger id="wt-direction" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="out">
                Do {hereLabel} para o {thereLabel}
              </SelectItem>
              <SelectItem value="in">
                Do {thereLabel} para o {hereLabel}
              </SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto_1fr]">
          {direction === 'out' ? hereSelect : thereSelect}
          <ArrowRight
            className="text-muted-foreground mb-2.5 hidden size-4 sm:block"
            aria-hidden="true"
          />
          {direction === 'out' ? thereSelect : hereSelect}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.amount}>
            <FieldLabel htmlFor="wt-amount">Valor</FieldLabel>
            <Input
              id="wt-amount"
              inputMode="decimal"
              className="numeric"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={!!errors.amount}
            />
            {errors.amount && <FieldError>{errors.amount}</FieldError>}
          </Field>
          <Field data-invalid={!!errors.on}>
            <FieldLabel htmlFor="wt-on">Data</FieldLabel>
            <Input
              id="wt-on"
              type="date"
              className="numeric"
              value={on}
              onChange={(e) => setOn(e.target.value)}
              aria-invalid={!!errors.on}
            />
            {errors.on && <FieldError>{errors.on}</FieldError>}
          </Field>
        </div>
        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="wt-description">Descrição</FieldLabel>
          <Input
            id="wt-description"
            maxLength={140}
            placeholder="Ex.: Aporte no MEI, retirada de lucro"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            aria-invalid={!!errors.description}
          />
          {errors.description && <FieldError>{errors.description}</FieldError>}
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
          {submitting ? 'Salvando…' : 'Transferir'}
        </Button>
      </DialogFooter>
    </form>
  )
}
