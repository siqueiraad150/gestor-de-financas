import { CircleAlert, CircleCheck, Clock, LockKeyhole } from 'lucide-react'
import { cn } from '@/lib/utils'
import { invoiceStatusLabels, type InvoiceStatus } from '@/features/cards/invoice'

const styles: Record<InvoiceStatus, string> = {
  open: 'bg-transfer-soft text-transfer',
  closed: 'bg-pending-soft text-pending-strong',
  overdue: 'bg-expense-soft text-expense-strong',
  paid: 'bg-income-soft text-income',
}
const icons = { open: Clock, closed: LockKeyhole, overdue: CircleAlert, paid: CircleCheck }

/** Situação da fatura com ícone + texto (não depende só da cor). */
export function InvoiceStatusBadge({
  status,
  partial = false,
  className,
}: {
  status: InvoiceStatus
  /** Já recebeu algum pagamento, mas ainda falta. */
  partial?: boolean
  className?: string
}) {
  const Icon = icons[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium',
        styles[status],
        className,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {invoiceStatusLabels[status]}
      {partial && status !== 'paid' && ' · paga em parte'}
    </span>
  )
}
