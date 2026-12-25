import { useState } from 'react'
import { toast } from 'sonner'
import { MoneyValue } from '@/components/shared/MoneyValue'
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
import { cancelTransaction } from '@/features/transactions/api'
import type { Transaction } from '@/features/transactions/types'
import { cancelInstallmentGroup } from '@/features/cards/api'

/**
 * Cancelamento com confirmação (nunca exclui). Compra parcelada: cancela todas as parcelas
 * (regra aprovada); se a fatura já foi paga, o valor vira crédito que abate a próxima.
 */
export function CancelTransactionDialog({
  transaction,
  onOpenChange,
  onCanceled,
}: {
  transaction: Transaction | null
  onOpenChange: (open: boolean) => void
  onCanceled: () => Promise<void>
}) {
  const [submitting, setSubmitting] = useState(false)
  const installment = transaction?.installment ?? null

  async function confirm(event: React.MouseEvent) {
    event.preventDefault()
    if (!transaction) return
    setSubmitting(true)
    const result = installment
      ? await cancelInstallmentGroup(installment.group)
      : await cancelTransaction(transaction.id)
    setSubmitting(false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await onCanceled()
    toast.success(installment ? 'Compra parcelada cancelada' : 'Lançamento cancelado')
    onOpenChange(false)
  }

  return (
    <AlertDialog open={!!transaction} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {installment
              ? `Cancelar a compra “${transaction?.description}” em ${installment.count}x?`
              : `Cancelar “${transaction?.description}”?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {installment ? (
              <>
                Todas as {installment.count} parcelas saem das faturas e dos totais, e continuam
                visíveis como canceladas, com histórico. Se alguma fatura já foi paga, o valor vira
                crédito no cartão e abate a próxima. Essa ação não pode ser desfeita.
              </>
            ) : (
              <>
                O lançamento de{' '}
                {transaction && (
                  <MoneyValue cents={transaction.amount} className="text-foreground" />
                )}{' '}
                sai dos saldos e dos totais, mas continua visível como cancelado, com histórico.
                Essa ação não pode ser desfeita.
              </>
            )}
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
            {submitting
              ? 'Cancelando…'
              : installment
                ? 'Cancelar todas as parcelas'
                : 'Cancelar lançamento'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
