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
import { deleteDocument } from '@/features/documents/api'
import type { FinanceDocument } from '@/features/documents/types'

/** Exclusão definitiva (regra aprovada): o arquivo some; o histórico guarda só os dados básicos. */
export function DeleteDocumentDialog({
  document: doc,
  onOpenChange,
  onDeleted,
}: {
  document: FinanceDocument | null
  onOpenChange: (open: boolean) => void
  onDeleted: () => void | Promise<void>
}) {
  const [submitting, setSubmitting] = useState(false)
  async function confirm(event: React.MouseEvent) {
    event.preventDefault()
    if (!doc) return
    setSubmitting(true)
    const result = await deleteDocument(doc)
    setSubmitting(false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await onDeleted()
    toast.success('Documento excluído')
    onOpenChange(false)
  }
  return (
    <AlertDialog open={!!doc} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir “{doc?.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            O arquivo é apagado de vez e não pode ser recuperado. A movimentação ligada a ele, se
            houver, continua igual. O histórico guarda apenas nome, tipo, tamanho, quem excluiu e
            quando.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Manter</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={submitting}
            aria-busy={submitting}
            onClick={confirm}
          >
            {submitting ? 'Excluindo…' : 'Excluir de vez'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
