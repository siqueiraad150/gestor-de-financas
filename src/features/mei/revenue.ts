import { addCents, sumCents, toCents, ZERO_CENTS, type Cents } from '@/lib/finance/money'
import { toIsoDate, type IsoDate } from '@/lib/finance/dates'
import type { RevenueKind } from '@/features/transactions/types'
import { isRevenue, REVENUE_KINDS } from '@/features/mei/labels'
import type { FiscalParameter, RevenueTotalRow } from '@/features/mei/types'

/** Valor vigente do parâmetro numa data: o de valid_from mais recente até a data. */
export function parameterOn(
  params: readonly FiscalParameter[],
  key: string,
  on: IsoDate,
): FiscalParameter | null {
  return (
    params
      .filter((p) => p.key === key && p.validFrom <= on)
      .sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0] ?? null
  )
}

export interface MonthRevenue {
  /** 1–12 */
  month: number
  byKind: Record<'commerce' | 'industry' | 'services', { withDoc: Cents; withoutDoc: Cents }>
  /** Faturamento (receita bruta) do mês: comércio + indústria + serviços. */
  revenue: Cents
  /** Recebido que não é faturamento (dinheiro próprio, empréstimo, estorno recebido, outra). */
  nonRevenue: Cents
  /** Recebido sem classificação: fora do faturamento até ser classificado. */
  unclassified: Cents
  unclassifiedCount: number
}

export interface YearRevenue {
  year: number
  months: MonthRevenue[]
  revenue: Cents
  byKind: Record<'commerce' | 'industry' | 'services', Cents>
  nonRevenue: Cents
  unclassified: Cents
  unclassifiedCount: number
}

const emptyKinds = () => ({
  commerce: { withDoc: ZERO_CENTS, withoutDoc: ZERO_CENTS },
  industry: { withDoc: ZERO_CENTS, withoutDoc: ZERO_CENTS },
  services: { withDoc: ZERO_CENTS, withoutDoc: ZERO_CENTS },
})

/**
 * Faturamento do ano pela data do RECEBIMENTO (pagos; pendentes e cancelados já vêm de fora).
 * Regra: só comércio, indústria e serviços contam; o resto é separado, nada é presumido.
 */
export function buildYearRevenue(rows: readonly RevenueTotalRow[], year: number): YearRevenue {
  const months: MonthRevenue[] = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    byKind: emptyKinds(),
    revenue: ZERO_CENTS,
    nonRevenue: ZERO_CENTS,
    unclassified: ZERO_CENTS,
    unclassifiedCount: 0,
  }))
  for (const r of rows) {
    if (Number(r.month.slice(0, 4)) !== year) continue
    const m = months[Number(r.month.slice(5, 7)) - 1]
    const kind = r.revenueKind
    if (kind && isRevenue(kind)) {
      const k = kind as 'commerce' | 'industry' | 'services'
      const slot = r.withDocument ? 'withDoc' : 'withoutDoc'
      m.byKind[k][slot] = addCents(m.byKind[k][slot], r.total)
      m.revenue = addCents(m.revenue, r.total)
    } else if (kind) {
      m.nonRevenue = addCents(m.nonRevenue, r.total)
    } else {
      m.unclassified = addCents(m.unclassified, r.total)
      m.unclassifiedCount += r.count
    }
  }
  const kindTotal = (k: 'commerce' | 'industry' | 'services') =>
    sumCents(months.map((m) => addCents(m.byKind[k].withDoc, m.byKind[k].withoutDoc)))
  return {
    year,
    months,
    revenue: sumCents(months.map((m) => m.revenue)),
    byKind: {
      commerce: kindTotal('commerce'),
      industry: kindTotal('industry'),
      services: kindTotal('services'),
    },
    nonRevenue: sumCents(months.map((m) => m.nonRevenue)),
    unclassified: sumCents(months.map((m) => m.unclassified)),
    unclassifiedCount: months.reduce((n, m) => n + m.unclassifiedCount, 0),
  }
}

export type LimitLevel = 'ok' | 'attention' | 'over'
export const limitLevelLabels: Record<LimitLevel, string> = {
  ok: 'Dentro do limite',
  attention: 'Perto do limite',
  over: 'Acima do limite',
}

/** Situação frente ao teto: até 80% ok; de 80% a 100% atenção; acima de 100% passou. */
export function limitStatus(revenue: Cents, limit: Cents) {
  const percent = limit > 0 ? Math.floor((revenue / limit) * 100) : 0
  const level: LimitLevel = revenue > limit ? 'over' : percent >= 80 ? 'attention' : 'ok'
  return { percent, level, remaining: toCents(Math.max(limit - revenue, 0)) }
}

/**
 * Estimativa do limite no ano de abertura: teto ÷ 12 × meses de atividade (fração de mês conta
 * como mês inteiro). É só uma referência — a regra aplicável deve ser confirmada com o contador.
 */
export function proportionalLimitEstimate(limit: Cents, openedOn: IsoDate | null, year: number) {
  if (!openedOn || Number(openedOn.slice(0, 4)) !== year) return null
  const months = 12 - Number(openedOn.slice(5, 7)) + 1
  return { months, limit: toCents(Math.round((limit * months) / 12)) }
}

/** Relatório Mensal das Receitas Brutas: três blocos, cada um com e sem documento fiscal. */
export function monthlyReport(month: MonthRevenue) {
  const sections = REVENUE_KINDS.map((kind) => {
    const k = kind as 'commerce' | 'industry' | 'services'
    const { withDoc, withoutDoc } = month.byKind[k]
    return { kind: kind as RevenueKind, withoutDoc, withDoc, total: addCents(withDoc, withoutDoc) }
  })
  return { sections, total: sumCents(sections.map((s) => s.total)) }
}

export const yearRange = (year: number) => ({
  start: toIsoDate(`${year}-01-01`),
  end: toIsoDate(`${year}-12-31`),
})
