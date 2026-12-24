import { describe, expect, it } from 'vitest'
import { validateEmail, validateNewPassword, validateSignIn, validateSignUp } from './validation'

describe('validação de cadastro', () => {
  it('aceita dados válidos', () => {
    expect(
      validateSignUp({ fullName: 'Ana Souza', email: 'ana@exemplo.com', password: 'senha123' }),
    ).toEqual({})
  })

  it('aponta todos os campos inválidos de uma vez', () => {
    expect(validateSignUp({ fullName: '  ', email: 'ana', password: '123' })).toEqual({
      fullName: 'Informe seu nome.',
      email: 'Informe um e-mail válido, como nome@exemplo.com.',
      password: 'A senha precisa ter pelo menos 8 caracteres.',
    })
  })

  it.each([
    ['', 'Crie uma senha.'],
    ['1234567', 'A senha precisa ter pelo menos 8 caracteres.'],
    ['12345678', 'Use letras e números na senha.'],
    ['abcdefgh', 'Use letras e números na senha.'],
    ['ação2026', undefined],
  ])('senha "%s" → %s', (password, expected) => {
    expect(validateNewPassword(password)).toBe(expected)
  })

  it('valida e-mail ignorando espaços nas pontas', () => {
    expect(validateEmail('  ana@exemplo.com ')).toBeUndefined()
    expect(validateEmail('')).toBe('Informe seu e-mail.')
    expect(validateEmail('ana@exemplo')).toBeDefined()
  })

  it('limita o nome a 120 caracteres', () => {
    expect(
      validateSignUp({ fullName: 'a'.repeat(121), email: 'a@b.co', password: 'senha123' }),
    ).toEqual({ fullName: 'Use no máximo 120 caracteres.' })
  })
})

describe('validação de login', () => {
  it('não aplica regras de criação de senha', () => {
    expect(validateSignIn({ email: 'ana@exemplo.com', password: 'x' })).toEqual({})
    expect(validateSignIn({ email: '', password: '' })).toEqual({
      email: 'Informe seu e-mail.',
      password: 'Informe sua senha.',
    })
  })
})
