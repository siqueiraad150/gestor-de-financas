import { cn } from '@/lib/utils'
import { formatBRL, type Cents, type FormatBRLOptions } from '@/lib/finance/money'

/**
 * Valor monetário formatado em pt-BR, com algarismos tabulares (alinhamento em colunas).
 * Negativos usam o sinal "-" E a cor de despesa: o estado não depende só da cor.
 */
export function MoneyValue({
  cents,
  signDisplay,
  colorNegative = true,
  className,
}: {
  cents: Cents
  signDisplay?: FormatBRLOptions['signDisplay']
  /** Pinta valores negativos com a cor de despesa (padrão: sim). */
  colorNegative?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        'numeric whitespace-nowrap',
        colorNegative && cents < 0 && 'text-expense',
        className,
      )}
    >
      {formatBRL(cents, { signDisplay })}
    </span>
  )
}
