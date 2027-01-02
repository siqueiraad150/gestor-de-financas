import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function YearNav({
  year,
  current,
  onChange,
}: {
  year: number
  current: number
  onChange: (year: number) => void
}) {
  return (
    <nav aria-label="Ano" className="mt-6 flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        aria-label="Ano anterior"
        onClick={() => onChange(year - 1)}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <h2 aria-live="polite" className="font-display min-w-24 text-center text-2xl tracking-tight">
        {year}
      </h2>
      <Button
        variant="outline"
        size="icon"
        aria-label="Próximo ano"
        onClick={() => onChange(year + 1)}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
      {year !== current && (
        <Button variant="ghost" size="sm" onClick={() => onChange(current)}>
          Ir para {current}
        </Button>
      )}
    </nav>
  )
}
