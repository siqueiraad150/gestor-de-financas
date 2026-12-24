import { useState } from 'react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { setAccountArchived } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'

interface ArchiveAccountDialogProps {
  account: Account | null
  onOpenChange: (open: boolean) => void
  onArchived: () => void | Promise<void>
}

/** Confirmação de arquivamento. Arquivar é reversível; nada é excluído. */
export function ArchiveAccountDialog({
  account,
  onOpenChange,
  onArchived,
}: ArchiveAccountDialogProps) {
  return (
    <AlertDialog open={account !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        {account && (
          <ArchiveConfirm
            key={account.id}
            account={account}
            onDone={() => onOpenChange(false)}
            onArchived={onArchived}
          />
        )}
      </AlertDialogContent>
    </AlertDialog>
  )
}

function ArchiveConfirm({
  account,
  onDone,
  onArchived,
}: {
  account: Account
  onDone: () => void
  onArchived: () => void | Promise<void>
}) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasBalance = account.currentBalance !== 0 || account.projectedBalance !== 0

  async function confirm() {
    setSubmitting(true)
    setError(null)
    const result = await setAccountArchived(account.id, true)
    if (!result.ok) {
      setError(result.message)
      setSubmitting(false)
      return
    }
    await onArchived()
    toast.success('Conta arquivada')
    onDone()
  }

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Arquivar “{account.name}”?</AlertDialogTitle>
        <AlertDialogDescription>
          A conta sai da lista e dos totais e não recebe novos lançamentos. As movimentações já
          registradas e o histórico continuam guardados, e você pode reativá-la depois.
        </AlertDialogDescription>
      </AlertDialogHeader>
      {hasBalance && (
        <p className="border-pending-strong/40 bg-pending-soft text-pending rounded-lg border px-3 py-2.5 text-sm">
          <span className="font-medium">Atenção:</span> esta conta ainda tem saldo atual de{' '}
          <MoneyValue
            cents={account.currentBalance}
            colorNegative={false}
            className="font-medium"
          />
          {account.projectedBalance !== account.currentBalance && (
            <>
              {' '}
              (previsto{' '}
              <MoneyValue
                cents={account.projectedBalance}
                colorNegative={false}
                className="font-medium"
              />
              )
            </>
          )}
          .
        </p>
      )}
      <FormAlert message={error} />
      <AlertDialogFooter>
        <AlertDialogCancel disabled={submitting}>Cancelar</AlertDialogCancel>
        <Button onClick={confirm} disabled={submitting} aria-busy={submitting}>
          {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {submitting ? 'Arquivando…' : 'Arquivar conta'}
        </Button>
      </AlertDialogFooter>
    </>
  )
}
