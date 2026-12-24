/**
 * Datas do domínio financeiro.
 *
 * POLÍTICA (CLAUDE.md §8: datas devem respeitar timezone e regras de competência/vencimento):
 *
 * 1. Datas de calendário — competência, vencimento, pagamento, ocorrência — são `IsoDate`
 *    ("AAAA-MM-DD"), SEM horário e SEM fuso. No banco: coluna `date`.
 *    Motivo: "vence em 10/01" é o mesmo dia para qualquer fuso; converter para instante
 *    (Date/timestamptz) desloca o dia (ex.: meia-noite UTC = 21h do dia anterior em São Paulo).
 *
 * 2. Instantes — criado_em, atualizado_em, trilha de auditoria — são `timestamptz` no banco
 *    e `Date` no código.
 *
 * 3. "Hoje" depende do fuso do usuário/workspace. Padrão: America/Sao_Paulo.
 *    Sempre calcule com `todayInTimeZone`, nunca com `new Date().toISOString().slice(0, 10)` (UTC).
 *
 * 4. Competência mensal é `YearMonth` ("AAAA-MM").
 *
 * Toda aritmética aqui é feita sobre ano/mês/dia em UTC, onde não existe horário de verão.
 * A API Temporal ainda não está disponível em todos os navegadores, por isso não é usada.
 */

declare const isoDateBrand: unique symbol
declare const yearMonthBrand: unique symbol

/** Data de calendário "AAAA-MM-DD". */
export type IsoDate = string & { readonly [isoDateBrand]: true }
/** Mês de competência "AAAA-MM". */
export type YearMonth = string & { readonly [yearMonthBrand]: true }

export const DEFAULT_TIME_ZONE = 'America/Sao_Paulo'

export class DateError extends Error {
  override name = 'DateError'
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const YEAR_MONTH = /^(\d{4})-(\d{2})$/
const BR_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/

const pad2 = (n: number) => String(n).padStart(2, '0')
const pad4 = (n: number) => String(n).padStart(4, '0')

export function daysInMonth(year: number, month: number): number {
  // Dia 0 do mês seguinte = último dia do mês.
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function isValidYmd(year: number, month: number, day: number): boolean {
  return (
    year >= 1900 &&
    year <= 9999 &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(year, month)
  )
}

function fromYmd(year: number, month: number, day: number): IsoDate {
  return `${pad4(year)}-${pad2(month)}-${pad2(day)}` as IsoDate
}

function toYmd(date: IsoDate): [number, number, number] {
  const [, y, m, d] = ISO_DATE.exec(date)!
  return [Number(y), Number(m), Number(d)]
}

// ---------------------------------------------------------------------------
// Validação e conversão
// ---------------------------------------------------------------------------

export function isIsoDate(value: string): value is IsoDate {
  const match = ISO_DATE.exec(value)
  return !!match && isValidYmd(Number(match[1]), Number(match[2]), Number(match[3]))
}

/** Valida "AAAA-MM-DD" (inclusive dia existente: 2026-02-30 é inválido). */
export function toIsoDate(value: string): IsoDate {
  if (!isIsoDate(value)) throw new DateError(`Data inválida: ${value}`)
  return value
}

export function toYearMonth(value: string): YearMonth {
  const match = YEAR_MONTH.exec(value)
  if (!match || !isValidYmd(Number(match[1]), Number(match[2]), 1)) {
    throw new DateError(`Mês inválido: ${value}`)
  }
  return value as YearMonth
}

/** Converte data digitada "DD/MM/AAAA" (aceita "1/2/2026"). Retorna null se inválida. */
export function parseDateBR(input: string): IsoDate | null {
  const match = BR_DATE.exec(input.trim())
  if (!match) return null
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])]
  return isValidYmd(year, month, day) ? fromYmd(year, month, day) : null
}

/** "2026-12-23" → "23/12/2026" (sem passar por Date, sem risco de fuso). */
export function formatDateBR(date: IsoDate): string {
  const [y, m, d] = toYmd(date)
  return `${pad2(d)}/${pad2(m)}/${pad4(y)}`
}

const monthLabelFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/** "2026-12" → "dezembro de 2026". */
export function formatYearMonthBR(yearMonth: YearMonth): string {
  const [, y, m] = YEAR_MONTH.exec(yearMonth)!
  return monthLabelFormatter.format(new Date(Date.UTC(Number(y), Number(m) - 1, 1)))
}

// ---------------------------------------------------------------------------
// "Hoje" com fuso
// ---------------------------------------------------------------------------

const dayFormatters = new Map<string, Intl.DateTimeFormat>()

/** Data de calendário de um instante em um fuso. Ex.: 2026-12-23T02:30Z em São Paulo → "2026-12-22". */
export function isoDateInTimeZone(instant: Date, timeZone: string = DEFAULT_TIME_ZONE): IsoDate {
  let formatter = dayFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    dayFormatters.set(timeZone, formatter)
  }
  const parts = Object.fromEntries(formatter.formatToParts(instant).map((p) => [p.type, p.value]))
  return fromYmd(Number(parts.year), Number(parts.month), Number(parts.day))
}

