import { yearMonthOf, type YearMonth } from '@/lib/finance/dates'
import { normalizeSearch } from '@/features/transactions/rules'
import type { DocumentKind, FinanceDocument } from '@/features/documents/types'

export type KindFilter = 'all' | DocumentKind

/**
 * Sem busca: os documentos do mês (pela data do documento). Com busca: procura em todos os
 * meses, no nome e na descrição da movimentação ligada. O tipo filtra nos dois casos.
 * Ordem: data mais recente primeiro, depois o envio mais recente.
 */
export function filterDocuments(
  documents: readonly FinanceDocument[],
  opts: {
    month: YearMonth
    kind: KindFilter
    search: string
    transactionLabel: (id: string) => string | undefined
  },
): FinanceDocument[] {
  const words = normalizeSearch(opts.search).split(/\s+/).filter(Boolean)
  return documents
    .filter((d) => opts.kind === 'all' || d.kind === opts.kind)
    .filter((d) => {
      if (words.length === 0) return yearMonthOf(d.documentOn) === opts.month
      const haystack = normalizeSearch(
        `${d.name} ${d.transactionId ? (opts.transactionLabel(d.transactionId) ?? '') : ''}`,
      )
      return words.every((w) => haystack.includes(w))
    })
    .sort(
      (a, b) => b.documentOn.localeCompare(a.documentOn) || b.createdAt.localeCompare(a.createdAt),
    )
}

export const totalBytes = (documents: readonly FinanceDocument[]) =>
  documents.reduce((sum, d) => sum + d.size, 0)
