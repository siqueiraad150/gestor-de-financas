import { useId, useRef, type KeyboardEvent } from 'react'
import { motion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: LucideIcon
}

/**
 * Escolha única entre poucas opções (radiogroup), com pílula deslizante (transitions.dev "Tabs sliding").
 * Teclado: Tab entra no grupo pela opção marcada; setas mudam a opção (padrão WAI-ARIA radio group).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'default',
  className,
}: {
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Nome acessível do grupo. */
  label: string
  size?: 'sm' | 'default'
  className?: string
}) {
  const pillId = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (step === 0) return
    event.preventDefault()
    const next = (index + step + options.length) % options.length
    onChange(options[next].value)
    refs.current[next]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('bg-muted inline-flex rounded-lg p-1', className)}
    >
      {options.map((option, index) => {
        const checked = option.value === value
        const Icon = option.icon
        return (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              'focus-visible:ring-ring/40 relative flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors duration-(--duration-fast) focus-visible:ring-3 focus-visible:outline-none',
              size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-2 text-sm sm:px-3',
              checked ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {checked && (
              <motion.span
                layoutId={pillId}
                aria-hidden="true"
                className="bg-card absolute inset-0 rounded-md shadow-sm"
                transition={{ type: 'spring', visualDuration: 0.25, bounce: 0.15 }}
              />
            )}
            {Icon && <Icon className="relative size-4" aria-hidden="true" />}
            <span className="relative">{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}
