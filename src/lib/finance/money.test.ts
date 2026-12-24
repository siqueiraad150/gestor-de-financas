import { describe, expect, it } from 'vitest'
import {
  absCents,
  addCents,
  centsToDecimalString,
  formatBRL,
  formatCentsForInput,
  MoneyError,
  negateCents,
  parseBRL,
  splitCents,
  subtractCents,
  sumCents,
  toCents,
} from './money'

// O Intl usa espaço não separável entre "R$" e o número.
const nbsp = (s: string) => s.replace(/ /g, '\u00a0')

describe('toCents', () => {
  it('aceita inteiros seguros', () => {
    expect(toCents(123456)).toBe(123456)
    expect(toCents(-5)).toBe(-5)
  })

  it('rejeita frações, NaN, Infinity e valores fora do intervalo seguro', () => {
    expect(() => toCents(10.5)).toThrow(MoneyError)
    expect(() => toCents(Number.NaN)).toThrow(MoneyError)
    expect(() => toCents(Number.POSITIVE_INFINITY)).toThrow(MoneyError)
    expect(() => toCents(Number.MAX_SAFE_INTEGER + 1)).toThrow(MoneyError)
  })

  it('normaliza -0 para 0', () => {
    expect(Object.is(toCents(-0), 0)).toBe(true)
  })
})

describe('aritmética em centavos', () => {
  it('não sofre erro de ponto flutuante (0,10 + 0,20 = 0,30)', () => {
    // Em float: 0.1 + 0.2 === 0.30000000000000004
    expect(addCents(toCents(10), toCents(20))).toBe(30)
  })

  it('soma, subtrai, inverte sinal e calcula módulo', () => {
    expect(subtractCents(toCents(1000), toCents(1250))).toBe(-250)
    expect(negateCents(toCents(250))).toBe(-250)
    expect(absCents(toCents(-250))).toBe(250)
  })

  it('soma listas, inclusive vazia', () => {
    expect(sumCents([toCents(185000), toCents(-120000), toCents(-23490)])).toBe(41510)
    expect(sumCents([])).toBe(0)
  })

  it('lança erro em vez de perder precisão ao estourar o limite', () => {
    expect(() => sumCents([toCents(Number.MAX_SAFE_INTEGER), toCents(1)])).toThrow(MoneyError)
  })
})

describe('splitCents (parcelamento)', () => {
  it('R$ 100,00 em 3 parcelas soma exatamente R$ 100,00', () => {
    const parts = splitCents(toCents(10000), 3)
    expect(parts).toEqual([3334, 3333, 3333])
    expect(sumCents(parts)).toBe(10000)
  })

  it('distribui centavos restantes nas primeiras parcelas', () => {
    expect(splitCents(toCents(1001), 4)).toEqual([251, 250, 250, 250])
  })

  it('mantém o sinal de valores negativos', () => {
    const parts = splitCents(toCents(-10000), 3)
    expect(parts).toEqual([-3334, -3333, -3333])
    expect(sumCents(parts)).toBe(-10000)
  })

  it('valor menor que o número de parcelas gera parcelas zeradas no fim', () => {
    expect(splitCents(toCents(2), 3)).toEqual([1, 1, 0])
  })

  it('rejeita número de parcelas inválido', () => {
    expect(() => splitCents(toCents(100), 0)).toThrow(MoneyError)
    expect(() => splitCents(toCents(100), 1.5)).toThrow(MoneyError)
  })
})