export function todayInTimeZone(
  timeZone: string = DEFAULT_TIME_ZONE,
  now: Date = new Date(),
): IsoDate {
  return isoDateInTimeZone(now, timeZone)
}

const dayHeaderFormatter = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

/** Cabeçalho de dia em listas: 2026-12-24 → "quinta-feira, 24 de dezembro". */
export function formatDayHeaderBR(date: IsoDate): string {
  const [y, m, d] = toYmd(date)
  return dayHeaderFormatter.format(new Date(Date.UTC(y, m - 1, d)))
}

const hourFormatters = new Map<string, Intl.DateTimeFormat>()

/** Hora local (0–23) de um instante no fuso informado. */
export function hourInTimeZone(instant: Date, timeZone: string = DEFAULT_TIME_ZONE): number {
  let formatter = hourFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' })
    hourFormatters.set(timeZone, formatter)
  }
  return Number(formatter.formatToParts(instant).find((p) => p.type === 'hour')?.value ?? 0)
}

// ---------------------------------------------------------------------------
// Aritmética e comparação
// ---------------------------------------------------------------------------

export function addDays(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = toYmd(date)
  const result = new Date(Date.UTC(y, m - 1, d + days))
  return fromYmd(result.getUTCFullYear(), result.getUTCMonth() + 1, result.getUTCDate())
}

/**
 * Soma meses mantendo o dia; se o dia não existir no mês de destino, usa o último dia.
 * Ex.: 31/01 + 1 mês → 28/02 (ou 29/02 em ano bissexto). Uso: vencimentos e recorrências.
 *
 * Para recorrências, calcule SEMPRE a partir da data original (addMonths(inicio, n)),
 * não encadeando (31/01 → 28/02 → 28/03 perderia o dia 31).
 */
export function addMonths(date: IsoDate, months: number): IsoDate {
  if (!Number.isInteger(months)) throw new DateError(`Quantidade de meses inválida: ${months}`)
  const [y, m, d] = toYmd(date)
  const monthIndex = y * 12 + (m - 1) + months
  const year = Math.floor(monthIndex / 12)
  const month = (monthIndex % 12) + 1
  return fromYmd(year, month, Math.min(d, daysInMonth(year, month)))
}

/** Negativo se a < b, 0 se iguais, positivo se a > b. Serve para Array.sort. */
export function compareIsoDates(a: IsoDate, b: IsoDate): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** Diferença em dias de calendário (b - a). */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  const [ay, am, ad] = toYmd(a)
  const [by, bm, bd] = toYmd(b)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

/**
 * Vencido = data de vencimento ANTERIOR a hoje. No próprio dia do vencimento ainda não está vencido.
 * Esta função só compara datas; quem chama decide se o lançamento está pendente
 * (lançamento pago/cancelado não é "vencido").
 */
export function isPastDue(dueDate: IsoDate, today: IsoDate): boolean {
  return dueDate < today
}

/**
 * Situação do vencimento de um lançamento PENDENTE (regra confirmada em 2026-12-23):
 * - `overdue`   → "Vencida": vencimento anterior a hoje (a partir do dia seguinte ao vencimento).
 * - `due_today` → "Vence hoje": vencimento é hoje.
 * - `upcoming`  → "A vencer": vencimento futuro.
 *
 * Não se aplica a lançamentos pagos/recebidos ou cancelados: quem chama deve verificar o status antes.
 */
export type DueStatus = 'overdue' | 'due_today' | 'upcoming'

export function getDueStatus(dueDate: IsoDate, today: IsoDate): DueStatus {
  if (dueDate < today) return 'overdue'
  if (dueDate === today) return 'due_today'
  return 'upcoming'
}

export const dueStatusLabels: Record<DueStatus, string> = {
  overdue: 'Vencida',
  due_today: 'Vence hoje',
  upcoming: 'A vencer',
}

// ---------------------------------------------------------------------------
// Competência mensal
// ---------------------------------------------------------------------------

export function yearMonthOf(date: IsoDate): YearMonth {
  return date.slice(0, 7) as YearMonth
}

export function addYearMonths(yearMonth: YearMonth, months: number): YearMonth {
  return yearMonthOf(addMonths(`${yearMonth}-01` as IsoDate, months))
}

/** Primeiro e último dia do mês, inclusivos: "2026-02" → 2026-02-01 a 2026-02-28. */
export function monthRange(yearMonth: YearMonth): { start: IsoDate; end: IsoDate } {
  const [, y, m] = YEAR_MONTH.exec(yearMonth)!
  const year = Number(y)
  const month = Number(m)
  return { start: fromYmd(year, month, 1), end: fromYmd(year, month, daysInMonth(year, month)) }
}

export function isWithin(date: IsoDate, range: { start: IsoDate; end: IsoDate }): boolean {
  return date >= range.start && date <= range.end
}
