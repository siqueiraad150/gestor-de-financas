/**
 * Dinheiro em CENTAVOS INTEIROS (CLAUDE.md §5.1: dinheiro não é float).
 *
 * - Todo valor monetário do domínio é `Cents`: inteiro seguro, nunca fração.
 * - No banco: BIGINT em centavos. Limite prático: Number.MAX_SAFE_INTEGER centavos
 *   (≈ R$ 90 trilhões), muito acima de qualquer valor do produto.
 * - Nenhuma função aqui divide por 100 para exibir: a formatação monta a string decimal
 *   exata e entrega ao Intl, evitando erros de ponto flutuante.
 */

declare const centsBrand: unique symbol
export type Cents = number & { readonly [centsBrand]: true }

export class MoneyError extends Error {
  override name = 'MoneyError'
}

/** Converte um inteiro em `Cents`, rejeitando frações, NaN, Infinity e valores fora do intervalo seguro. */
export function toCents(value: number): Cents {
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError(`Valor em centavos inválido: ${value}`)
  }
  // Normaliza -0 para 0 para não exibir "-R$ 0,00".
  return (value === 0 ? 0 : value) as Cents
}

export const ZERO_CENTS = toCents(0)

/**
 * Maior valor aceito em um lançamento ou saldo inicial: R$ 100 bilhões.
 * Espelha as constraints do banco (migration 20261224130000_finance_core.sql).
 */
export const MAX_AMOUNT_CENTS = toCents(10_000_000_000_000)

export function addCents(a: Cents, b: Cents): Cents {
  return toCents(a + b)
}

export function subtractCents(a: Cents, b: Cents): Cents {
  return toCents(a - b)
}

export function negateCents(a: Cents): Cents {
  return toCents(-a)
}

export function absCents(a: Cents): Cents {
  return toCents(Math.abs(a))
}

/** Soma uma lista de valores. Lança erro se algum resultado parcial sair do intervalo seguro. */
export function sumCents(values: Iterable<Cents>): Cents {
  let total = 0
  for (const value of values) {
    total = toCents(total + value)
  }
  return toCents(total)
}

/**
 * Divide um total em `parts` parcelas inteiras cuja soma é EXATAMENTE o total.
 * Os centavos restantes vão para as primeiras parcelas.
 *
 * Ex.: R$ 100,00 em 3 → [33,34; 33,33; 33,33]. Soma = 100,00.
 * Atenção: o parcelamento do cartão NÃO usa esta função; segue create_installment_purchase
 * (banco), que põe todo o resto na 1ª parcela.
 */
export function splitCents(total: Cents, parts: number): Cents[] {
  if (!Number.isSafeInteger(parts) || parts < 1) {
    throw new MoneyError(`Número de parcelas inválido: ${parts}`)
  }
  const sign = total < 0 ? -1 : 1
  const abs = Math.abs(total)
  const base = Math.floor(abs / parts)
  const remainder = abs - base * parts
  return Array.from({ length: parts }, (_, i) => toCents(sign * (base + (i < remainder ? 1 : 0))))
}

// ---------------------------------------------------------------------------
// Formatação (exibição)
// ---------------------------------------------------------------------------

export interface FormatBRLOptions {
  /**
   * `auto` (padrão): "-R$ 10,00" para negativos.
   * `always`: "+R$ 10,00" / "-R$ 10,00" — útil em extratos.
   * `never`: sem sinal; usar quando o sinal já é comunicado de outra forma (coluna, ícone, rótulo).
   */
  signDisplay?: 'auto' | 'always' | 'never'
}

const formatters = new Map<string, Intl.NumberFormat>()

function getFormatter(signDisplay: NonNullable<FormatBRLOptions['signDisplay']>) {
  let formatter = formatters.get(signDisplay)
  if (!formatter) {
    formatter = new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      signDisplay: signDisplay === 'always' ? 'exceptZero' : signDisplay,
    })
    formatters.set(signDisplay, formatter)
  }
  return formatter
}

