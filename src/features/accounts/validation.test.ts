import { describe, expect, it } from 'vitest'
import { validateAccountForm } from '@/features/accounts/validation'

describe('validateAccountForm', () => {
  it('aceita saldo inicial em pt-BR e converte para centavos inteiros', () => {
    expect(
      validateAccountForm({ name: '  Nubank ', kind: 'checking', initialBalance: '1.234,56' }),
    ).toEqual({ ok: true, data: { name: 'Nubank', kind: 'checking', initialBalance: 123456 } })
  })

  it('saldo inicial vazio vale R$ 0,00', () => {
    const result = validateAccountForm({ name: 'Carteira', kind: 'cash', initialBalance: '  ' })
    expect(result).toEqual({
      ok: true,
      data: { name: 'Carteira', kind: 'cash', initialBalance: 0 },
    })
  })

  it('permite saldo inicial negativo (ex.: cheque especial)', () => {
    const result = validateAccountForm({ name: 'Itaú', kind: 'checking', initialBalance: '-50,00' })
    expect(result.ok && result.data.initialBalance).toBe(-5000)
  })

  it('exige nome e tipo', () => {
    expect(validateAccountForm({ name: '   ', kind: '', initialBalance: '' })).toEqual({
      ok: false,
      errors: { name: 'Informe o nome da conta.', kind: 'Escolha o tipo da conta.' },
    })
  })

  it('rejeita nome acima de 60 caracteres', () => {
    const result = validateAccountForm({ name: 'a'.repeat(61), kind: 'other', initialBalance: '' })
    expect(result.ok ? null : result.errors.name).toBe('Use no máximo 60 caracteres.')
  })

  it('rejeita formato com ponto decimal e mais de dois decimais', () => {
    const dot = validateAccountForm({ name: 'X', kind: 'other', initialBalance: '12.5' })
    expect(dot.ok ? null : dot.errors.initialBalance).toBe(
      'Valor inválido. Use o formato 1.234,56.',
    )
    const decimals = validateAccountForm({ name: 'X', kind: 'other', initialBalance: '1,234' })
    expect(decimals.ok ? null : decimals.errors.initialBalance).toBe(
      'Use no máximo duas casas decimais (centavos).',
    )
  })

  it('respeita o limite do banco (R$ 100 bilhões), inclusive para negativos', () => {
    const limit = validateAccountForm({
      name: 'X',
      kind: 'other',
      initialBalance: '100.000.000.000,00',
    })
    expect(limit.ok).toBe(true)
    const above = validateAccountForm({
      name: 'X',
      kind: 'other',
      initialBalance: '-100.000.000.000,01',
    })
    expect(above.ok ? null : above.errors.initialBalance).toBe('Valor acima do limite permitido.')
  })
})
