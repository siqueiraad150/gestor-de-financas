import { formatYearMonthBR, toIsoDate, type YearMonth } from '@/lib/finance/dates'
import { listTransactions } from '@/features/transactions/api'
import type { MonthData } from '@/features/transactions/useMonthData'
import type { ExportOption } from '@/features/exports/ExportMenu'
import { transactionsCsv } from '@/features/exports/transactionsCsv'

/**
 * Opções de exportação de Movimentações: o mês exibido (as mesmas linhas da tela) ou o ano
 * inteiro (buscado no banco). O mês de cada lançamento segue a tela: pago pela data do
 * pagamento, pendente pelo vencimento.
 */
export function transactionExportOptions(
  workspaceId: string,
  month: YearMonth,
  data: MonthData,
): ExportOption[] {
  const year = month.slice(0, 4)
  return [
    {
      label: `Mês exibido (${formatYearMonthBR(month)})`,
      build: async () => ({
        ok: true,
        filename: `movimentacoes-${month}.csv`,
        content: transactionsCsv(data.transactions, data.accounts, data.categories),
      }),
    },
    {
      label: `Ano de ${year} inteiro`,
      build: async () => {
        const result = await listTransactions(workspaceId, {
          start: toIsoDate(`${year}-01-01`),
          end: toIsoDate(`${year}-12-31`),
        })
        if (!result.ok) return result
        return {
          ok: true,
          filename: `movimentacoes-${year}.csv`,
          content: transactionsCsv(result.data, data.accounts, data.categories),
        }
      },
    },
  ]
}
