import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { toIsoDate, type IsoDate } from '@/lib/finance/dates'
import {
  appearsOn,
  describeRule,
  fixedCommitments,
  monthlyRuleFrom,
  nextDueDate,
  recurrenceDates,
  recurrenceState,
} from '@/features/recurrences/schedule'
import type { Recurrence } from '@/features/recurrences/types'

const d = (s: string) => toIsoDate(s)
const monthly = (dayOfMonth: number) => ({
  frequency: 'monthly' as const,
  dayOfMonth,
  monthOfYear: null,
})

function rec(overrides: Partial<Recurrence> = {}): Recurrence {
  return {
    id: 'r1',
    workspaceId: 'ws',
    type: 'expense',
    description: 'Aluguel',
    amount: toCents(150000),
    accountId: 'acc',
    destinationAccountId: null,
    categoryId: 'cat',
    frequency: 'monthly',
    dayOfMonth: 10,
    monthOfYear: null,
    startOn: d('2027-01-10'),
    endOn: null,
    notes: null,
    generateFrom: d('2027-01-10'),
    pausedAt: null,
    endedAt: null,
    createdAt: '2026-12-25T00:00:00Z',
    ...overrides,
  }
}

const TODAY: IsoDate = d('2026-12-25')

describe('recurrenceDates (mesma regra do banco)', () => {
  it('aluguel dia 10 desde 10/01/2027, hoje 25/12/2026: janela de 31 dias gera só 10/01', () => {
    expect(recurrenceDates(monthly(10), d('2027-01-10'), d('2027-01-25'))).toEqual(['2027-01-10'])
  })

  it('dia 31: 31/01, 28/02, 31/03 e 30/04', () => {
    expect(recurrenceDates(monthly(31), d('2027-01-01'), d('2027-04-30'))).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ])
  })

  it('ano bissexto: dia 31 em fevereiro de 2028 vira 29/02', () => {
    expect(recurrenceDates(monthly(31), d('2028-02-01'), d('2028-02-29'))).toEqual(['2028-02-29'])
  })

  it('anual em 20/01 (IPVA): uma vez por ano', () => {
    const rule = { frequency: 'yearly' as const, dayOfMonth: 20, monthOfYear: 1 }
    expect(recurrenceDates(rule, TODAY, d('2028-12-31'))).toEqual(['2027-01-20', '2028-01-20'])
  })

  it('encerrada em 15/03: nada de abril em diante', () => {
    expect(recurrenceDates(monthly(10), d('2027-01-01'), d('2027-06-30'), d('2027-03-15'))).toEqual(
      ['2027-01-10', '2027-02-10', '2027-03-10'],
    )
  })

  it('não gera datas antes do início (criada no dia 25 com vencimento no dia 10)', () => {
    expect(recurrenceDates(monthly(10), TODAY, d('2027-01-31'))).toEqual(['2027-01-10'])
  })
})

describe('próximo vencimento e situação', () => {
  it('próximo vencimento respeita o início', () => {
    expect(nextDueDate(rec(), TODAY)).toBe('2027-01-10')
    expect(nextDueDate(rec({ startOn: d('2026-01-01') }), TODAY)).toBe('2027-01-10')
    expect(nextDueDate(rec({ startOn: d('2026-01-01'), dayOfMonth: 28 }), TODAY)).toBe('2026-12-28')
  })

  it('anual: próximo vencimento pode estar a quase um ano', () => {
    const ipva = rec({ frequency: 'yearly', dayOfMonth: 20, monthOfYear: 1, startOn: TODAY })
    expect(nextDueDate(ipva, d('2027-01-21'))).toBe('2028-01-20')
  })

  it('situação: ativa, pausada, encerrada e concluída pela data final', () => {
    expect(recurrenceState(rec(), TODAY).kind).toBe('active')
    expect(recurrenceState(rec({ pausedAt: '2026-12-25T10:00:00Z' }), TODAY).kind).toBe('paused')
    expect(recurrenceState(rec({ endedAt: '2026-12-25T10:00:00Z' }), TODAY).kind).toBe('ended')
    const finished = rec({ startOn: d('2026-01-10'), endOn: d('2026-11-30') })
    expect(recurrenceState(finished, TODAY).kind).toBe('finished')
  })

  it('aparece como pendente 31 dias antes do vencimento (nunca antes de hoje)', () => {
    expect(appearsOn(d('2027-01-10'), TODAY)).toBe('2026-12-25')
    expect(appearsOn(d('2027-03-10'), TODAY)).toBe('2027-02-07')
  })
})

describe('textos e totais', () => {
  it('descreve a agenda', () => {
    expect(describeRule(monthly(10))).toBe('Todo dia 10')
    expect(describeRule(monthly(31))).toBe('Todo dia 31 (ou o último dia do mês)')
    expect(describeRule({ frequency: 'yearly', dayOfMonth: 20, monthOfYear: 1 })).toBe(
      'Todo ano em 20 de janeiro',
    )
  })

  it('compromissos fixos: só ativas; transferência fora; anuais à parte', () => {
    const list = [
      rec(),
      rec({ id: 'r2', type: 'income', amount: toCents(500000), dayOfMonth: 5 }),
      rec({ id: 'r3', type: 'transfer', amount: toCents(50000), categoryId: null }),
      rec({ id: 'r4', amount: toCents(9900), pausedAt: '2026-12-25T00:00:00Z' }),
      rec({ id: 'r5', amount: toCents(180000), frequency: 'yearly', monthOfYear: 1 }),
    ]
    expect(fixedCommitments(list, TODAY)).toEqual({
      monthlyIncome: 500000,
      monthlyExpense: 150000,
      yearlyIncome: 0,
      yearlyExpense: 180000,
    })
  })

  it('"Repetir todo mês": mesmo dia, a partir do mês seguinte', () => {
    expect(monthlyRuleFrom(d('2026-12-10'))).toEqual({
      rule: monthly(10),
      startOn: '2027-01-10',
    })
    // 31/01 → começa em 28/02, mas a regra guarda o dia 31 (março volta a ser 31).
    expect(monthlyRuleFrom(d('2027-01-31'))).toEqual({
      rule: monthly(31),
      startOn: '2027-02-28',
    })
  })
})
