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
import { FieldGroup } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { updateDocument } from '@/features/documents/api'
import { DocumentFields } from '@/features/documents/components/DocumentFields'
import type { FinanceDocument } from '@/features/documents/types'
import {
  validateDocumentForm,
  type DocumentFormErrors,
  type DocumentFormValues,
} from '@/features/documents/validation'

export function EditDocumentDialog({
  document: doc,
  onOpenChange,
  onSaved,
}: {
  document: FinanceDocument | null
  onOpenChange: (open: boolean) => void
  onSaved: () => void | Promise<void>
}) {
  return (
    <Dialog open={doc !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        {doc && <EditForm doc={doc} onSaved={onSaved} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function EditForm({
  doc,
  onSaved,
  onDone,
}: {
  doc: FinanceDocument
  onSaved: () => void | Promise<void>
  onDone: () => void
}) {
  const [values, setValues] = useState<DocumentFormValues>({
    name: doc.name,
    kind: doc.kind,
    documentOn: doc.documentOn,
  })
  const [errors, setErrors] = useState<DocumentFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function change<K extends keyof DocumentFormValues>(field: K, value: DocumentFormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateDocumentForm(values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setSubmitting(true)
    const result = await updateDocument(doc.id, validation.data)
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success('Documento alterado')
    onDone()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Alterar documento</DialogTitle>
        <DialogDescription>
          Muda nome, tipo e data. Para trocar o arquivo, exclua e envie de novo.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <FormAlert message={formError} />
        <DocumentFields idPrefix="doc-edit" values={values} errors={errors} onChange={change} />
      </FieldGroup>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={submitting}>
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={submitting} aria-busy={submitting}>
          {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {submitting ? 'Salvando…' : 'Salvar'}
        </Button>
      </DialogFooter>
    </form>
  )
}
