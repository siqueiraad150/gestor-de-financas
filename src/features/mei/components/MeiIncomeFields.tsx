import { Info } from 'lucide-react'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { PaymentMethod } from '@/features/transactions/types'
import {
  NON_REVENUE_KINDS,
  PAYMENT_METHODS,
  paymentMethodLabels,
  REVENUE_KINDS,
  revenueKindLabels,
} from '@/features/mei/labels'
import type { Client } from '@/features/mei/types'
import type { MeiIncomeValues } from '@/features/mei/meiIncome'

const NONE = 'none'

/**
 * Campos do recebimento no MEI. O meio (PIX etc.) não define a natureza (CLAUDE.md §5.7):
 * a pessoa diz se é venda/serviço (faturamento) ou outra origem.
 */
export function MeiIncomeFields({
  idPrefix,
  values,
  onChange,
  clients,
  error,
}: {
  idPrefix: string
  values: MeiIncomeValues
  onChange: (values: MeiIncomeValues) => void
  clients: Client[]
  error?: string
}) {
  const active = clients.filter((c) => !c.archived || c.id === values.clientId)
  const set = <K extends keyof MeiIncomeValues>(k: K, v: MeiIncomeValues[K]) =>
    onChange({ ...values, [k]: v })
  return (
    <div className="border-border grid gap-4 rounded-lg border p-4">
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor={`${idPrefix}-revenue`}>Natureza do recebimento</FieldLabel>
        <Select
          value={values.revenueKind || undefined}
          onValueChange={(v) => set('revenueKind', v as MeiIncomeValues['revenueKind'])}
        >
          <SelectTrigger
            id={`${idPrefix}-revenue`}
            className="w-full"
            aria-invalid={!!error}
            aria-describedby={`${idPrefix}-revenue-hint${error ? ` ${idPrefix}-revenue-error` : ''}`}
          >
            <SelectValue placeholder="O que é este dinheiro?" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>Conta como faturamento</SelectLabel>
              {REVENUE_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {revenueKindLabels[k]}
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectGroup>
              <SelectLabel>Não é faturamento</SelectLabel>
              {NON_REVENUE_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {revenueKindLabels[k]}
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectGroup>
              <SelectItem value="later">Classificar depois</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <FieldDescription id={`${idPrefix}-revenue-hint`}>
          PIX ou transferência não são, por si só, faturamento. Sem classificação, o valor fica fora
          do faturamento até você classificar.
        </FieldDescription>
        {error && <FieldError id={`${idPrefix}-revenue-error`}>{error}</FieldError>}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-client`}>Cliente (opcional)</FieldLabel>
          <Select
            value={values.clientId || NONE}
            onValueChange={(v) => set('clientId', v === NONE ? '' : v)}
          >
            <SelectTrigger id={`${idPrefix}-client`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Sem cliente</SelectItem>
              {active.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-method`}>Meio (opcional)</FieldLabel>
          <Select
            value={values.paymentMethod || NONE}
            onValueChange={(v) => set('paymentMethod', v === NONE ? '' : (v as PaymentMethod))}
          >
            <SelectTrigger id={`${idPrefix}-method`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Não informado</SelectItem>
              {PAYMENT_METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {paymentMethodLabels[m]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <p className="text-muted-foreground flex items-start gap-2 text-xs">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Registro manual não confirma o crédito: confira se o valor entrou na conta.
      </p>
    </div>
  )
}
