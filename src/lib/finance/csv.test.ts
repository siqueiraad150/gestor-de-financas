import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { toIsoDate } from '@/lib/finance/dates'
import { date, money, raw, text, toCsv } from '@/lib/finance/csv'

describe('toCsv', () => {
  it('BOM, separador ;, CRLF, vírgula decimal e datas DD/MM/AAAA', () => {
    const csv = toCsv(['Data', 'Valor'], [[date(toIsoDate('2026-12-20')), money(toCents(-65000))]])
    expect(csv).toBe('\uFEFFData;Valor\r\n20/12/2026;-650,00\r\n')
  })
  it('aspas quando há ; ou aspas ou quebra de linha', () => {
    expect(toCsv(['A'], [[text('Pão; leite')], [text('Disse "oi"')], [text('a\nb')]])).toBe(
      '\uFEFFA\r\n"Pão; leite"\r\n"Disse ""oi"""\r\n"a\nb"\r\n',
    )
  })
  it('texto do usuário não vira fórmula; números gerados pelo sistema ficam como estão', () => {
    const csv = toCsv(
      ['A', 'B'],
      [
        [text('=HYPERLINK("x")'), raw('-1,00')],
        [text('-mercado'), text('@x')],
      ],
    )
    expect(csv).toContain(`"'=HYPERLINK(""x"")";-1,00`)
    expect(csv).toContain("'-mercado;'@x")
  })
  it('centavos e zero', () => {
    expect(toCsv(['V'], [[money(toCents(5))], [money(toCents(0))], [money(toCents(123456))]])).toBe(
      '\uFEFFV\r\n0,05\r\n0,00\r\n1234,56\r\n',
    )
  })
})