describe('formatBRL', () => {
  it('formata no padrão pt-BR', () => {
    expect(formatBRL(toCents(123456))).toBe(nbsp('R$ 1.234,56'))
    expect(formatBRL(toCents(0))).toBe(nbsp('R$ 0,00'))
    expect(formatBRL(toCents(5))).toBe(nbsp('R$ 0,05'))
    expect(formatBRL(toCents(-120000))).toBe(nbsp('-R$ 1.200,00'))
  })

  it('formata valores grandes sem perder centavos', () => {
    expect(formatBRL(toCents(Number.MAX_SAFE_INTEGER))).toBe(nbsp('R$ 90.071.992.547.409,91'))
  })

  it('controla a exibição do sinal', () => {
    expect(formatBRL(toCents(1000), { signDisplay: 'always' })).toBe(nbsp('+R$ 10,00'))
    expect(formatBRL(toCents(-1000), { signDisplay: 'always' })).toBe(nbsp('-R$ 10,00'))
    expect(formatBRL(toCents(0), { signDisplay: 'always' })).toBe(nbsp('R$ 0,00'))
    expect(formatBRL(toCents(-1000), { signDisplay: 'never' })).toBe(nbsp('R$ 10,00'))
  })

  it('gera a string decimal exata', () => {
    expect(centsToDecimalString(toCents(123456))).toBe('1234.56')
    expect(centsToDecimalString(toCents(-5))).toBe('-0.05')
    expect(centsToDecimalString(toCents(0))).toBe('0.00')
  })
})

describe('parseBRL', () => {
  it.each([
    ['1.234,56', 123456],
    ['1234,56', 123456],
    ['1234', 123400],
    ['0,5', 50],
    ['0,05', 5],
    [',99', null], // sem parte inteira: inválido
    ['R$ 12,30', 1230],
    ['R$\u00a01.000.000,00', 100000000],
    ['  7,00  ', 700],
    ['007', 700],
    ['0', 0],
  ])('"%s" → %s centavos', (input, expected) => {
    const result = parseBRL(input)
    if (expected === null) {
      expect(result.ok).toBe(false)
    } else {
      expect(result).toEqual({ ok: true, value: expected })
    }
  })

  it('rejeita entrada vazia', () => {
    expect(parseBRL('')).toEqual({ ok: false, error: 'empty' })
    expect(parseBRL('  R$ ')).toEqual({ ok: false, error: 'empty' })
  })

  it.each(['12.5', '1,234.56', '1.23,45', '12,3,4', 'abc', '10 reais', '1e5', '1.2345'])(
    'rejeita formato inválido ou ambíguo: "%s"',
    (input) => {
      expect(parseBRL(input)).toEqual({ ok: false, error: 'invalid' })
    },
  )

  it('não arredonda silenciosamente mais de 2 casas decimais', () => {
    expect(parseBRL('10,999')).toEqual({ ok: false, error: 'too_many_decimals' })
  })

  it('rejeita negativos por padrão e aceita quando permitido', () => {
    expect(parseBRL('-10,00')).toEqual({ ok: false, error: 'negative' })
    expect(parseBRL('-10,00', { allowNegative: true })).toEqual({ ok: true, value: -1000 })
    expect(parseBRL('-R$ 1.000,00', { allowNegative: true })).toEqual({ ok: true, value: -100000 })
  })

  it('rejeita valores grandes demais', () => {
    expect(parseBRL('999999999999999999,00')).toEqual({ ok: false, error: 'too_large' })
  })

  it('ida e volta: formatar e ler de novo preserva o valor', () => {
    for (const cents of [0, 1, 99, 100, 123456, 100000000, Number.MAX_SAFE_INTEGER]) {
      expect(parseBRL(formatBRL(toCents(cents)))).toEqual({ ok: true, value: cents })
    }
  })
})

describe('formatCentsForInput (preencher campo de edição)', () => {
  it('formata sem "R$", com milhar e duas casas', () => {
    expect(formatCentsForInput(toCents(123456))).toBe('1.234,56')
    expect(formatCentsForInput(toCents(0))).toBe('0,00')
    expect(formatCentsForInput(toCents(-5))).toBe('-0,05')
  })

  it('o texto gerado é lido de volta pelo parseBRL sem perda', () => {
    for (const cents of [0, 1, -1, 99, 123456, -500000, 1000000000000]) {
      expect(parseBRL(formatCentsForInput(toCents(cents)), { allowNegative: true })).toEqual({
        ok: true,
        value: cents,
      })
    }
  })
})
