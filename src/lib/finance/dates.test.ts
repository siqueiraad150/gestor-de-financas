import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  addYearMonths,
  compareIsoDates,
  DateError,
  daysBetween,
  dueStatusLabels,
  formatDateBR,
  getDueStatus,
  formatYearMonthBR,
  isIsoDate,
  isoDateInTimeZone,
  isPastDue,
  isWithin,
  monthRange,
  parseDateBR,
  formatDayHeaderBR,
  hourInTimeZone,
  todayInTimeZone,
  toIsoDate,
  toYearMonth,
  yearMonthOf,
} from './dates'

const d = toIsoDate
const ym = toYearMonth

describe('validação', () => {
  it('aceita datas existentes, inclusive 29/02 em ano bissexto', () => {
    expect(isIsoDate('2026-12-23')).toBe(true)
    expect(isIsoDate('2028-02-29')).toBe(true)
  })

  it.each(['2026-02-29', '2026-02-30', '2026-13-01', '2026-00-10', '2026-1-5', '23/12/2026', ''])(
    'rejeita "%s"',
    (value) => {
      expect(isIsoDate(value)).toBe(false)
      expect(() => toIsoDate(value)).toThrow(DateError)
    },
  )

  it('valida mês de competência', () => {
    expect(ym('2026-12')).toBe('2026-12')
    expect(() => ym('2026-13')).toThrow(DateError)
  })
})

describe('formato brasileiro', () => {
  it('formata sem deslocamento de fuso', () => {
    expect(formatDateBR(d('2026-01-01'))).toBe('01/01/2026')
    expect(formatDateBR(d('2026-12-31'))).toBe('31/12/2026')
  })

  it('lê datas digitadas', () => {
    expect(parseDateBR('23/12/2026')).toBe('2026-12-23')
    expect(parseDateBR(' 1/2/2026 ')).toBe('2026-02-01')
    expect(parseDateBR('31/02/2026')).toBeNull()
    expect(parseDateBR('2026-12-23')).toBeNull()
    expect(parseDateBR('23/12/26')).toBeNull()
  })

  it('formata mês de competência por extenso', () => {
    expect(formatYearMonthBR(ym('2026-12'))).toBe('dezembro de 2026')
    expect(formatYearMonthBR(ym('2027-03'))).toBe('março de 2027')
  })
})

describe('"hoje" depende do fuso', () => {
  // 23/12/2026 às 02:30 UTC = 22/12/2026 às 23:30 em São Paulo (UTC-3)
  const instant = new Date('2026-12-23T02:30:00Z')

  it('em São Paulo ainda é dia 22', () => {
    expect(isoDateInTimeZone(instant, 'America/Sao_Paulo')).toBe('2026-12-22')
    expect(todayInTimeZone('America/Sao_Paulo', instant)).toBe('2026-12-22')
  })

  it('em UTC já é dia 23 (por isso nunca usar toISOString para "hoje")', () => {
    expect(isoDateInTimeZone(instant, 'UTC')).toBe('2026-12-23')
    expect(instant.toISOString().slice(0, 10)).toBe('2026-12-23')
  })

  it('Rio Branco (UTC-5) e Fernando de Noronha (UTC-2) também são respeitados', () => {
    const lateNight = new Date('2026-06-15T03:30:00Z')
    expect(isoDateInTimeZone(lateNight, 'America/Rio_Branco')).toBe('2026-06-14')
    expect(isoDateInTimeZone(lateNight, 'America/Noronha')).toBe('2026-06-15')
  })

  it('usa São Paulo como padrão', () => {
    expect(isoDateInTimeZone(instant)).toBe('2026-12-22')
  })
})

describe('aritmética de datas', () => {
  it('soma dias atravessando mês e ano', () => {
    expect(addDays(d('2026-12-31'), 1)).toBe('2027-01-01')
    expect(addDays(d('2026-03-01'), -1)).toBe('2026-02-28')
    expect(addDays(d('2028-02-28'), 1)).toBe('2028-02-29')
  })

  it('soma meses ajustando para o último dia quando necessário', () => {
    expect(addMonths(d('2026-01-31'), 1)).toBe('2026-02-28')
    expect(addMonths(d('2028-01-31'), 1)).toBe('2028-02-29')
    expect(addMonths(d('2026-01-15'), 1)).toBe('2026-02-15')
    expect(addMonths(d('2026-11-30'), 3)).toBe('2027-02-28')
    expect(addMonths(d('2026-03-31'), -1)).toBe('2026-02-28')
    expect(addMonths(d('2026-01-10'), -13)).toBe('2024-12-10')
  })

  it('recorrência calculada a partir da data original preserva o dia 31', () => {
    const start = d('2026-01-31')
    const series = [0, 1, 2, 3].map((n) => addMonths(start, n))
    expect(series).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
  })

  it('rejeita quantidade fracionária de meses', () => {
    expect(() => addMonths(d('2026-01-01'), 1.5)).toThrow(DateError)
  })

  it('compara e calcula diferença em dias', () => {
    const dates = [d('2026-12-23'), d('2026-01-05'), d('2026-06-30')]
    expect([...dates].sort(compareIsoDates)).toEqual(['2026-01-05', '2026-06-30', '2026-12-23'])
    expect(daysBetween(d('2026-12-23'), d('2027-01-02'))).toBe(10)
    expect(daysBetween(d('2026-03-01'), d('2026-02-01'))).toBe(-28)
  })
})

