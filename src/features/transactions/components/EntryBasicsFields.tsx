import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { Account } from '@/features/accounts/types'
import type { Category } from '@/features/transactions/types'
import { DESCRIPTION_MAX, type EntryBasicsValues } from '@/features/transactions/validation'

type BasicsField = Exclude<keyof EntryBasicsValues, 'type'>

/**
 * Valor, descrição, conta(s) e categoria: os mesmos campos em movimentações e recorrências.
 * Quem usa decide as opções (ex.: contas arquivadas só quando já estão no registro editado).
 */
export function EntryBasicsFields({
  idPrefix,
  values,
  errors,
  onChange,
  accountOptions,
  destinationOptions = accountOptions,
  categoryOptions,
}: {
  idPrefix: string
  values: EntryBasicsValues
  errors: Partial<Record<BasicsField, string>>
  onChange: (field: BasicsField, value: string) => void
  accountOptions: Account[]
  /** Destino da transferência (padrão: as mesmas de origem). */
  destinationOptions?: Account[]
  categoryOptions: Category[]
}) {
  const isTransfer = values.type === 'transfer'
  const id = (field: BasicsField) => `${idPrefix}-${field}`
  const errorId = (field: BasicsField) => `${idPrefix}-${field}-error`
  const fieldError = (field: BasicsField) =>
    errors[field] ? <FieldError id={errorId(field)}>{errors[field]}</FieldError> : null
  const describedBy = (field: BasicsField) => (errors[field] ? errorId(field) : undefined)

  return (
    <>
      <Field data-invalid={!!errors.amount}>
        <FieldLabel htmlFor={id('amount')}>Valor</FieldLabel>
        <div className="relative">
          <span
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center"
          >
            R$
          </span>
          <Input
            id={id('amount')}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            className="numeric h-11 pl-10 text-lg font-semibold"
            value={values.amount}
            onChange={(e) => onChange('amount', e.target.value)}
            aria-invalid={!!errors.amount}
            aria-describedby={describedBy('amount')}
          />
        </div>
        {fieldError('amount')}
      </Field>

      <Field data-invalid={!!errors.description}>
        <FieldLabel htmlFor={id('description')}>Descrição</FieldLabel>
        <Input
          id={id('description')}
          autoComplete="off"
          maxLength={DESCRIPTION_MAX}
          placeholder={
            isTransfer
              ? 'Ex.: Reserva de emergência'
              : values.type === 'income'
                ? 'Ex.: Salário'
                : 'Ex.: Mercado'
          }
          value={values.description}
          onChange={(e) => onChange('description', e.target.value)}
          aria-invalid={!!errors.description}
          aria-describedby={describedBy('description')}
        />
        {fieldError('description')}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field data-invalid={!!errors.accountId}>
          <FieldLabel htmlFor={id('accountId')}>
            {values.type === 'income' ? 'Entra em' : 'Sai de'}
          </FieldLabel>
          <Select
            value={values.accountId || undefined}
            onValueChange={(v) => onChange('accountId', v)}
          >
            <SelectTrigger
              id={id('accountId')}
              className="w-full"
              aria-invalid={!!errors.accountId}
              aria-describedby={describedBy('accountId')}
            >
              <SelectValue placeholder="Escolha a conta" />
            </SelectTrigger>
            <SelectContent>
              {accountOptions.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                  {a.archivedAt && ' (arquivada)'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fieldError('accountId')}
        </Field>

        {isTransfer ? (
          <Field data-invalid={!!errors.destinationAccountId}>
            <FieldLabel htmlFor={id('destinationAccountId')}>Entra em</FieldLabel>
            <Select
              value={values.destinationAccountId || undefined}
              onValueChange={(v) => onChange('destinationAccountId', v)}
            >
              <SelectTrigger
                id={id('destinationAccountId')}
                className="w-full"
                aria-invalid={!!errors.destinationAccountId}
                aria-describedby={describedBy('destinationAccountId')}
              >
                <SelectValue placeholder="Escolha a conta" />
              </SelectTrigger>
              <SelectContent>
                {destinationOptions.map((a) => (
                  <SelectItem key={a.id} value={a.id} disabled={a.id === values.accountId}>
                    {a.name}
                    {a.archivedAt && ' (arquivada)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldError('destinationAccountId')}
          </Field>
        ) : (
          <Field data-invalid={!!errors.categoryId}>
            <FieldLabel htmlFor={id('categoryId')}>Categoria</FieldLabel>
            <Select
              value={values.categoryId || undefined}
              onValueChange={(v) => onChange('categoryId', v)}
            >
              <SelectTrigger
                id={id('categoryId')}
                className="w-full"
                aria-invalid={!!errors.categoryId}
                aria-describedby={describedBy('categoryId')}
              >
                <SelectValue placeholder="Escolha a categoria" />
              </SelectTrigger>
              <SelectContent>
                {categoryOptions.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                    {c.archived && ' (arquivada)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldError('categoryId')}
          </Field>
        )}
      </div>
    </>
  )
}
