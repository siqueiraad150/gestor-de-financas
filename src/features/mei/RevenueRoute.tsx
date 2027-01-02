import { useState } from 'react'
import { Link } from 'react-router'
import { CircleAlert, Info, Tags } from 'lucide-react'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { addCents, toCents } from '@/lib/finance/money'
import { formatYearMonthBR, todayInTimeZone, toIsoDate, toYearMonth } from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { LimitMeter } from '@/features/mei/components/LimitMeter'
import { YearNav } from '@/features/mei/components/YearNav'
import { revenueKindShort } from '@/features/mei/labels'
import { parameterOn, proportionalLimitEstimate } from '@/features/mei/revenue'
import { useMeiYear, type MeiYearData } from '@/features/mei/useMeiYear'

type Kind = 'commerce' | 'industry' | 'services'
const KINDS: Kind[] = ['commerce', 'industry', 'services']

export function RevenueRoute() {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const currentYear = Number(today.slice(0, 4))
  const [year, setYear] = useState(currentYear)
  const { state, reload } = useMeiYear(workspace.id, year)

  return (
    <>
      <PageHeader
        eyebrow="Ambiente MEI"
        title="Faturamento"
        description="Receita bruta do ano: só recebimentos classificados como venda ou serviço, pela data em que o dinheiro entrou. Faturamento não é lucro."
      />
      <YearNav year={year} current={currentYear} onChange={setYear} />
      <div className="mt-6">
        {state.status === 'loading' && (
          <div role="status" className="grid gap-4">
            <span className="sr-only">Carregando faturamento…</span>
            <Skeleton className="h-40 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
          </div>
        )}
        {state.status === 'error' && (
          <div
            role="alert"
            className="border-expense/30 bg-expense-soft flex flex-wrap items-center gap-4 rounded-xl border p-5"
          >
            <CircleAlert className="text-expense size-5" aria-hidden="true" />
            <p className="text-foreground flex-1 text-sm">{state.message}</p>
            <Button variant="outline" onClick={() => void reload()}>
              Tentar novamente
            </Button>
          </div>
        )}
        {state.status === 'ready' && (
          <RevenueContent workspaceId={workspace.id} year={year} data={state.data} />
        )}
      </div>
    </>
  )
}

function RevenueContent({
  workspaceId,
  year,
  data,
}: {
  workspaceId: string
  year: number
  data: MeiYearData
}) {
  const { revenue, params, profile } = data
  const limit = parameterOn(params, 'mei_annual_revenue_limit', toIsoDate(`${year}-12-31`))
  const estimate = limit
    ? proportionalLimitEstimate(toCents(limit.value), profile?.openedOn ?? null, year)
    : null
  const shown = KINDS.filter(
    (k) =>
      revenue.byKind[k] > 0 ||
      (k === 'commerce' && profile?.doesCommerce) ||
      (k === 'industry' && profile?.doesIndustry) ||
      (k === 'services' && profile?.doesServices),
  )
  const columns: Kind[] = shown.length > 0 ? shown : ['services']
  const cumulative = revenue.months.reduce<number[]>(
    (acc, m) => [...acc, (acc.at(-1) ?? 0) + m.revenue],
    [],
  )

  return (
    <div className="grid gap-6">
      <section
        aria-labelledby="fat-total"
        className="border-border bg-card grid gap-5 rounded-xl border p-5 sm:p-6"
      >
        <div>
          <h2 id="fat-total" className="text-muted-foreground text-sm font-medium">
            Faturamento de {year}
          </h2>
          <p className="font-display mt-1 text-4xl tracking-tight sm:text-5xl">
            <MoneyValue cents={revenue.revenue} />
          </p>
        </div>
        <LimitMeter revenue={revenue.revenue} limit={limit} />
        {estimate && (
          <p className="text-muted-foreground flex items-start gap-2 text-sm">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              O MEI foi aberto neste ano: a referência proporcional seria de{' '}
              <MoneyValue cents={estimate.limit} className="text-foreground" /> ({estimate.months}{' '}
              meses). É uma estimativa — confirme o limite aplicável com seu contador.
            </span>
          </p>
        )}
      </section>

      {revenue.unclassifiedCount > 0 && (
        <div className="border-pending-strong/40 bg-pending-soft flex flex-wrap items-center gap-3 rounded-xl border p-4 text-sm">
          <Tags className="text-pending-strong size-5" aria-hidden="true" />
          <p className="flex-1">
            <strong>{revenue.unclassifiedCount} recebimento(s)</strong> somando{' '}
            <MoneyValue cents={revenue.unclassified} /> estão sem classificação e{' '}
            <strong>não entram</strong> no faturamento até você dizer o que são.
          </p>
          <Button asChild size="sm" variant="outline">
            <Link to={`/app/${workspaceId}/recebimentos`}>Classificar</Link>
          </Button>
        </div>
      )}

      <section aria-labelledby="fat-meses">
        <h2 id="fat-meses" className="text-muted-foreground mb-2 text-sm font-medium">
          Mês a mês (data do recebimento)
        </h2>
        <div className="border-border bg-card overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="text-muted-foreground border-border border-b text-left text-xs">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Mês
                </th>
                {columns.map((k) => (
                  <th key={k} scope="col" className="px-4 py-2.5 text-right font-medium">
                    {revenueKindShort[k]}
                  </th>
                ))}
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  Faturamento
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  Acumulado
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {revenue.months.map((m, i) => {
                return (
                  <tr key={m.month}>
                    <th
                      scope="row"
                      className="px-4 py-2 text-left font-normal first-letter:uppercase"
                    >
                      {formatYearMonthBR(
                        toYearMonth(`${year}-${String(m.month).padStart(2, '0')}`),
                      )}
                    </th>
                    {columns.map((k) => (
                      <td key={k} className="numeric px-4 py-2 text-right">
                        <MoneyValue cents={addCents(m.byKind[k].withDoc, m.byKind[k].withoutDoc)} />
                      </td>
                    ))}
                    <td className="numeric px-4 py-2 text-right font-medium">
                      <MoneyValue cents={m.revenue} />
                    </td>
                    <td className="numeric text-muted-foreground px-4 py-2 text-right">
                      <MoneyValue cents={toCents(cumulative[i])} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot className="border-border border-t font-semibold">
              <tr>
                <th scope="row" className="px-4 py-2.5 text-left">
                  Total
                </th>
                {columns.map((k) => (
                  <td key={k} className="numeric px-4 py-2.5 text-right">
                    <MoneyValue cents={revenue.byKind[k]} />
                  </td>
                ))}
                <td className="numeric px-4 py-2.5 text-right">
                  <MoneyValue cents={revenue.revenue} />
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <p className="text-muted-foreground text-sm">
        Recebido no ano que <strong className="text-foreground">não é faturamento</strong> (dinheiro
        próprio, empréstimos, estornos e outras origens):{' '}
        <MoneyValue cents={revenue.nonRevenue} className="text-foreground" />. Pendentes e
        cancelados não entram. Transferências entre ambientes também não.
      </p>
      <p className="text-muted-foreground flex items-start gap-2 text-xs">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Este painel organiza seus registros; não substitui contador nem o Portal do Empreendedor.
        Regras de enquadramento, excesso de faturamento e desenquadramento devem ser confirmadas com
        o contador ou a Receita Federal.
      </p>
    </div>
  )
}
