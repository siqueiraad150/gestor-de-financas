import { cn } from '@/lib/utils'

/**
 * Marca provisória: dois círculos sobrepostos = dois ambientes (Pessoal e MEI) em uma conta.
 * O nome final do produto ainda não foi definido; o texto fica em um só lugar.
 */
export const PRODUCT_NAME = 'Gestor Financeiro'

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 20" aria-hidden="true" className={cn('h-5 w-7', className)}>
      <circle cx="10" cy="10" r="8" className="fill-green-300" />
      <circle cx="18" cy="10" r="8" className="fill-ocean-300" opacity="0.85" />
    </svg>
  )
}

export function Brand({
  className,
  tone = 'light',
}: {
  className?: string
  tone?: 'light' | 'dark'
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 text-sm font-semibold tracking-tight',
        tone === 'light' ? 'text-white' : 'text-foreground',
        className,
      )}
    >
      <BrandMark />
      {PRODUCT_NAME}
    </span>
  )
}
