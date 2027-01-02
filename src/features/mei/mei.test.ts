import { describe, expect, it } from 'vitest'
import { toCents, type Cents } from '@/lib/finance/money'
import { toIsoDate } from '@/lib/finance/dates'
import { formatTaxId, isValidCnpj, isValidCpf } from '@/features/mei/taxId'
import {
  buildYearRevenue,
  limitStatus,
  monthlyReport,
  parameterOn,
  proportionalLimitEstimate,
} from '@/features/mei/revenue'
import { dasDueOn, dasnDueOn, obligationState, yearSchedule } from '@/features/mei/obligations'
import { fiscalReportCsv } from '@/features/mei/fiscalReportCsv'
import { validateClientForm, validateFiscalNoteForm } from '@/features/mei/validation'
import type { FiscalParameter, Obligation, RevenueTotalRow } from '@/features/mei/types'
import type { RevenueKind } from '@/features/transactions/types'

const d = toIsoDate
const c = (n: number): Cents => toCents(n)

describe('CPF e CNPJ', () => {
  it('confere os dígitos verificadores', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true)
    expect(isValidCpf('529.982.247-24')).toBe(false)
    expect(isValidCpf('111.111.111-11')).toBe(false)
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true)
    expect(isValidCnpj('11.222.333/0001-80')).toBe(false)
    expect(isValidCnpj('00000000000000')).toBe(false)
  })
  it('formata pelo tamanho', () => {
    expect(formatTaxId('52998224725')).toBe('529.982.247-25')
    expect(formatTaxId('11222333000181')).toBe('11.222.333/0001-81')
  })
})

const params: FiscalParameter[] = [
  {
    key: 'mei_annual_revenue_limit',
    validFrom: d('2018-01-01'),
    value: 8100000,
    legalBasis: 'LC 123',
    sourceUrl: 'x',
    verifiedOn: d('2027-01-01'),
    notes: null,
  },
  {
    key: 'mei_annual_revenue_limit',
    validFrom: d('2027-01-01'),
    value: 11000000,
    legalBasis: 'LC 238',
    sourceUrl: 'x',
    verifiedOn: d('2027-01-01'),
    notes: null,
  },
  {
    key: 'mei_annual_revenue_limit',
    validFrom: d('2028-01-01'),
    value: 14000000,
    legalBasis: 'LC 238',
    sourceUrl: 'x',
    verifiedOn: d('2027-01-01'),
    notes: null,
  },
]

describe('parâmetros legais versionados', () => {
  it('usa o valor vigente na data', () => {
    expect(parameterOn(params, 'mei_annual_revenue_limit', d('2026-12-31'))?.value).toBe(8100000)
    expect(parameterOn(params, 'mei_annual_revenue_limit', d('2027-01-01'))?.value).toBe(11000000)
    expect(parameterOn(params, 'mei_annual_revenue_limit', d('2028-06-01'))?.value).toBe(14000000)
    expect(parameterOn(params, 'inexistente', d('2027-01-01'))).toBeNull()
  })
})

const row = (
  month: string,
  revenueKind: RevenueKind | null,
  total: number,
  withDocument = false,
  count = 1,
): RevenueTotalRow => ({ month: d(month), revenueKind, withDocument, total: c(total), count })

describe('faturamento do ano', () => {
  // Exemplo: jan/2027 — serviço R$ 1.000 com nota, serviço R$ 500 sem nota, venda R$ 200,
  // dinheiro próprio R$ 3.000 (não é faturamento) e um PIX de R$ 80 ainda sem classificação.
  const revenue = buildYearRevenue(
    [
      row('2027-01-01', 'services', 100000, true),
      row('2027-01-01', 'services', 50000),
      row('2027-01-01', 'commerce', 20000),
      row('2027-01-01', 'own_funds', 300000),
      row('2027-01-01', null, 8000, false, 1),
      row('2027-02-01', 'industry', 10000),
      row('2026-12-01', 'services', 999999), // outro ano: ignorado
    ],
    2027,
  )

  it('soma só comércio, indústria e serviços; separa o resto', () => {
    expect(revenue.months[0].revenue).toBe(170000)
    expect(revenue.months[0].nonRevenue).toBe(300000)
    expect(revenue.months[0].unclassified).toBe(8000)
    expect(revenue.unclassifiedCount).toBe(1)
    expect(revenue.revenue).toBe(180000)
    expect(revenue.byKind).toEqual({ commerce: 20000, industry: 10000, services: 150000 })
  })

  it('relatório mensal: três atividades, com e sem nota registrada', () => {
    const report = monthlyReport(revenue.months[0])
    expect(report.sections.map((s) => [s.kind, s.withoutDoc, s.withDoc, s.total])).toEqual([
      ['commerce', 20000, 0, 20000],
      ['industry', 0, 0, 0],
      ['services', 50000, 100000, 150000],
    ])
    expect(report.total).toBe(170000)
  })

  it('CSV mês a mês deixa claro que “sem nota registrada” não é dispensa', () => {
    const csv = fiscalReportCsv(revenue)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('Sem nota registrada no sistema')
    expect(csv).toContain('janeiro de 2027;Prestação de serviços;500,00;1000,00;1500,00')
    expect(csv).toContain('Total 2027;Faturamento (receita bruta);;;1800,00')
    expect(csv).not.toMatch(/dispensa/i)
  })
})

