import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { addYearMonths, formatYearMonthBR, type YearMonth } from '@/lib/finance/dates'

/** Navegação entre meses: anterior, mês exibido, próximo e atalho para o mês atual. */
export function MonthNav({
  month,
  current,
  onChange,
}: {
  month: YearMonth
  current: YearMonth
  onChange: (month: YearMonth) => void
}) {
  const label = formatYearMonthBR(month)
  return (
    <nav aria-label="Mês" className="mt-6 flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        aria-label="Mês anterior"
        onClick={() => onChange(addYearMonths(month, -1))}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <h2
        aria-live="polite"
        className="font-display min-w-48 text-center text-2xl tracking-tight first-letter:uppercase"
      >
        {label}
      </h2>
      <Button
        variant="outline"
        size="icon"
        aria-label="Próximo mês"
        onClick={() => onChange(addYearMonths(month, 1))}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
      {month !== current && (
        <Button variant="ghost" size="sm" onClick={() => onChange(current)}>
          Voltar para o mês atual
        </Button>
      )}
    </nav>
  )
}
