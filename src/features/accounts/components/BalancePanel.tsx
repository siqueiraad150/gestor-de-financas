import { ArrowDownRight, ArrowUpRight, Check } from 'lucide-react'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'
import { AnimatedMoney } from '@/components/shared/AnimatedMoney'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { subtractCents, type Cents } from '@/lib/finance/money'
import { accountDistribution, type AccountsSummary } from '@/features/accounts/summary'

/** Segmentos da barra de distribuição, sobre azul-marinho (contraste ≥ 3:1 entre si e com o fundo). */
const SEGMENT_COLORS = ['bg-workspace-bright', 'bg-white', 'bg-amber-500', 'bg-navy-200']

const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })

/**
 * Painel principal de saldo: o número mais importante da tela, com contexto.
 * - Saldo atual (só pagos/recebidos) em destaque, contando até o valor.
 * - Diferença para o previsto explicada em palavras (a receber / a pagar), não só por cor.
 * - Distribuição do saldo entre as contas, com legenda e porcentagem.
 */
export function BalancePanel({ summary }: { summary: AccountsSummary }) {
  const difference = subtractCents(summary.projectedTotal, summary.currentTotal)
  const distribution = accountDistribution(summary.active)

  return (
    <section
      aria-labelledby="painel-saldo"
      className="bg-navy-900 relative isolate overflow-hidden rounded-xl text-white shadow-lg"
    >
      <div aria-hidden="true" className="bg-dots pointer-events-none absolute inset-0 -z-10" />
      <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-12">
        <div>
          <h2 id="painel-saldo" className="text-navy-200 text-sm font-medium">
            Saldo atual
            <span className="sr-only"> das contas ativas</span>
          </h2>
          <p className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">
            <AnimatedMoney cents={summary.currentTotal} />
          </p>
          <p className="text-navy-200 mt-2 text-sm">
            {summary.active.length === 1
              ? 'Saldo da conta ativa'
              : `Soma das ${summary.active.length} contas ativas`}
            , só com valores já pagos e recebidos.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/10 pt-5">
            <p className="text-sm">
              <span className="text-navy-200">Saldo previsto </span>
              <MoneyValue
                cents={summary.projectedTotal}
                colorNegative={false}
                className="font-semibold"
              />
            </p>
            <PendingChip difference={difference} />
          </div>
        </div>

        <div>
          <h3 className="text-navy-200 text-sm font-medium">Onde está o dinheiro</h3>
          {distribution.items.length === 0 ? (
            <p className="text-navy-200 mt-3 text-sm">
              Nenhuma conta com saldo positivo no momento.
            </p>
          ) : (
            <>
              <div
                className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-white/10"
                aria-hidden="true"
              >
                {distribution.items.map((item, index) => (
                  <motion.span
                    key={item.id}
                    className={cn(
                      'h-full first:rounded-l-full last:rounded-r-full',
                      SEGMENT_COLORS[index],
                    )}
                    initial={{ width: 0 }}
                    animate={{ width: `${item.share * 100}%` }}
                    transition={{
                      duration: 0.6,
                      ease: [0.23, 1, 0.32, 1],
                      delay: 0.1 + index * 0.05,
                    }}
                  />
                ))}
              </div>
              <ul className="mt-4 space-y-2 text-sm">
                {distribution.items.map((item, index) => (
                  <li key={item.id} className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={cn('size-2 shrink-0 rounded-full', SEGMENT_COLORS[index])}
                    />
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    <span className="text-navy-200 numeric">{percent.format(item.share)}</span>
                    <MoneyValue
                      cents={item.balance}
                      colorNegative={false}
                      className="w-28 text-right font-medium"
                    />
                  </li>
                ))}
              </ul>
              {distribution.negativeCount > 0 && (
                <p className="text-navy-200 mt-3 text-xs">
                  {distribution.negativeCount === 1
                    ? '1 conta com saldo negativo não entra na divisão.'
                    : `${distribution.negativeCount} contas com saldo negativo não entram na divisão.`}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
}

/** Saldo líquido do que está pendente (a receber menos a pagar), com sinal e seta. */
function PendingChip({ difference }: { difference: Cents }) {
  if (difference === 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium">
        <Check className="size-3.5" aria-hidden="true" />
        Sem lançamentos pendentes
      </span>
    )
  }
  const receiving = difference > 0
  const Icon = receiving ? ArrowUpRight : ArrowDownRight
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium">
      <Icon className="size-3.5" aria-hidden="true" />
      Pendências: <MoneyValue cents={difference} signDisplay="always" colorNegative={false} />
    </span>
  )
}
