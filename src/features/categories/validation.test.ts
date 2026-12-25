import { describe, expect, it } from 'vitest'
import { validateCategoryName } from '@/features/categories/validation'
import type { Category } from '@/features/transactions/types'

const existing: Category[] = [
  { id: 'mor', kind: 'expense', name: 'Moradia', archived: false },
  { id: 'pet', kind: 'expense', name: 'Pet', archived: true },
  { id: 'sal', kind: 'income', name: 'Salário', archived: false },
]

describe('validateCategoryName', () => {
  it('limpa espaços e aceita nome novo', () => {
    expect(validateCategoryName('  Assinaturas   digitais ', 'expense', existing)).toEqual({
      ok: true,
      name: 'Assinaturas digitais',
    })
  })

  it('obrigatório e até 60 caracteres', () => {
    expect(validateCategoryName('   ', 'expense', existing)).toEqual({
      ok: false,
      error: 'Informe o nome da categoria.',
    })
    expect(validateCategoryName('a'.repeat(61), 'expense', existing)).toEqual({
      ok: false,
      error: 'Use no máximo 60 caracteres.',
    })
  })

  it('não repete ativa do mesmo tipo (sem diferenciar maiúsculas)', () => {
    expect(validateCategoryName('MORADIA', 'expense', existing)).toEqual({
      ok: false,
      error: 'Já existe uma categoria ativa com esse nome.',
    })
    // Mesmo nome em outro tipo, ou igual a uma arquivada: permitido (regra do banco).
    expect(validateCategoryName('Moradia', 'income', existing).ok).toBe(true)
    expect(validateCategoryName('Pet', 'expense', existing).ok).toBe(true)
    // Renomear mantendo o próprio nome não é duplicata.
    expect(validateCategoryName('moradia', 'expense', existing, 'mor').ok).toBe(true)
  })
})
