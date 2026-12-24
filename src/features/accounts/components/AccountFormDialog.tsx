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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { formatCentsForInput } from '@/lib/finance/money'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { ACCOUNT_KINDS, accountKindInfo } from '@/features/accounts/accountKinds'
import { createAccount, updateAccount } from '@/features/accounts/api'
import type { Account, AccountKind } from '@/features/accounts/types'
import {
  ACCOUNT_NAME_MAX,
  validateAccountForm,
  type AccountFormErrors,
  type AccountFormValues,
} from '@/features/accounts/validation'

interface AccountFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  /** Conta a editar; ausente = nova conta. */
  account?: Account
  onSaved: () => void | Promise<void>
}

/** Criação e edição de conta. O conteúdo é remontado a cada abertura (estado limpo). */
export function AccountFormDialog({ open, onOpenChange, ...props }: AccountFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && <AccountForm {...props} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function AccountForm({
  workspaceId,
  account,
  onSaved,
  onDone,
}: Omit<AccountFormDialogProps, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const isEdit = !!account
  const [values, setValues] = useState<AccountFormValues>(() => ({
    name: account?.name ?? '',
    kind: account?.kind ?? 'checking',
    initialBalance: account ? formatCentsForInput(account.initialBalance) : '',
  }))
  const [errors, setErrors] = useState<AccountFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function update<K extends keyof AccountFormValues>(field: K, value: AccountFormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateAccountForm(values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }

    setSubmitting(true)
    const result = account
      ? await updateAccount(account.id, validation.data)
      : await createAccount(workspaceId, validation.data)
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success(isEdit ? 'Conta atualizada' : 'Conta criada')
    onDone()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{isEdit ? 'Editar conta' : 'Nova conta'}</DialogTitle>
        <DialogDescription>
          {isEdit
            ? 'As alterações ficam registradas no histórico da conta.'
            : 'Cadastre uma conta bancária, carteira ou o dinheiro em espécie que você controla.'}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup>
        <FormAlert message={formError} />

        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="account-name">Nome</FieldLabel>
          <Input
            id="account-name"
            value={values.name}
            maxLength={ACCOUNT_NAME_MAX}
            autoComplete="off"
            placeholder="Ex.: Nubank, Itaú, Carteira"
            onChange={(e) => update('name', e.target.value)}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'account-name-error' : undefined}
          />
          {errors.name && <FieldError id="account-name-error">{errors.name}</FieldError>}
        </Field>

        <Field data-invalid={!!errors.kind}>
          <FieldLabel htmlFor="account-kind">Tipo</FieldLabel>
          <Select value={values.kind} onValueChange={(v) => update('kind', v as AccountKind)}>
            <SelectTrigger
              id="account-kind"
              className="w-full"
              aria-invalid={!!errors.kind}
              aria-describedby={errors.kind ? 'account-kind-error' : undefined}
            >
              <SelectValue placeholder="Escolha o tipo" />
            </SelectTrigger>
            <SelectContent>
              {ACCOUNT_KINDS.map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {accountKindInfo[kind].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.kind && <FieldError id="account-kind-error">{errors.kind}</FieldError>}
        </Field>

        <Field data-invalid={!!errors.initialBalance}>
          <FieldLabel htmlFor="account-initial-balance">Saldo inicial</FieldLabel>
          <div className="relative">
            <span
              className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm"
              aria-hidden="true"
            >
              R$
            </span>
            <Input
              id="account-initial-balance"
              className="numeric pl-9"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              value={values.initialBalance}
              onChange={(e) => update('initialBalance', e.target.value)}
              aria-invalid={!!errors.initialBalance}
              aria-describedby={
                errors.initialBalance
                  ? 'account-initial-balance-error account-initial-balance-hint'
                  : 'account-initial-balance-hint'
              }
            />
          </div>
          <FieldDescription id="account-initial-balance-hint">
            {isEdit
              ? 'Alterar o saldo inicial muda o saldo atual da conta.'
              : 'Quanto a conta tem hoje, antes de lançar movimentações. Para saldo negativo, use o sinal de menos.'}
          </FieldDescription>
          {errors.initialBalance && (
            <FieldError id="account-initial-balance-error">{errors.initialBalance}</FieldError>
          )}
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
          {submitting ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Criar conta'}
        </Button>
      </DialogFooter>
    </form>
  )
}
