import { negateCents } from '@/lib/finance/money'
import { formatYearMonthBR } from '@/lib/finance/dates'
import { money, raw, text, toCsv, type CsvCell } from '@/lib/finance/csv'
import type { YearReport } from '@/features/reports/yearReport'

/**
 * Relatório anual em CSV: uma linha por mês (recebido, pago, resultado, acumulado) e, abaixo,
 * os totais por categoria. Mesmas regras da tela: só pagos, pela data do pagamento.
 */
export function reportCsv(report: YearReport): string {
  const rows: CsvCell[][] = report.months.map((m) => [
    raw(formatYearMonthBR(m.month)),
    money(m.income),
    money(negateCents(m.expense)),
    money(m.result),
    money(m.cumulative),
  ])
  rows.push([
    raw(`Total ${report.year}`),
    money(report.income),
    money(negateCents(report.expense)),
    money(report.result),
    raw(''),
  ])
  rows.push([])
  rows.push([raw('Categoria'), raw('Tipo'), raw('Total'), raw('Lançamentos'), raw('')])
  for (const c of report.incomeByCategory)
    rows.push([text(c.name), raw('Receita'), money(c.total), raw(String(c.count)), raw('')])
  for (const c of report.expenseByCategory)
    rows.push([
      text(c.name),
      raw('Despesa'),
      money(negateCents(c.total)),
      raw(String(c.count)),
      raw(''),
    ])
  return toCsv(['Mês', 'Recebido', 'Pago', 'Resultado', 'Acumulado no ano'], rows)
}
