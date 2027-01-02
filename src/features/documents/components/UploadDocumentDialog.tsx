import { useId, useState, type FormEvent } from 'react'
import { Link2, Upload } from 'lucide-react'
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
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import type { IsoDate } from '@/lib/finance/dates'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { uploadDocument } from '@/features/documents/api'
import { ACCEPT_ATTRIBUTE, formatBytes } from '@/features/documents/documentKinds'
import { FileTypeIcon } from '@/features/documents/components/FileTypeIcon'
import { DocumentFields } from '@/features/documents/components/DocumentFields'
import type { DocumentKind } from '@/features/documents/types'
import {
  fileError,
  nameFromFile,
  validateDocumentForm,
  type DocumentFormErrors,
  type DocumentFormValues,
} from '@/features/documents/validation'

/** Movimentação à qual o comprovante fica ligado (aberto pelo menu da movimentação). */
export interface AttachTarget {
  id: string
  description: string
  date: IsoDate
}

interface UploadDocumentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  today: IsoDate
  attachTo?: AttachTarget
  /** Título e tipo padrão diferentes (ex.: arquivo de uma nota fiscal). */
  title?: string
  defaultKind?: DocumentKind
  /** Recebe o id do documento criado (antes de onSaved). */
  onUploaded?: (documentId: string) => void | Promise<void>
  onSaved: () => void | Promise<void>
}

export function UploadDocumentDialog({ open, onOpenChange, ...props }: UploadDocumentDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        {open && <UploadForm {...props} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function UploadForm({
  workspaceId,
  today,
  attachTo,
  title,
  defaultKind,
  onUploaded,
  onSaved,
  onDone,
}: Omit<UploadDocumentDialogProps, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const inputId = useId()
  const [file, setFile] = useState<File | null>(null)
  const [values, setValues] = useState<DocumentFormValues>(() => ({
    name: '',
    kind: defaultKind ?? ((attachTo ? 'receipt' : 'other') satisfies DocumentKind),
    documentOn: attachTo?.date ?? today,
  }))
  const [errors, setErrors] = useState<DocumentFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function change<K extends keyof DocumentFormValues>(field: K, value: DocumentFormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  function pick(next: File | null) {
    setFormError(null)
    if (!next) return
    const problem = fileError(next)
    if (problem) {
      setFile(null)
      setErrors((e) => ({ ...e, file: problem }))
      return
    }
    setFile(next)
    setErrors((e) => ({ ...e, file: undefined, name: undefined }))
    // Sugere o nome do arquivo, sem apagar um nome que a pessoa já digitou.
    setValues((v) => (v.name.trim() ? v : { ...v, name: nameFromFile(next.name) }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateDocumentForm(values)
    const fileProblem = file ? null : (errors.file ?? 'Escolha o arquivo.')
    if (!validation.ok || fileProblem || !file) {
      setErrors({ ...(validation.ok ? {} : validation.errors), file: fileProblem ?? undefined })
      return
    }
    setSubmitting(true)
    const result = await uploadDocument(workspaceId, file, {
      ...validation.data,
      transactionId: attachTo?.id ?? null,
    })
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onUploaded?.(result.data)
    await onSaved()
    toast.success(attachTo ? 'Comprovante anexado' : 'Documento enviado')
    onDone()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{title ?? (attachTo ? 'Anexar comprovante' : 'Enviar documento')}</DialogTitle>
        <DialogDescription>
          PDF ou imagem (JPG, PNG, WEBP) de até 10 MB. O arquivo fica guardado de forma privada: só
          quem participa deste ambiente consegue abrir.
        </DialogDescription>
      </DialogHeader>

      <FieldGroup>
        <FormAlert message={formError} />
        {attachTo && (
          <p className="bg-muted/60 text-foreground flex items-start gap-2 rounded-lg px-3 py-2 text-sm">
            <Link2 className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Ligado à movimentação <strong className="font-medium">{attachTo.description}</strong>
            </span>
          </p>
        )}

        <Field data-invalid={!!errors.file}>
          <FieldLabel htmlFor={inputId}>Arquivo</FieldLabel>
          <label
            htmlFor={inputId}
            className={cn(
              'border-border hover:bg-muted/40 focus-within:ring-ring/50 flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-4 py-4 transition-colors duration-(--duration-fast) focus-within:ring-[3px]',
              errors.file && 'border-expense/60',
            )}
          >
            <span className="bg-muted text-muted-foreground grid size-10 shrink-0 place-items-center rounded-lg">
              {file ? (
                <FileTypeIcon mimeType={file.type} className="size-5" />
              ) : (
                <Upload className="size-5" aria-hidden="true" />
              )}
            </span>
            <span className="min-w-0 text-sm">
              {file ? (
                <>
                  <span className="text-foreground block font-medium break-all">{file.name}</span>
                  <span className="text-muted-foreground numeric">
                    {formatBytes(file.size)} · clique para trocar
                  </span>
                </>
              ) : (
                <>
                  <span className="text-foreground block font-medium">Escolher arquivo</span>
                  <span className="text-muted-foreground">PDF, JPG, PNG ou WEBP · até 10 MB</span>
                </>
              )}
            </span>
            <input
              id={inputId}
              type="file"
              accept={ACCEPT_ATTRIBUTE}
              className="sr-only"
              aria-invalid={!!errors.file}
              aria-describedby={errors.file ? `${inputId}-error` : undefined}
              onChange={(e) => pick(e.target.files?.[0] ?? null)}
            />
          </label>
          {errors.file && <FieldError id={`${inputId}-error`}>{errors.file}</FieldError>}
        </Field>

        <DocumentFields idPrefix="doc" values={values} errors={errors} onChange={change} />
      </FieldGroup>

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={submitting}>
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={submitting} aria-busy={submitting}>
          {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {submitting ? 'Enviando…' : attachTo ? 'Anexar' : 'Enviar'}
        </Button>
      </DialogFooter>
    </form>
  )
}
