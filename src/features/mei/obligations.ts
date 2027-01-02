import { addMonths, daysBetween, toIsoDate, type IsoDate } from '@/lib/finance/dates'
import type { Obligation } from '@/features/mei/types'

export type ObligationState = 'done' | 'overdue' | 'due_today' | 'due_soon' | 'upcoming'
export const obligationStateLabels: Record<ObligationState, string> = {
  done: 'Feito',
  overdue: 'Vencido',
  due_today: 'Vence hoje',
  due_soon: 'Vence em breve',
  upcoming: 'A vencer',
}

export function obligationState(
  dueOn: IsoDate,
  doneOn: IsoDate | null,
  today: IsoDate,
): ObligationState {
  if (doneOn) return 'done'
  const days = daysBetween(today, dueOn)
  if (days < 0) return 'overdue'
  if (days === 0) return 'due_today'
  if (days <= 7) return 'due_soon'
  return 'upcoming'
}

export interface ScheduledObligation {
  kind: 'das' | 'dasn_simei'
  referenceOn: IsoDate
  dueOn: IsoDate
  record: Obligation | null
  state: ObligationState
}

const pad = (n: number) => String(n).padStart(2, '0')

/** DAS da competência AAAA-MM: vence no dia `dueDay` do mês seguinte (parâmetro com fonte). */
export function dasDueOn(reference: IsoDate, dueDay: number): IsoDate {
  const next = addMonths(toIsoDate(`${reference.slice(0, 7)}-01`), 1)
  return toIsoDate(`${next.slice(0, 7)}-${pad(dueDay)}`)
}

/** DASN-SIMEI do ano X: vence em MM-DD (parâmetro 531 = 31/05) do ano X+1. */
export function dasnDueOn(year: number, monthDay: number): IsoDate {
  return toIsoDate(`${year + 1}-${pad(Math.floor(monthDay / 100))}-${pad(monthDay % 100)}`)
}

/**
 * Calendário do ano: DAS de cada competência do ano e a DASN-SIMEI do ano anterior (entregue
 * neste ano). Mostra só o que já começou (competência até o mês atual) — não há DAS de mês futuro.
 */
export function yearSchedule(
  year: number,
  records: readonly Obligation[],
  today: IsoDate,
  params: { dasDueDay: number; dasnMonthDay: number },
  openedOn: IsoDate | null,
): ScheduledObligation[] {
  const find = (kind: 'das' | 'dasn_simei', ref: IsoDate) =>
    records.find((r) => r.kind === kind && r.referenceOn === ref) ?? null
  const items: ScheduledObligation[] = []
  const firstMonth =
    openedOn && openedOn.slice(0, 4) === String(year) ? Number(openedOn.slice(5, 7)) : 1
  for (let m = firstMonth; m <= 12; m++) {
    const ref = toIsoDate(`${year}-${pad(m)}-01`)
    if (ref.slice(0, 7) > today.slice(0, 7)) break
    const dueOn = dasDueOn(ref, params.dasDueDay)
    const record = find('das', ref)
    items.push({
      kind: 'das',
      referenceOn: ref,
      dueOn,
      record,
      state: obligationState(dueOn, record?.doneOn ?? null, today),
    })
  }
  if (!openedOn || Number(openedOn.slice(0, 4)) <= year - 1) {
    const ref = toIsoDate(`${year - 1}-01-01`)
    const dueOn = dasnDueOn(year - 1, params.dasnMonthDay)
    const record = find('dasn_simei', ref)
    items.push({
      kind: 'dasn_simei',
      referenceOn: ref,
      dueOn,
      record,
      state: obligationState(dueOn, record?.doneOn ?? null, today),
    })
  }
  return items.sort((a, b) => a.dueOn.localeCompare(b.dueOn))
}
