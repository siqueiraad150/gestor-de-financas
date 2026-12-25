import { addCents, ZERO_CENTS, type Cents } from '@/lib/finance/money'
import { addDays, addMonths, daysInMonth, toIsoDate, type IsoDate } from '@/lib/finance/dates'
import type { Recurrence, RecurrenceRule } from '@/features/recurrences/types'

/**
 * Antecedência da geração (regra aprovada em 2026-12-25): o banco cria as ocorrências que
 * vencem até hoje + 31 dias. Mesmo valor de generate_recurring_transactions.
 */
export const GENERATION_WINDOW_DAYS = 31

const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

const pad2 = (n: number) => String(n).padStart(2, '0')

/**
 * Datas de vencimento entre `from` e `until` (inclusive), limitadas a `end`.
 * Espelha private.recurrence_dates: dia inexistente no mês (31 em abril, 30 em fevereiro)
 * vira o último dia do mês. Ex.: dia 31 → 31/01, 28/02 (29/02 em ano bissexto), 31/03.
 */
export function recurrenceDates(
  rule: RecurrenceRule,
  from: IsoDate,
  until: IsoDate,
  end: IsoDate | null = null,
): IsoDate[] {
  const dates: IsoDate[] = []
  let year = Number(from.slice(0, 4))
  let month = Number(from.slice(5, 7))
  const last = until.slice(0, 7)
  while (`${year}-${pad2(month)}` <= last) {
    if (rule.frequency === 'monthly' || month === rule.monthOfYear) {
      const day = Math.min(rule.dayOfMonth, daysInMonth(year, month))
      const date = toIsoDate(`${year}-${pad2(month)}-${pad2(day)}`)
      if (date >= from && date <= until && (end === null || date <= end)) dates.push(date)
    }
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
  return dates
}

export type RecurrenceState =
  | { kind: 'active' }
  | { kind: 'paused' }
  | { kind: 'ended' }
  /** Passou da data final: não há mais vencimentos. */
  | { kind: 'finished' }

export function recurrenceState(r: Recurrence, today: IsoDate): RecurrenceState {
  if (r.endedAt) return { kind: 'ended' }
  if (r.endOn && nextDueDate(r, today) === null) return { kind: 'finished' }
  if (r.pausedAt) return { kind: 'paused' }
  return { kind: 'active' }
}

/** Próximo vencimento a partir de hoje (inclusive), respeitando início e fim. Null = não há. */
export function nextDueDate(
  r: Pick<Recurrence, 'frequency' | 'dayOfMonth' | 'monthOfYear' | 'startOn' | 'endOn'>,
  today: IsoDate,
): IsoDate | null {
  const from = r.startOn > today ? r.startOn : today
  // 13 meses cobrem qualquer agenda anual.
  return recurrenceDates(r, from, addMonths(from, 13), r.endOn)[0] ?? null
}

/** Primeira data em que o lançamento aparece como pendente (antecedência de 31 dias). */
export function appearsOn(dueDate: IsoDate, today: IsoDate): IsoDate {
  const date = addDays(dueDate, -GENERATION_WINDOW_DAYS)
  return date < today ? today : date
}

/** "Todo dia 10", "Todo dia 31 (ou o último dia do mês)", "Todo ano em 20 de janeiro". */
export function describeRule(rule: RecurrenceRule): string {
  if (rule.frequency === 'yearly') {
    const month = MONTH_NAMES[(rule.monthOfYear ?? 1) - 1]
    return `Todo ano em ${rule.dayOfMonth} de ${month}`
  }
  return rule.dayOfMonth > 28
    ? `Todo dia ${rule.dayOfMonth} (ou o último dia do mês)`
    : `Todo dia ${rule.dayOfMonth}`
}

export function monthName(month: number): string {
  return MONTH_NAMES[month - 1]
}

/**
 * Compromissos fixos das recorrências ativas. Transferências ficam fora
 * (não são receita nem despesa). Anuais somam à parte, sem "dividir por 12".
 */
export function fixedCommitments(recurrences: Recurrence[], today: IsoDate) {
  const totals: Record<
    'monthlyIncome' | 'monthlyExpense' | 'yearlyIncome' | 'yearlyExpense',
    Cents
  > = {
    monthlyIncome: ZERO_CENTS,
    monthlyExpense: ZERO_CENTS,
    yearlyIncome: ZERO_CENTS,
    yearlyExpense: ZERO_CENTS,
  }
  for (const r of recurrences) {
    if (r.type === 'transfer' || recurrenceState(r, today).kind !== 'active') continue
    const key =
      r.frequency === 'monthly'
        ? r.type === 'income'
          ? 'monthlyIncome'
          : 'monthlyExpense'
        : r.type === 'income'
          ? 'yearlyIncome'
          : 'yearlyExpense'
    totals[key] = addCents(totals[key], r.amount)
  }
  return totals
}

/**
 * Agenda sugerida pelo "Repetir todo mês" do formulário de movimentação: mesmo dia do vencimento
 * (ou da data do lançamento), começando no mês seguinte. O lançamento atual não é duplicado.
 */
export function monthlyRuleFrom(anchor: IsoDate): { rule: RecurrenceRule; startOn: IsoDate } {
  return {
    rule: { frequency: 'monthly', dayOfMonth: Number(anchor.slice(8, 10)), monthOfYear: null },
    startOn: addMonths(anchor, 1),
  }
}
