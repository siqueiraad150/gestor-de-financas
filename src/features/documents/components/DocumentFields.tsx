import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DOCUMENT_KINDS, documentKindLabels } from '@/features/documents/documentKinds'
import type { DocumentKind } from '@/features/documents/types'
import {
  DOCUMENT_NAME_MAX,
  type DocumentFormErrors,
  type DocumentFormValues,
} from '@/features/documents/validation'

/** Nome, tipo e data — iguais no envio e na edição. */
export function DocumentFields({
  idPrefix,
  values,
  errors,
  onChange,
}: {
  idPrefix: string
  values: DocumentFormValues
  errors: DocumentFormErrors
  onChange: <K extends keyof DocumentFormValues>(field: K, value: DocumentFormValues[K]) => void
}) {
  const describedBy = (field: keyof DocumentFormValues) =>
    errors[field] ? `${idPrefix}-${field}-error` : undefined
  return (
    <>
      <Field data-invalid={!!errors.name}>
        <FieldLabel htmlFor={`${idPrefix}-name`}>Nome</FieldLabel>
        <Input
          id={`${idPrefix}-name`}
          autoComplete="off"
          maxLength={DOCUMENT_NAME_MAX}
          value={values.name}
          onChange={(e) => onChange('name', e.target.value)}
          aria-invalid={!!errors.name}
          aria-describedby={describedBy('name')}
        />
        {errors.name && <FieldError id={`${idPrefix}-name-error`}>{errors.name}</FieldError>}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-kind`}>Tipo</FieldLabel>
          <Select value={values.kind} onValueChange={(v) => onChange('kind', v as DocumentKind)}>
            <SelectTrigger id={`${idPrefix}-kind`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DOCUMENT_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {documentKindLabels[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field data-invalid={!!errors.documentOn}>
          <FieldLabel htmlFor={`${idPrefix}-date`}>Data do documento</FieldLabel>
          <Input
            id={`${idPrefix}-date`}
            type="date"
            value={values.documentOn}
            onChange={(e) => onChange('documentOn', e.target.value)}
            aria-invalid={!!errors.documentOn}
            aria-describedby={describedBy('documentOn')}
          />
          {errors.documentOn && (
            <FieldError id={`${idPrefix}-documentOn-error`}>{errors.documentOn}</FieldError>
          )}
        </Field>
      </div>
    </>
  )
}
