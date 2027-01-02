import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { SegmentedControl } from '@/components/shared/SegmentedControl'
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
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { createClient, updateClient } from '@/features/mei/api'
import { clientKindLabels } from '@/features/mei/labels'
import { formatTaxId } from '@/features/mei/taxId'
import type { Client, ClientKind } from '@/features/mei/types'
import {
  validateClientForm,
  type ClientFormErrors,
  type ClientFormValues,
} from '@/features/mei/validation'

export function ClientFormDialog({
  open,
  onOpenChange,
  workspaceId,
  client,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  client?: Client
  onSaved: () => void | Promise<void>
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        {open && (
          <ClientForm
            workspaceId={workspaceId}
            client={client}
            onSaved={onSaved}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ClientForm({
  workspaceId,
  client,
  onSaved,
  onDone,
}: {
  workspaceId: string
  client?: Client
  onSaved: () => void | Promise<void>
  onDone: () => void
}) {
  const [values, setValues] = useState<ClientFormValues>({
    kind: client?.kind ?? 'person',
    name: client?.name ?? '',
    document: formatTaxId(client?.document ?? null),
    email: client?.email ?? '',
    phone: client?.phone ?? '',
    notes: client?.notes ?? '',
  })
  const [errors, setErrors] = useState<ClientFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const set = <K extends keyof ClientFormValues>(k: K, v: ClientFormValues[K]) => {
    setValues((s) => ({ ...s, [k]: v }))
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateClientForm(values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setSubmitting(true)
    const result = client
      ? await updateClient(client.id, validation.data)
      : await createClient(workspaceId, validation.data)
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success(client ? 'Cliente alterado' : 'Cliente cadastrado')
    onDone()
  }

  const err = (k: keyof ClientFormValues) =>
    errors[k] ? <FieldError id={`client-${k}-error`}>{errors[k]}</FieldError> : null
  const aria = (k: keyof ClientFormValues) => ({
    'aria-invalid': !!errors[k],
    'aria-describedby': errors[k] ? `client-${k}-error` : undefined,
  })

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{client ? 'Alterar cliente' : 'Novo cliente'}</DialogTitle>
        <DialogDescription>
          Usado para ligar recebimentos e notas a quem pagou. CPF/CNPJ é opcional.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <FormAlert message={formError} />
        <SegmentedControl<ClientKind>
          label="Tipo de cliente"
          value={values.kind}
          onChange={(k) => set('kind', k)}
          options={(['person', 'company'] as const).map((k) => ({
            value: k,
            label: clientKindLabels[k],
          }))}
          className="w-full"
        />
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="client-name">Nome</FieldLabel>
          <Input
            id="client-name"
            maxLength={150}
            value={values.name}
            onChange={(e) => set('name', e.target.value)}
            {...aria('name')}
          />
          {err('name')}
        </Field>
        <Field data-invalid={!!errors.document}>
          <FieldLabel htmlFor="client-document">
            {values.kind === 'person' ? 'CPF (opcional)' : 'CNPJ (opcional)'}
          </FieldLabel>
          <Input
            id="client-document"
            inputMode="numeric"
            className="numeric"
            value={values.document}
            onChange={(e) => set('document', e.target.value)}
            {...aria('document')}
          />
          {err('document')}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="client-email">E-mail (opcional)</FieldLabel>
            <Input
              id="client-email"
              type="email"
              value={values.email}
              onChange={(e) => set('email', e.target.value)}
              {...aria('email')}
            />
            {err('email')}
          </Field>
          <Field data-invalid={!!errors.phone}>
            <FieldLabel htmlFor="client-phone">Telefone (opcional)</FieldLabel>
            <Input
              id="client-phone"
              type="tel"
              maxLength={30}
              value={values.phone}
              onChange={(e) => set('phone', e.target.value)}
              {...aria('phone')}
            />
            {err('phone')}
          </Field>
        </div>
        <Field data-invalid={!!errors.notes}>
          <FieldLabel htmlFor="client-notes">Observações (opcional)</FieldLabel>
          <Textarea
            id="client-notes"
            rows={2}
            maxLength={1000}
            value={values.notes}
            onChange={(e) => set('notes', e.target.value)}
            {...aria('notes')}
          />
          {err('notes')}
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
          {submitting ? 'Salvando…' : client ? 'Salvar' : 'Cadastrar cliente'}
        </Button>
      </DialogFooter>
    </form>
  )
}