/** String decimal exata a partir de centavos: 123456 → "1234.56", -5 → "-0.05". */
export function centsToDecimalString(cents: Cents): `${number}` {
  const sign = cents < 0 ? '-' : ''
  const abs = String(Math.abs(cents)).padStart(3, '0')
  return `${sign}${abs.slice(0, -2)}.${abs.slice(-2)}` as `${number}`
}

/**
 * Formata centavos como moeda brasileira: 123456 → "R$ 1.234,56".
 * Observação: o Intl usa espaço não separável (U+00A0) entre "R$" e o número.
 */
export function formatBRL(cents: Cents, options: FormatBRLOptions = {}): string {
  const decimal = centsToDecimalString(cents)
  // Intl aceita string decimal e formata sem converter para float (ECMA-402, NumberFormat v3).
  return getFormatter(options.signDisplay ?? 'auto').format(decimal)
}

const inputFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/**
 * Valor para preencher um campo de edição: 123456 → "1.234,56", -5 → "-0,05".
 * Sem "R$"; o resultado é aceito de volta por `parseBRL`.
 */
export function formatCentsForInput(cents: Cents): string {
  return inputFormatter.format(centsToDecimalString(cents)).replace(/\u2212/g, '-')
}

// ---------------------------------------------------------------------------
// Leitura de valores digitados (entrada do usuário)
// ---------------------------------------------------------------------------

export type ParseBRLError = 'empty' | 'invalid' | 'too_many_decimals' | 'negative' | 'too_large'

export type ParseBRLResult = { ok: true; value: Cents } | { ok: false; error: ParseBRLError }

export interface ParseBRLOptions {
  /** Permite valores negativos (ex.: ajustes). Padrão: false — o tipo do lançamento define o sinal. */
  allowNegative?: boolean
}

/** Mensagens prontas para exibir ao usuário. */
export const parseBRLErrorMessages: Record<ParseBRLError, string> = {
  empty: 'Informe um valor.',
  invalid: 'Valor inválido. Use o formato 1.234,56.',
  too_many_decimals: 'Use no máximo duas casas decimais (centavos).',
  negative: 'Informe um valor positivo.',
  too_large: 'Valor acima do limite permitido.',
}

// Com separador de milhar: 1.234.567,89 · sem separador: 1234567,89 · decimal opcional com 1 ou 2 dígitos.
const GROUPED = /^\d{1,3}(?:\.\d{3})+(?:,(\d+))?$/
const PLAIN = /^\d+(?:,(\d+))?$/

/**
 * Converte texto digitado no padrão brasileiro em centavos.
 *
 * Aceita: "1.234,56", "1234,56", "1234", "0,5" (50 centavos), "R$ 12,30", "-10,00" (se permitido).
 * Rejeita: "12.5" e "1,234.56" (padrão americano/ambíguo), mais de 2 casas decimais
 * (não arredonda silenciosamente), letras e símbolos.
 */
export function parseBRL(input: string, options: ParseBRLOptions = {}): ParseBRLResult {
  let text = input.replace(/[\s\u00a0]/g, '').replace(/^R\$/i, '')
  if (text === '') return { ok: false, error: 'empty' }

  let negative = false
  if (text.startsWith('-')) {
    negative = true
    text = text.slice(1)
    // Aceita também "-R$ 10,00"
    text = text.replace(/^R\$/i, '')
  }

  const match = GROUPED.exec(text) ?? PLAIN.exec(text)
  if (!match) return { ok: false, error: 'invalid' }

  const fraction = match[1] ?? ''
  if (fraction.length > 2) return { ok: false, error: 'too_many_decimals' }

  const integerDigits = text.split(',')[0].replaceAll('.', '')
  const digits = (integerDigits + fraction.padEnd(2, '0')).replace(/^0+(?=\d)/, '')

  // Mais de 16 dígitos não cabe com segurança em um Number inteiro.
  if (digits.length > 16) return { ok: false, error: 'too_large' }
  const cents = Number(digits)
  if (!Number.isSafeInteger(cents)) return { ok: false, error: 'too_large' }
  if (negative && cents !== 0 && !options.allowNegative) return { ok: false, error: 'negative' }

  return { ok: true, value: toCents(negative ? -cents : cents) }
}
