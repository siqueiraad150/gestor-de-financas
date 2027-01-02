import { parseBRL, toCents, type Cents } from '@/lib/finance/money'
import { daysBetween, isIsoDate, parseDateBR, toIsoDate, type IsoDate } from '@/lib/finance/dates'
import type { Transaction } from '@/features/transactions/types'

/** Uma linha do extrato, já normalizada: valor positivo + direção. */
export interface StatementLine {
  /** Identificador estável da linha (evita importar duas vezes). */
  ref: string
  date: IsoDate
  amount: Cents
  direction: 'in' | 'out'
  description: string
}

export type ParseResult =
  { ok: true; lines: StatementLine[]; skipped: number } | { ok: false; message: string }

/**
 * Converte um decimal em texto para centavos sem passar por float.
 * Aceita "-123.45" (OFX) e "-1.234,56" (pt-BR). Mais de 2 casas decimais é rejeitado.
 */
export function decimalToCents(value: string): Cents | null {
  const t = value.trim().replace(/\s/g, '')
  if (/^[+-]?\d+(\.\d{1,2})?$/.test(t)) {
    const negative = t.startsWith('-')
    const [int, frac = ''] = t.replace(/^[+-]/, '').split('.')
    const cents = Number(int + frac.padEnd(2, '0'))
    return Number.isSafeInteger(cents) ? toCents(negative ? -cents : cents) : null
  }
  const parsed = parseBRL(t.replace(/^\+/, ''), { allowNegative: true })
  return parsed.ok ? parsed.value : null
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

// ------------------------------------------------------------------ OFX

function ofxDate(value: string): IsoDate | null {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(value.trim())
  if (!m) return null
  const iso = `${m[1]}-${m[2]}-${m[3]}`
  return isIsoDate(iso) ? toIsoDate(iso) : null
}

/** OFX 1.x (SGML, tags sem fechamento) e 2.x (XML). Lê só os lançamentos <STMTTRN>. */
export function parseOfx(text: string): ParseResult {
  const blocks = text.split(/<STMTTRN>/i).slice(1)
  if (blocks.length === 0) {
    return { ok: false, message: 'Não encontramos lançamentos neste arquivo OFX.' }
  }
  const lines: StatementLine[] = []
  let skipped = 0
  for (const raw of blocks) {
    const block = raw.split(/<\/STMTTRN>/i)[0]
    const tag = (name: string) => {
      const m = new RegExp(`<${name}>([^<\\r\\n]*)`, 'i').exec(block)
      return m ? m[1].trim() : ''
    }
    const date = ofxDate(tag('DTPOSTED'))
    const cents = decimalToCents(tag('TRNAMT'))
    const fitid = tag('FITID')
    if (!date || cents === null || cents === 0) {
      skipped++
      continue
    }
    const description = clean(tag('MEMO') || tag('NAME') || 'Lançamento do extrato')
    lines.push({
      ref: fitid ? `ofx:${fitid}` : `ofx:${date}:${cents}:${description}`,
      date,
      amount: toCents(Math.abs(cents)),
      direction: cents > 0 ? 'in' : 'out',
      description: description.slice(0, 120),
    })
  }
  return { ok: true, lines, skipped }
}

// ------------------------------------------------------------------ CSV

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') quoted = false
      else cur += c
    } else if (c === '"') quoted = true
    else if (c === sep) {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

function csvDate(value: string): IsoDate | null {
  const v = value.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(v) && isIsoDate(v.slice(0, 10))) return toIsoDate(v.slice(0, 10))
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(v)
  return br ? parseDateBR(`${br[1]}/${br[2]}/${br[3]}`) : null
}

/**
 * CSV de banco: detecta `;` ou `,`, acha no cabeçalho as colunas de data, descrição e valor
 * (ou entrada/saída separadas). Valores negativos (ou na coluna de saída) são saídas.
 */