describe('vencimento', () => {
  const today = d('2026-12-23')

  it('vence hoje: ainda não está vencido', () => {
    expect(isPastDue(d('2026-12-23'), today)).toBe(false)
  })

  it('venceu ontem: está vencido', () => {
    expect(isPastDue(d('2026-12-22'), today)).toBe(true)
  })

  it('vence amanhã: não está vencido', () => {
    expect(isPastDue(d('2026-12-24'), today)).toBe(false)
  })
})

describe('situação do vencimento (pendentes)', () => {
  const today = d('2026-12-23')

  it('no dia do vencimento: "Vence hoje"', () => {
    const status = getDueStatus(d('2026-12-23'), today)
    expect(status).toBe('due_today')
    expect(dueStatusLabels[status]).toBe('Vence hoje')
  })

  it('no dia seguinte ao vencimento: "Vencida"', () => {
    const status = getDueStatus(d('2026-12-22'), today)
    expect(status).toBe('overdue')
    expect(dueStatusLabels[status]).toBe('Vencida')
  })

  it('vencimento futuro: "A vencer"', () => {
    const status = getDueStatus(d('2026-12-24'), today)
    expect(status).toBe('upcoming')
    expect(dueStatusLabels[status]).toBe('A vencer')
  })

  it('a virada do dia segue o fuso: 23h30 em São Paulo ainda é "Vence hoje"', () => {
    const lateNight = new Date('2026-12-24T02:30:00Z') // 23/12 às 23h30 em São Paulo
    expect(getDueStatus(d('2026-12-23'), todayInTimeZone('America/Sao_Paulo', lateNight))).toBe(
      'due_today',
    )
  })
})

describe('competência mensal', () => {
  it('extrai o mês de uma data', () => {
    expect(yearMonthOf(d('2026-12-23'))).toBe('2026-12')
  })

  it('navega entre meses', () => {
    expect(addYearMonths(ym('2026-12'), 1)).toBe('2027-01')
    expect(addYearMonths(ym('2026-01'), -1)).toBe('2025-12')
  })

  it('retorna o intervalo inclusivo do mês', () => {
    expect(monthRange(ym('2026-02'))).toEqual({ start: '2026-02-01', end: '2026-02-28' })
    expect(monthRange(ym('2028-02'))).toEqual({ start: '2028-02-01', end: '2028-02-29' })
    expect(monthRange(ym('2026-12'))).toEqual({ start: '2026-12-01', end: '2026-12-31' })
  })

  it('verifica se a data está no período, incluindo as bordas', () => {
    const range = monthRange(ym('2026-12'))
    expect(isWithin(d('2026-12-01'), range)).toBe(true)
    expect(isWithin(d('2026-12-31'), range)).toBe(true)
    expect(isWithin(d('2027-01-01'), range)).toBe(false)
    expect(isWithin(d('2026-11-30'), range)).toBe(false)
  })
})

describe('hourInTimeZone', () => {
  it('converte o instante para a hora local do fuso', () => {
    // 02:30 UTC = 23:30 do dia anterior em São Paulo (UTC-3)
    expect(hourInTimeZone(new Date('2026-12-24T02:30:00Z'), 'America/Sao_Paulo')).toBe(23)
    expect(hourInTimeZone(new Date('2026-12-24T12:00:00Z'), 'America/Sao_Paulo')).toBe(9)
    expect(hourInTimeZone(new Date('2026-12-24T00:15:00Z'), 'UTC')).toBe(0)
  })
})

describe('formatDayHeaderBR', () => {
  it('dia da semana, dia e mês por extenso, sem depender do fuso da máquina', () => {
    expect(formatDayHeaderBR(toIsoDate('2026-12-24'))).toBe('quinta-feira, 24 de dezembro')
    expect(formatDayHeaderBR(toIsoDate('2027-01-01'))).toBe('sexta-feira, 1 de janeiro')
  })
})
