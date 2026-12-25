import { useId, useLayoutEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { formatBRL, type Cents } from '@/lib/finance/money'
import { niceAxisMax, type MonthReport } from '@/features/reports/yearReport'

// Geometria em pixels reais (o SVG é desenhado na largura medida do container, sem ampliar texto). Specs: colunas ≤ 24px, topo arredondado 4px, base reta,
// 2px de espaço entre colunas vizinhas, grade de 1px recessiva.
/** Largura mínima: abaixo disso o gráfico rola dentro do cartão. */
const MIN_W = 560
const H = 260
const LEFT = 68
const RIGHT = 8
const TOP = 12
const BOTTOM = 28
const BAR = 20
const GAP = 2
const PLOT_H = H - TOP - BOTTOM
const BASELINE = TOP + PLOT_H

const monthShort = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' })
const monthLong = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })
const compactBRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
})

const monthDate = (month: string) => new Date(`${month}-01T00:00:00Z`)
/** Eixo: só para exibição (valores redondos em reais). */
const tick = (cents: number) => compactBRL.format(cents / 100)

/** Coluna com topo arredondado (4px) e base reta na linha de base. */
function columnPath(x: number, height: number): string {
  if (height <= 0) return ''
  const r = Math.min(4, height, BAR / 2)
  const y = BASELINE - height
  return [
    `M${x},${BASELINE}`,
    `V${y + r}`,
    `Q${x},${y} ${x + r},${y}`,
    `H${x + BAR - r}`,
    `Q${x + BAR},${y} ${x + BAR},${y + r}`,
    `V${BASELINE}`,
    'Z',
  ].join(' ')
}

/**
 * Recebido × pago por mês (colunas agrupadas, um único eixo em R$).
 * Identidade nunca só pela cor: legenda acima, dica por mês (mouse e teclado) e tabela ao lado.
 */
export function YearChart({ months, year }: { months: MonthReport[]; year: number }) {
  const [active, setActive] = useState<number | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [measured, setMeasured] = useState(720)
  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => setMeasured(el.clientWidth || 720)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const W = Math.max(MIN_W, measured)
  const SLOT = (W - LEFT - RIGHT) / 12
  const titleId = useId()
  const max = niceAxisMax(Math.max(...months.map((m) => Math.max(m.income, m.expense))))
  const scale = (cents: Cents) => (cents / max) * PLOT_H
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max)
  const current = active === null ? null : months[active]

  return (
    <figure className="relative">
      <figcaption id={titleId} className="sr-only">
        Recebido e pago por mês em {year}, pela data do pagamento. Os valores também estão na tabela
        abaixo.
      </figcaption>

      <ul className="text-muted-foreground mb-3 flex gap-4 text-xs" aria-hidden="true">
        <li className="flex items-center gap-1.5">
          <span className="bg-chart-income size-2.5 rounded-[3px]" />
          Recebido
        </li>
        <li className="flex items-center gap-1.5">
          <span className="bg-chart-expense size-2.5 rounded-[3px]" />
          Pago
        </li>
      </ul>

      <div ref={containerRef} className="overflow-x-auto">
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          className="block"
          role="group"
          aria-labelledby={titleId}
          onPointerLeave={() => setActive(null)}
        >
          {/* Grade e eixo Y */}
          {ticks.map((value) => {
            const y = BASELINE - scale(value as Cents)
            return (
              <g key={value} aria-hidden="true">
                <line
                  x1={LEFT}
                  x2={W - RIGHT}
                  y1={y}
                  y2={y}
                  className={value === 0 ? 'stroke-navy-200' : 'stroke-navy-100'}
                  strokeWidth={1}
                />
                <text
                  x={LEFT - 8}
                  y={y}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-muted-foreground numeric text-[11px]"
                >
                  {tick(value)}
                </text>
              </g>
            )
          })}

          {months.map((m, i) => {
            const slotX = LEFT + i * SLOT
            const pairX = slotX + (SLOT - (BAR * 2 + GAP)) / 2
            const label = monthLong.format(monthDate(m.month))
            const isActive = active === i
            return (
              <g key={m.month}>
                {/* Realce do mês ativo */}
                <rect
                  x={slotX + 2}
                  y={TOP}
                  width={SLOT - 4}
                  height={PLOT_H}
                  rx={6}
                  className={isActive ? 'fill-navy-50' : 'fill-transparent'}
                  aria-hidden="true"
                />
                <motion.g
                  aria-hidden="true"
                  style={{ transformOrigin: `0px ${BASELINE}px` }}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.5, delay: i * 0.02, ease: [0.23, 1, 0.32, 1] }}
                >
                  <path d={columnPath(pairX, scale(m.income))} className="fill-chart-income" />
                  <path
                    d={columnPath(pairX + BAR + GAP, scale(m.expense))}
                    className="fill-chart-expense"
                  />
                </motion.g>
                <text
                  x={slotX + SLOT / 2}
                  y={H - 8}
                  textAnchor="middle"
                  className={
                    m.future ? 'fill-navy-200 text-[11px]' : 'fill-muted-foreground text-[11px]'
                  }
                  aria-hidden="true"
                >
                  {monthShort.format(monthDate(m.month)).replace('.', '')}
                </text>
                {/* Alvo de mouse/teclado: a coluna inteira do mês, maior que as barras */}
                <rect
                  x={slotX}
                  y={TOP}
                  width={SLOT}
                  height={PLOT_H + BOTTOM}
                  className="focus-visible:stroke-ring cursor-default fill-transparent outline-none focus-visible:stroke-2"
                  tabIndex={0}
                  role="img"
                  aria-label={
                    m.future
                      ? `${label}: mês ainda não chegou`
                      : `${label}: recebido ${formatBRL(m.income)}, pago ${formatBRL(m.expense)}, resultado ${formatBRL(m.result)}`
                  }
                  onPointerEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                />
              </g>
            )
          })}
        </svg>
      </div>

      {current && active !== null && (
        <div
          aria-hidden="true"
          className="border-border bg-card pointer-events-none absolute top-8 z-10 min-w-44 rounded-lg border p-3 text-xs shadow-lg"
          style={{
            left: Math.min(Math.max(0, LEFT + active * SLOT + SLOT / 2 - 88), W - 176),
          }}
        >
          <p className="text-muted-foreground mb-1.5 font-medium first-letter:uppercase">
            {monthLong.format(monthDate(current.month))} de {year}
          </p>
          {current.future ? (
            <p className="text-muted-foreground">Mês ainda não chegou.</p>
          ) : (
            <dl className="grid gap-1">
              <TooltipRow label="Recebido" value={current.income} keyClass="bg-chart-income" />
              <TooltipRow label="Pago" value={current.expense} keyClass="bg-chart-expense" />
              <div className="border-border mt-1 flex items-baseline justify-between gap-4 border-t pt-1.5">
                <dt className="text-muted-foreground">Resultado</dt>
                <dd className="numeric text-foreground font-semibold">
                  {formatBRL(current.result)}
                </dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </figure>
  )
}

function TooltipRow({ label, value, keyClass }: { label: string; value: Cents; keyClass: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground flex items-center gap-1.5">
        <span className={`h-0.5 w-3 rounded-full ${keyClass}`} />
        {label}
      </dt>
      <dd className="numeric text-foreground font-semibold">{formatBRL(value)}</dd>
    </div>
  )
}
