import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { motion } from 'motion/react'
import { ChevronLeft, ChevronRight, CircleAlert, Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { negateCents, type Cents } from '@/lib/finance/money'
import { todayInTimeZone, yearMonthOf } from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'
import { YearChart } from '@/features/reports/components/YearChart'
import { ExportMenu } from '@/features/exports/ExportMenu'
import { reportCsv } from '@/features/exports/reportCsv'
import { useYearReport } from '@/features/reports/useYearReport'
import { MeiReportsTabs } from '@/features/mei/components/MeiReportsTabs'
import type { CategoryTotal, YearReport } from '@/features/reports/yearReport'

const monthLong = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })
const MIN_YEAR = 2000

function yearFromParam(value: string | null, fallback: number): number {
  const year = Number(value)
  return Number.isInteger(year) && year >= MIN_YEAR && year <= fallback + 5 ? year : fallback
}

export function ReportsRoute() {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const currentMonth = yearMonthOf(today)
  const currentYear = Number(today.slice(0, 4))
  const [params, setParams] = useSearchParams()
  const year = yearFromParam(params.get('ano'), currentYear)
  const { state, retry } = useYearReport(workspace.id, year, currentMonth)

  function goTo(next: number) {
    setParams(
      (p) => {
        const copy = new URLSearchParams(p)
        if (next === currentYear) copy.delete('ano')
        else copy.set('ano', String(next))
        return copy
      },
      { replace: true },
    )
  }

  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title="Relatórios"
        description="O que entrou e o que saiu em cada mês do ano, pela data do pagamento. Pendentes, cancelados e transferências entre contas não entram."
        actions={
          state.status === 'ready' &&
          state.report.hasData && (
            <div className="flex flex-wrap gap-2 print:hidden">
              <ExportMenu
                options={[
                  {
                    label: `Relatório de ${year}`,
                    build: async () => ({
                      ok: true,
                      filename: `relatorio-${year}.csv`,
                      content: reportCsv(state.report),
                    }),
                  },
                ]}
              />
              <Button variant="outline" onClick={() => window.print()}>
                <Printer data-icon="inline-start" aria-hidden="true" />
                Imprimir / salvar PDF
              </Button>
            </div>
          )
        }
      />
      {workspace.kind === 'mei' && <MeiReportsTabs workspaceId={workspace.id} />}

      <nav aria-label="Ano" className="mt-6 flex flex-wrap items-center gap-2 print:hidden">
        <Button
          variant="outline"
          size="icon"
          aria-label="Ano anterior"
          disabled={year <= MIN_YEAR}
          onClick={() => goTo(year - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <h2 aria-live="polite" className="font-display min-w-24 text-center text-2xl">
          {year}
        </h2>
        <Button
          variant="outline"
          size="icon"
          aria-label="Próximo ano"
          disabled={year >= currentYear}
          onClick={() => goTo(year + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
        {year !== currentYear && (
          <Button variant="ghost" size="sm" onClick={() => goTo(currentYear)}>
            Voltar para {currentYear}
          </Button>
        )}
      </nav>

      <div className="mt-6">
        {state.status === 'loading' && (
          <div role="status" aria-live="polite" className="grid gap-6">
            <span className="sr-only">Carregando relatório…</span>
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-80 rounded-xl" />
          </div>
        )}
        {state.status === 'error' && (
          <div
            role="alert"
            className="border-expense/30 bg-expense-soft flex flex-wrap items-center gap-4 rounded-xl border p-5"
          >
            <CircleAlert className="text-expense size-5" aria-hidden="true" />
            <p className="flex-1 text-sm">{state.message}</p>
            <Button variant="outline" onClick={retry}>
              Tentar novamente
            </Button>
          </div>
        )}
        {state.status === 'ready' &&
          (state.report.hasData ? (
            <ReportContent report={state.report} />
          ) : (
            <section
              aria-labelledby="relatorio-vazio"
              className="border-border bg-card rounded-xl border p-6 sm:p-10"
            >
              <h2 id="relatorio-vazio" className="font-display text-3xl tracking-tight">
                Nenhum pagamento registrado em {year}
              </h2>
              <p className="text-muted-foreground mt-3 max-w-lg">
                O relatório soma receitas recebidas e despesas pagas. Lançamentos pendentes só
                entram quando forem marcados como pagos.
              </p>
              <Button asChild variant="outline" className="mt-6">
                <Link to={`/app/${workspace.id}/movimentacoes`}>Ir para movimentações</Link>
              </Button>
            </section>
          ))}
      </div>
    </>
  )
}

function ReportContent({ report }: { report: YearReport }) {
  return (
    // minmax(0,1fr): o gráfico e a tabela rolam dentro do cartão em vez de alargar a página.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <dl className="border-border bg-card grid divide-y rounded-xl border shadow-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <YearTotal label="Recebido no ano" cents={report.income} keyClass="bg-chart-income" />
        <YearTotal
          label="Pago no ano"
          cents={negateCents(report.expense)}
          keyClass="bg-chart-expense"
        />
        <YearTotal label="Resultado do ano" cents={report.result} strong />
      </dl>

      <section
        aria-labelledby="relatorio-grafico"
        className="border-border bg-card rounded-xl border p-5 shadow-xs sm:p-6"
      >
        <h2 id="relatorio-grafico" className="font-semibold tracking-tight">
          Recebido × pago por mês
        </h2>
        <p className="text-muted-foreground mb-4 text-sm">
          Em reais, pela data do pagamento. Toque ou passe o mouse em um mês para ver os valores,
          que também estão na tabela.
        </p>
        <YearChart months={report.months} year={report.year} />
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <MonthlyTable report={report} />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <CategoryList
            title="Despesas por categoria"
            id="cat-despesas"
            items={report.expenseByCategory}
            tone="expense"
          />
          <CategoryList
            title="Receitas por categoria"
            id="cat-receitas"
            items={report.incomeByCategory}
            tone="income"
          />
        </div>
      </div>
    </div>
  )
}

function YearTotal({
  label,
  cents,
  keyClass,
  strong = false,
}: {
  label: string
  cents: Cents
  keyClass?: string
  strong?: boolean
}) {
  return (
    <div className="border-border px-5 py-4">
      <dt className="text-muted-foreground flex items-center gap-1.5 text-sm">
        {keyClass && <span aria-hidden="true" className={cn('size-2 rounded-[3px]', keyClass)} />}
        {label}
      </dt>
      <dd className={cn('mt-1 font-semibold tracking-tight', strong ? 'text-3xl' : 'text-2xl')}>
        <MoneyValue cents={cents} colorNegative={strong} />
      </dd>
    </div>
  )
}

function MonthlyTable({ report }: { report: YearReport }) {
  return (
    <section
      aria-labelledby="relatorio-tabela"
      className="border-border bg-card overflow-hidden rounded-xl border shadow-xs"
    >
      <h2 id="relatorio-tabela" className="px-5 pt-5 font-semibold tracking-tight">
        Mês a mês
      </h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-muted-foreground border-border border-b text-xs">
              <th scope="col" className="px-5 py-2 text-left font-medium">
                Mês
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Recebido
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Pago
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Resultado
              </th>
              <th scope="col" className="px-5 py-2 text-right font-medium">
                Acumulado
              </th>
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {report.months.map((m) => (
              <tr key={m.month} className={cn(m.future && 'text-muted-foreground')}>
                <th scope="row" className="px-5 py-2 text-left font-normal first-letter:uppercase">
                  {monthLong.format(new Date(`${m.month}-01T00:00:00Z`))}
                </th>
                {m.future ? (
                  <td colSpan={4} className="px-5 py-2 text-right text-xs">
                    ainda não chegou
                  </td>
                ) : (
                  <>
                    <td className="px-3 py-2 text-right">
                      <MoneyValue cents={m.income} />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <MoneyValue cents={negateCents(m.expense)} colorNegative={false} />
                    </td>
                    <td className="px-3 py-2 text-right font-medium">
                      <MoneyValue cents={m.result} />
                    </td>
                    <td className="text-muted-foreground px-5 py-2 text-right">
                      <MoneyValue cents={m.cumulative} />
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-border bg-muted/40 border-t font-semibold">
              <th scope="row" className="px-5 py-2.5 text-left">
                Total
              </th>
              <td className="px-3 py-2.5 text-right">
                <MoneyValue cents={report.income} />
              </td>
              <td className="px-3 py-2.5 text-right">
                <MoneyValue cents={negateCents(report.expense)} colorNegative={false} />
              </td>
              <td className="px-3 py-2.5 text-right">
                <MoneyValue cents={report.result} />
              </td>
              <td className="px-5 py-2.5" />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}

function CategoryList({
  title,
  id,
  items,
  tone,
}: {
  title: string
  id: string
  items: CategoryTotal[]
  tone: 'income' | 'expense'
}) {
  return (
    <section aria-labelledby={id} className="border-border bg-card rounded-xl border p-5 shadow-xs">
      <h2 id={id} className="font-semibold tracking-tight">
        {title}
      </h2>
      {items.length === 0 ? (
        <p className="text-muted-foreground mt-2 text-sm">Nada pago neste ano.</p>
      ) : (
        <ul className="mt-3 grid gap-3">
          {items.map((item) => (
            <li key={item.categoryId ?? item.name} className="grid gap-1.5">
              <div className="flex items-baseline gap-3 text-sm">
                <span className="min-w-0 break-words">{item.name}</span>
                <span className="text-muted-foreground shrink-0 text-xs">
                  {percent.format(item.share)} · {item.count}{' '}
                  {item.count === 1 ? 'lançamento' : 'lançamentos'}
                </span>
                <MoneyValue cents={item.total} className="ml-auto shrink-0 font-medium" />
              </div>
              <div className="bg-muted h-1.5 overflow-hidden rounded-full" aria-hidden="true">
                <motion.div
                  className={cn(
                    'h-full rounded-full',
                    tone === 'income' ? 'bg-chart-income' : 'bg-chart-expense',
                  )}
                  initial={{ width: 0 }}
                  animate={{ width: `${item.share * 100}%` }}
                  transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
