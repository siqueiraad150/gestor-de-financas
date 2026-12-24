import { useEffect, useRef } from 'react'
import { animate, cubicBezier, useReducedMotion } from 'motion/react'
import { cn } from '@/lib/utils'
import { formatBRL, toCents, ZERO_CENTS, type Cents } from '@/lib/finance/money'

// Curva de saída usada no Count Up do React Bits (reactbits.dev/text-animations/count-up).
const easeOut = cubicBezier(0.33, 1, 0.68, 1)
// Texto inicial constante: como não muda entre renderizações, o React não sobrescreve a animação.
const START_TEXT = formatBRL(ZERO_CENTS)

/**
 * Valor monetário que "conta" até o número ao aparecer e ao mudar.
 *
 * Adaptado da ideia do Count Up (React Bits), com regras do produto:
 * - anima CENTAVOS INTEIROS (Math.round a cada quadro) e formata com `formatBRL` (pt-BR);
 * - o último quadro é sempre o valor exato;
 * - leitores de tela recebem só o valor final (o texto animado fica aria-hidden);
 * - com `prefers-reduced-motion`, mostra o valor final direto.
 */
export function AnimatedMoney({
  cents,
  className,
  duration = 0.9,
}: {
  cents: Cents
  className?: string
  /** Segundos. Curto de propósito: é feedback, não decoração. */
  duration?: number
}) {
  const textRef = useRef<HTMLSpanElement>(null)
  // Valor exibido no momento (de onde a próxima animação parte).
  const shownRef = useRef<number>(0)
  const reduceMotion = useReducedMotion()
  const finalText = formatBRL(cents)

  useEffect(() => {
    const node = textRef.current
    if (!node) return
    const from = shownRef.current
    if (reduceMotion || from === cents) {
      shownRef.current = cents
      node.textContent = formatBRL(cents)
      return
    }
    const controls = animate(from, cents, {
      duration,
      ease: easeOut,
      onUpdate: (latest) => {
        const value = Math.round(latest)
        shownRef.current = value
        node.textContent = formatBRL(toCents(value))
      },
      onComplete: () => {
        shownRef.current = cents
        node.textContent = formatBRL(cents)
      },
    })
    return () => controls.stop()
  }, [cents, duration, reduceMotion])

  return (
    <span className={cn('numeric whitespace-nowrap', className)}>
      <span ref={textRef} aria-hidden="true">
        {reduceMotion ? finalText : START_TEXT}
      </span>
      <span className="sr-only">{finalText}</span>
    </span>
  )
}
