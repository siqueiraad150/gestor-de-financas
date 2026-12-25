import { centsToDecimalString, type Cents } from '@/lib/finance/money'
import { formatDateBR, type IsoDate } from '@/lib/finance/dates'

/**
 * CSV no formato que o Excel em português abre direto: separador ";", vírgula decimal,
 * datas DD/MM/AAAA, quebras CRLF e BOM UTF-8 (para os acentos aparecerem certos).
 */
export type CsvCell = { kind: 'text'; value: string } | { kind: 'raw'; value: string }

/** Texto digitado pelo usuário: protegido contra virar fórmula no Excel (=, +, -, @, tab, CR). */
export const text = (value: string | null | undefined): CsvCell => ({
  kind: 'text',
  value: value ?? '',
})
/** Valor gerado pelo sistema (número, data): vai como está. */
export const raw = (value: string): CsvCell => ({ kind: 'raw', value })
export const money = (cents: Cents): CsvCell => raw(centsToDecimalString(cents).replace('.', ','))
export const date = (value: IsoDate | null): CsvCell => raw(value ? formatDateBR(value) : '')

const FORMULA_START = /^[=+\-@\t\r]/

function encode(cell: CsvCell): string {
  let value = cell.value
  if (cell.kind === 'text' && FORMULA_START.test(value)) value = `'${value}`
  return /[";\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

export function toCsv(header: readonly string[], rows: readonly CsvCell[][]): string {
  const lines = [header.map((h) => encode(text(h))), ...rows.map((r) => r.map(encode))]
  return '\uFEFF' + lines.map((l) => l.join(';')).join('\r\n') + '\r\n'
}

/** Baixa o conteúdo como arquivo no navegador. */
export function downloadCsv(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
