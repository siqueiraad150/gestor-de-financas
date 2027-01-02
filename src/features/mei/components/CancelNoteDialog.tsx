import { useState } from 'react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { cancelFiscalNote } from '@/features/mei/api'
import type { FiscalNote } from '@/features/mei/types'

/** Cancelar aqui só registra: o cancelamento oficial é feito no emissor. */
export function CancelNoteDialog({
  note,
  onOpenChange,
  onCanceled,
}: {
  note: FiscalNote | null
  onOpenChange: (open: boolean) => void
  onCanceled: () => void | Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  async function confirm(event: React.MouseEvent) {
    event.preventDefault()
    if (!note) return
    setSubmitting(true)
    const result = await cancelFiscalNote(note.id, reason.trim() || null)
    setSubmitting(false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await onCanceled()
    toast.success('Nota marcada como cancelada')
    setReason('')
    onOpenChange(false)
  }
  return (
    <AlertDialog open={!!note} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Marcar a nota nº {note?.number} como cancelada?</AlertDialogTitle>
          <AlertDialogDescription>
            Só registra aqui que a nota foi cancelada no emissor oficial — o cancelamento de verdade
            é feito lá. A nota continua no histórico e o recebimento ligado passa a contar como “sem
            documento fiscal”.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field>
          <FieldLabel htmlFor="cancel-reason">Motivo (opcional)</FieldLabel>
          <Input
            id="cancel-reason"
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Manter</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={submitting}
            aria-busy={submitting}
            onClick={confirm}
          >
            {submitting ? 'Salvando…' : 'Marcar como cancelada'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
