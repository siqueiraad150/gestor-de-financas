import { useState } from 'react'
import { Link } from 'react-router'
import { CircleAlert, Info, Printer, Tags } from 'lucide-react'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { MonthNav } from '@/components/shared/MonthNav'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { addCents } from '@/lib/finance/money'
import {
  formatYearMonthBR,
  todayInTimeZone,
  yearMonthOf,
  type YearMonth,
} from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { ExportMenu } from '@/features/exports/ExportMenu'
import { MeiReportsTabs } from '@/features/mei/components/MeiReportsTabs'
import { fiscalReportCsv } from '@/features/mei/fiscalReportCsv'
import { revenueKindLabels } from '@/features/mei/labels'
import { monthlyReport, type YearRevenue } from '@/features/mei/revenue'
import type { BusinessProfile } from '@/features/mei/types'
import { useMeiYear } from '@/features/mei/useMeiYear'

/** Relatório Mensal das Receitas Brutas (RMRB) e resumo do ano para a declaração anual. */
export function FiscalReportRoute() {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const [month, setMonth] = useState<YearMonth>(() => yearMonthOf(today))
  const year = Number(month.slice(0, 4))
  const { state, reload } = useMeiYear(workspace.id, year)

  return (
    <>
      <PageHeader
        eyebrow="Ambiente MEI"
        title="Relatórios fiscais"
        description="Receitas brutas do mês separadas por atividade e por nota registrada, e o resumo do ano para a declaração anual. Use como apoio: o preenchimento oficial é seu."
        actions={
          state.status === 'ready' && (
            <div className="flex flex-wrap gap-2 print:hidden">
              <ExportMenu
                options={[
                  {
                    label: `Receitas de ${year} (mês a mês)`,
                    build: async () => ({
                      ok: true,
                      filename: `receitas-brutas-${year}.csv`,
                      content: fiscalReportCsv(state.data.revenue),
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
      <MeiReportsTabs workspaceId={workspace.id} />
      <div className="print:hidden">
        <MonthNav month={month} current={yearMonthOf(today)} onChange={setMonth} />
      </div>

      <div className="mt-6 grid gap-8">
        {state.status === 'loading' && (
          <div role="status" className="grid gap-4">
            <span className="sr-only">Carregando relatório…</span>
            <Skeleton className="h-72 rounded-xl" />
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
          <>
            <MonthlySection
              revenue={state.data.revenue}
              month={month}
              profile={state.data.profile}
              workspaceId={workspace.id}
            />
            <AnnualSection revenue={state.data.revenue} profile={state.data.profile} />
          </>
        )}
        <p className="text-muted-foreground flex items-start gap-2 text-xs">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Valores dos recebimentos pagos e classificados, pela data em que o dinheiro entrou. “Sem
          nota registrada” só quer dizer que nenhuma nota foi ligada ao recebimento aqui — não que a
          nota era dispensada. Se a nota era obrigatória depende da operação e do cliente: confirme
          com seu contador.
        </p>
      </div>
    </>
  )
}

function MonthlySection({
  revenue,
  month,
  profile,
  workspaceId,
}: {
  revenue: YearRevenue
  month: YearMonth
  profile: BusinessProfile | null
  workspaceId: string
}) {
  const m = revenue.months[Number(month.slice(5, 7)) - 1]
  const report = monthlyReport(m)
  return (
    <section aria-labelledby="rmrb-title" className="grid gap-4">
      <div>
        <h2 id="rmrb-title" className="font-display text-2xl tracking-tight">
          Relatório mensal das receitas brutas · {formatYearMonthBR(month)}
        </h2>
        {profile && (
          <p className="text-muted-foreground mt-1 text-sm">
            {profile.legalName}
            {profile.cnpj && <span className="numeric"> · CNPJ {profile.cnpj}</span>}
          </p>
        )}
      </div>
      {m.unclassifiedCount > 0 && (
        <p className="border-pending/40 bg-pending-soft text-foreground flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-4 py-3 text-sm print:hidden">
          <Tags className="text-pending-strong size-4" aria-hidden="true" />
          <span className="flex-1">
            {m.unclassifiedCount} recebimento(s) deste mês sem classificação (
            <MoneyValue cents={m.unclassified} />) não entram no relatório.
          </span>
          <Link
            to={`/app/${workspaceId}/recebimentos`}
            className="font-medium underline underline-offset-2"
          >
            Classificar
          </Link>
        </p>
      )}
      <div className="border-border bg-card overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[34rem] text-sm">
          <caption className="sr-only">
            Receitas brutas de {formatYearMonthBR(month)} por atividade
          </caption>
          <thead className="text-muted-foreground text-left text-xs">
            <tr className="border-border border-b">
              <th scope="col" className="px-4 py-3 font-medium">
                Atividade
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Sem nota registrada
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Com nota registrada
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {report.sections.map((s) => (
              <tr key={s.kind}>
                <th scope="row" className="text-foreground px-4 py-3 text-left font-medium">
                  {revenueKindLabels[s.kind]}
                </th>
                <td className="px-4 py-3 text-right">
                  <MoneyValue cents={s.withoutDoc} />
                </td>
                <td className="px-4 py-3 text-right">
                  <MoneyValue cents={s.withDoc} />
                </td>
                <td className="px-4 py-3 text-right font-semibold">
                  <MoneyValue cents={s.total} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-border border-t">
              <th scope="row" className="px-4 py-3 text-left font-semibold">
                Total geral do mês
              </th>
              <td colSpan={3} className="px-4 py-3 text-right font-semibold">
                <MoneyValue cents={report.total} />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {m.nonRevenue > 0 && (
        <p className="text-muted-foreground text-sm">
          Também entrou <MoneyValue cents={m.nonRevenue} className="text-foreground" /> que não é
          faturamento (dinheiro próprio, empréstimo, estorno recebido…) e não aparece acima.
        </p>
      )}
    </section>
  )
}

function AnnualSection({
  revenue,
  profile,
}: {
  revenue: YearRevenue
  profile: BusinessProfile | null
}) {
  const commerceIndustry = addCents(revenue.byKind.commerce, revenue.byKind.industry)
  return (
    <section aria-labelledby="annual-title" className="grid gap-4 print:break-before-page">
      <div>
        <h2 id="annual-title" className="font-display text-2xl tracking-tight">
          Resumo de {revenue.year} para a declaração anual
        </h2>
        <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
          A declaração anual (DASN-SIMEI) de {revenue.year} é entregue no ano seguinte. Confira os
          valores no programa oficial antes de enviar.
        </p>
      </div>
      <dl className="border-border bg-card divide-border grid divide-y rounded-xl border text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
          <dt className="text-foreground">Receita bruta de comércio e indústria</dt>
          <dd>
            <MoneyValue cents={commerceIndustry} className="font-medium" />
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
          <dt className="text-foreground">Receita bruta de serviços</dt>
          <dd>
            <MoneyValue cents={revenue.byKind.services} className="font-medium" />
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
          <dt className="text-foreground font-semibold">Receita bruta total</dt>
          <dd>
            <MoneyValue cents={revenue.revenue} className="font-semibold" />
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
          <dt className="text-muted-foreground">Teve empregado?</dt>
          <dd className="text-foreground">
            {profile
              ? profile.hasEmployee
                ? 'Sim (conforme o perfil do negócio)'
                : 'Não (conforme o perfil do negócio)'
              : 'Preencha o perfil do negócio em Configurações'}
          </dd>
        </div>
      </dl>
      {revenue.unclassifiedCount > 0 && (
        <p className="text-pending-strong text-sm">
          {revenue.unclassifiedCount} recebimento(s) do ano ainda sem classificação (
          <MoneyValue cents={revenue.unclassified} />) — fora dos totais acima.
        </p>
      )}
    </section>
  )
}