describe('limite anual', () => {
  const limit = c(11000000)
  it('até 80% está dentro; de 80% a 100% perto; acima passou', () => {
    expect(limitStatus(c(8799999), limit)).toMatchObject({ level: 'ok', percent: 79 })
    expect(limitStatus(c(8800000), limit)).toMatchObject({ level: 'attention', percent: 80 })
    expect(limitStatus(c(11000000), limit)).toMatchObject({ level: 'attention', remaining: 0 })
    expect(limitStatus(c(11000001), limit)).toMatchObject({ level: 'over' })
  })
  it('estimativa proporcional só no ano de abertura (mês iniciado conta inteiro)', () => {
    // Aberto em 15/10/2027: out, nov, dez = 3 meses → 110.000 × 3 ÷ 12 = 27.500
    expect(proportionalLimitEstimate(limit, d('2027-10-15'), 2027)).toEqual({
      months: 3,
      limit: 2750000,
    })
    expect(proportionalLimitEstimate(limit, d('2025-03-01'), 2027)).toBeNull()
    expect(proportionalLimitEstimate(limit, null, 2027)).toBeNull()
  })
})

describe('obrigações', () => {
  it('DAS vence no dia do parâmetro do mês seguinte; DASN em 31/05 do ano seguinte', () => {
    expect(dasDueOn(d('2027-01-01'), 20)).toBe('2027-02-20')
    expect(dasDueOn(d('2027-12-01'), 20)).toBe('2028-01-20')
    expect(dasnDueOn(2026, 531)).toBe('2027-05-31')
  })
  it('estado: feito, vencido (dia seguinte), vence hoje, em breve (7 dias), a vencer', () => {
    const today = d('2027-02-20')
    expect(obligationState(d('2027-02-20'), d('2027-02-18'), today)).toBe('done')
    expect(obligationState(d('2027-02-19'), null, today)).toBe('overdue')
    expect(obligationState(d('2027-02-20'), null, today)).toBe('due_today')
    expect(obligationState(d('2027-02-27'), null, today)).toBe('due_soon')
    expect(obligationState(d('2027-02-28'), null, today)).toBe('upcoming')
  })
  it('calendário: DAS até o mês atual e a DASN do ano anterior, com o que já foi feito', () => {
    const done: Obligation = {
      id: 'o1',
      kind: 'das',
      referenceOn: d('2027-01-01'),
      title: null,
      dueOn: d('2027-02-20'),
      doneOn: d('2027-02-10'),
      amount: c(7600),
      transactionId: null,
      notes: null,
      canceled: false,
    }
    const items = yearSchedule(
      2027,
      [done],
      d('2027-03-05'),
      { dasDueDay: 20, dasnMonthDay: 531 },
      null,
    )
    expect(items.map((i) => [i.kind, i.referenceOn, i.dueOn, i.state])).toEqual([
      ['das', '2027-01-01', '2027-02-20', 'done'],
      ['das', '2027-02-01', '2027-03-20', 'upcoming'],
      ['das', '2027-03-01', '2027-04-20', 'upcoming'],
      ['dasn_simei', '2026-01-01', '2027-05-31', 'upcoming'],
    ])
  })
  it('no ano de abertura começa no mês de abertura e não cobra DASN do ano anterior', () => {
    const items = yearSchedule(
      2027,
      [],
      d('2027-06-10'),
      { dasDueDay: 20, dasnMonthDay: 531 },
      d('2027-05-03'),
    )
    expect(items.map((i) => i.referenceOn)).toEqual(['2027-05-01', '2027-06-01'])
  })
})

describe('formulários do MEI', () => {
  it('cliente: CPF inválido é recusado; CNPJ válido passa', () => {
    const base = { name: 'Cliente', email: '', phone: '', notes: '' }
    expect(validateClientForm({ ...base, kind: 'person', document: '529.982.247-24' }).ok).toBe(
      false,
    )
    expect(
      validateClientForm({ ...base, kind: 'company', document: '11.222.333/0001-81' }).ok,
    ).toBe(true)
  })
  it('nota: exige número, data e valor positivo', () => {
    const v = {
      kind: 'nfse' as const,
      number: '',
      series: '',
      issuedOn: '2027-01-10',
      clientId: '',
      amount: '0',
      revenueKind: '' as const,
      description: '',
      verificationCode: '',
      transactionId: '',
      notes: '',
    }
    const result = validateFiscalNoteForm(v, null)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(['amount', 'number'])
    const ok = validateFiscalNoteForm({ ...v, number: '123', amount: '1.500,00' }, null)
    expect(ok.ok && ok.data.amount).toBe(150000)
  })
})
