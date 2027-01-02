import { describe, expect, it } from 'vitest'
import { toIsoDate } from '@/lib/finance/dates'
import {
  decimalToCents,
  matchStatement,
  parseCsv,
  parseOfx,
  parseStatement,
} from '@/features/imports/statement'
import { domainTx } from '@/test/domain'

const OFX_SGML = `OFXHEADER:100
DATA:OFXSGML
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20270105120000[-3:BRT]
<TRNAMT>1500.00
<FITID>A1
<MEMO>PIX RECEBIDO MARIA
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20270106
<TRNAMT>-89.9
<FITID>A2
<NAME>CONTA DE LUZ
</STMTTRN>
<STMTTRN>
<DTPOSTED>xx
<TRNAMT>10
</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`

describe('valores do extrato sem float', () => {
  it('aceita ponto (OFX) e padrão brasileiro', () => {
    expect(decimalToCents('1500.00')).toBe(150000)
    expect(decimalToCents('-89.9')).toBe(-8990)
    expect(decimalToCents('-1.234,56')).toBe(-123456)
    expect(decimalToCents('0,07')).toBe(7)
    expect(decimalToCents('1.5555')).toBeNull()
    expect(decimalToCents('abc')).toBeNull()
  })
})

describe('OFX', () => {
  it('lê data, valor, direção, identificador e descrição; ignora linha inválida', () => {
    const r = parseOfx(OFX_SGML)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.skipped).toBe(1)
    expect(r.lines).toEqual([
      {
        ref: 'ofx:A1',
        date: '2027-01-05',
        amount: 150000,
        direction: 'in',
        description: 'PIX RECEBIDO MARIA',
      },
      {
        ref: 'ofx:A2',
        date: '2027-01-06',
        amount: 8990,
        direction: 'out',
        description: 'CONTA DE LUZ',
      },
    ])
  })
  it('arquivo sem lançamentos', () => {
    expect(parseOfx('<OFX></OFX>').ok).toBe(false)
  })
})

describe('CSV', () => {
  it('coluna única de valor com ; e datas dd/mm/aaaa', () => {
    const r = parseCsv(
      '\uFEFFData;Descrição;Valor\n05/01/2027;Venda balcão;"1.200,00"\n06/01/2027;Aluguel;-800,00\n',
    )
    expect(r.ok && r.lines.map((l) => [l.date, l.direction, l.amount, l.description])).toEqual([
      ['2027-01-05', 'in', 120000, 'Venda balcão'],
      ['2027-01-06', 'out', 80000, 'Aluguel'],
    ])
  })
  it('colunas separadas de entrada e saída', () => {
    const r = parseCsv(
      'data,historico,entrada,saida\n2027-01-05,PIX,50.00,\n2027-01-06,Tarifa,,12.50\n',
    )
    expect(r.ok && r.lines.map((l) => [l.direction, l.amount])).toEqual([
      ['in', 5000],
      ['out', 1250],
    ])
  })
  it('linhas idênticas no mesmo arquivo viram lançamentos distintos', () => {
    const r = parseCsv('Data;Descrição;Valor\n05/01/2027;Café;-5,00\n05/01/2027;Café;-5,00\n')
    expect(r.ok && r.lines.map((l) => l.ref)).toEqual([
      'csv:2027-01-05:-500:cafe:1',
      'csv:2027-01-05:-500:cafe:2',
    ])
  })
  it('sem colunas reconhecíveis explica o formato', () => {
    const r = parseCsv('a;b\n1;2\n')
    expect(r.ok).toBe(false)
  })
  it('escolhe o leitor pelo arquivo', () => {
    expect(parseStatement('extrato.ofx', OFX_SGML).ok).toBe(true)
  })
})

describe('conciliação', () => {
  const line = (
    over: Partial<{ ref: string; date: string; amount: number; direction: 'in' | 'out' }> = {},
  ) => ({
    ref: over.ref ?? 'ofx:1',
    date: toIsoDate(over.date ?? '2027-01-10'),
    amount: (over.amount ?? 10000) as never,
    direction: over.direction ?? 'out',
    description: 'Linha',
  })

  it('já importada pelo identificador', () => {
    const existing = domainTx({ importRef: 'ofx:1', amount: 10000 })
    expect(matchStatement([line()], [existing])[0].kind).toBe('imported')
  })

  it('pendência igual a até 5 dias: dá baixa na mais próxima, uma vez só', () => {
    const far = domainTx({
      status: 'pending',
      paidOn: null,
      dueOn: toIsoDate('2027-01-15'),
      amount: 10000,
    })
    const near = domainTx({
      status: 'pending',
      paidOn: null,
      dueOn: toIsoDate('2027-01-11'),
      amount: 10000,
    })
    const out = domainTx({
      status: 'pending',
      paidOn: null,
      dueOn: toIsoDate('2027-01-16'),
      amount: 10000,
    })
    const m = matchStatement([line(), line({ ref: 'ofx:2' })], [far, near, out])
    expect(m[0]).toEqual({ kind: 'pending', transaction: near })
    expect(m[1]).toEqual({ kind: 'pending', transaction: far })
  })

  it('não concilia tipo ou valor diferente', () => {
    const income = domainTx({
      type: 'income',
      status: 'pending',
      paidOn: null,
      dueOn: toIsoDate('2027-01-10'),
      amount: 10000,
    })
    const other = domainTx({
      status: 'pending',
      paidOn: null,
      dueOn: toIsoDate('2027-01-10'),
      amount: 9999,
    })
    expect(matchStatement([line()], [income, other])[0].kind).toBe('new')
  })

  it('lançamento pago à mão, mesmo valor, a até 2 dias: provável duplicado', () => {
    const manual = domainTx({ paidOn: toIsoDate('2027-01-12'), amount: 10000 })
    const old = domainTx({ paidOn: toIsoDate('2027-01-13'), amount: 10000, id: 'x' })
    const m = matchStatement([line()], [manual, old])
    expect(m[0]).toEqual({ kind: 'possible_duplicate', transaction: manual })
  })
})
