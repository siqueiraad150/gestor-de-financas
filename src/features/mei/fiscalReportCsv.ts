import { money, raw, toCsv, type CsvCell } from '@/lib/finance/csv'
import { formatYearMonthBR, toYearMonth } from '@/lib/finance/dates'
import { revenueKindLabels } from '@/features/mei/labels'
import { monthlyReport, type YearRevenue } from '@/features/mei/revenue'

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Receitas brutas do ano em CSV, mês a mês, no formato do relatório mensal: cada atividade com o
 * valor sem nota registrada e com nota registrada. "Sem nota registrada" NÃO quer dizer dispensa.
 */
export function fiscalReportCsv(revenue: YearRevenue): string {
  const header = [
    'Mês',
    'Atividade',
    'Sem nota registrada no sistema',
    'Com nota registrada',
    'Total',
  ]
  const rows: CsvCell[][] = []
  for (const m of revenue.months) {
    const report = monthlyReport(m)
    const label = formatYearMonthBR(toYearMonth(`${revenue.year}-${pad(m.month)}`))
    for (const s of report.sections) {
      rows.push([
        raw(label),
        raw(revenueKindLabels[s.kind]),
        money(s.withoutDoc),
        money(s.withDoc),
        money(s.total),
      ])
    }
    rows.push([raw(label), raw('Total do mês'), raw(''), raw(''), money(report.total)])
  }
  rows.push([])
  rows.push([
    raw(`Total ${revenue.year}`),
    raw('Faturamento (receita bruta)'),
    raw(''),
    raw(''),
    money(revenue.revenue),
  ])
  rows.push([
    raw(`Total ${revenue.year}`),
    raw('Recebido que não é faturamento'),
    raw(''),
    raw(''),
    money(revenue.nonRevenue),
  ])
  rows.push([
    raw(`Total ${revenue.year}`),
    raw('Recebido sem classificação (fora do total)'),
    raw(''),
    raw(''),
    money(revenue.unclassified),
  ])
  return toCsv(header, rows)
}