export function parseCsv(text: string): ParseResult {
  const rows = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
  if (rows.length < 2) return { ok: false, message: 'O arquivo CSV está vazio.' }
  const sep = (rows[0].match(/;/g)?.length ?? 0) >= (rows[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const header = splitCsvLine(rows[0], sep).map(norm)
  const find = (...names: string[]) => header.findIndex((h) => names.some((n) => h.includes(n)))
  const dateCol = find('data')
  const descCol = find('descricao', 'historico', 'lancamento', 'memo', 'detalhe')
  const amountCol = find('valor', 'quantia', 'montante')
  const inCol = find('entrada', 'credito')
  const outCol = find('saida', 'debito')
  if (dateCol < 0 || (amountCol < 0 && inCol < 0 && outCol < 0)) {
    return {
      ok: false,
      message:
        'Não encontramos as colunas de data e valor. O cabeçalho precisa ter “Data” e “Valor” (ou “Entrada”/“Saída”).',
    }
  }
  const lines: StatementLine[] = []
  const seen = new Map<string, number>()
  let skipped = 0
  for (const row of rows.slice(1)) {
    const cells = splitCsvLine(row, sep)
    const date = csvDate(cells[dateCol] ?? '')
    let cents: Cents | null = null
    if (amountCol >= 0 && (cells[amountCol] ?? '') !== '') cents = decimalToCents(cells[amountCol])
    else {
      const inV = inCol >= 0 && cells[inCol] ? decimalToCents(cells[inCol]) : null
      const outV = outCol >= 0 && cells[outCol] ? decimalToCents(cells[outCol]) : null
      if (inV) cents = toCents(Math.abs(inV))
      else if (outV) cents = toCents(-Math.abs(outV))
    }
    if (!date || cents === null || cents === 0) {
      skipped++
      continue
    }
    const description = clean((descCol >= 0 ? cells[descCol] : '') || 'Lançamento do extrato')
    // Linhas idênticas no mesmo arquivo são lançamentos distintos: numera a ocorrência.
    const base = `csv:${date}:${cents}:${norm(description)}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    lines.push({
      ref: `${base}:${n}`.slice(0, 200),
      date,
      amount: toCents(Math.abs(cents)),
      direction: cents > 0 ? 'in' : 'out',
      description: description.slice(0, 120),
    })
  }
  return { ok: true, lines, skipped }
}

export function parseStatement(fileName: string, text: string): ParseResult {
  return /\.ofx$/i.test(fileName) || /<OFX>/i.test(text) ? parseOfx(text) : parseCsv(text)
}

// ------------------------------------------------------------------ conciliação

export type LineMatch =
  /** Essa linha já foi importada antes (mesmo identificador). */
  | { kind: 'imported' }
  /** Há uma pendência igual: marcar como paga em vez de criar outra. */
  | { kind: 'pending'; transaction: Transaction }
  /** Já existe lançamento pago parecido (lançado à mão): provável duplicado. */
  | { kind: 'possible_duplicate'; transaction: Transaction }
  | { kind: 'new' }

export const PENDING_WINDOW_DAYS = 5
export const DUPLICATE_WINDOW_DAYS = 2

const typeOf = (d: StatementLine['direction']) => (d === 'in' ? 'income' : 'expense')

/**
 * Para cada linha do extrato (da conta escolhida):
 * 1. mesmo identificador já gravado → já importada;
 * 2. pendência da conta com mesmo tipo e valor, vencimento a até 5 dias → conciliar (a mais
 *    próxima; cada pendência só serve a uma linha);
 * 3. lançamento pago, sem identificador de extrato, mesmo tipo e valor, a até 2 dias → provável
 *    duplicado (fica desmarcado por padrão);
 * 4. senão, nova.
 */
export function matchStatement(
  lines: readonly StatementLine[],
  accountTransactions: readonly Transaction[],
): LineMatch[] {
  const refs = new Set(accountTransactions.map((t) => t.importRef).filter(Boolean))
  const used = new Set<string>()
  const closest = (line: StatementLine, pool: Transaction[], dateOf: (t: Transaction) => IsoDate) =>
    pool
      .filter((t) => !used.has(t.id))
      .map((t) => ({ t, d: Math.abs(daysBetween(line.date, dateOf(t))) }))
      .sort((a, b) => a.d - b.d)[0]?.t

  return lines.map((line): LineMatch => {
    if (refs.has(line.ref)) return { kind: 'imported' }
    const sameKind = accountTransactions.filter(
      (t) =>
        t.type === typeOf(line.direction) &&
        t.amount === line.amount &&
        !t.reversalOf &&
        t.status !== 'canceled',
    )
    const pending = closest(
      line,
      sameKind.filter(
        (t) =>
          t.status === 'pending' &&
          Math.abs(daysBetween(line.date, t.dueOn ?? t.occurredOn)) <= PENDING_WINDOW_DAYS,
      ),
      (t) => t.dueOn ?? t.occurredOn,
    )
    if (pending) {
      used.add(pending.id)
      return { kind: 'pending', transaction: pending }
    }
    const dup = closest(
      line,
      sameKind.filter(
        (t) =>
          t.status === 'paid' &&
          !t.importRef &&
          Math.abs(daysBetween(line.date, t.paidOn ?? t.occurredOn)) <= DUPLICATE_WINDOW_DAYS,
      ),
      (t) => t.paidOn ?? t.occurredOn,
    )
    if (dup) {
      used.add(dup.id)
      return { kind: 'possible_duplicate', transaction: dup }
    }
    return { kind: 'new' }
  })
}
