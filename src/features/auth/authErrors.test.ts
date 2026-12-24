import { describe, expect, it } from 'vitest'
import { authErrorMessage, GENERIC_AUTH_ERROR, NETWORK_AUTH_ERROR } from './authErrors'

describe('authErrorMessage', () => {
  it('traduz códigos conhecidos', () => {
    expect(authErrorMessage({ code: 'invalid_credentials' })).toBe('E-mail ou senha incorretos.')
    expect(authErrorMessage({ code: 'user_already_exists' })).toBe(
      'Já existe uma conta com este e-mail.',
    )
  })

  it('identifica falhas de rede e limite de tentativas', () => {
    expect(authErrorMessage({ name: 'AuthRetryableFetchError' })).toBe(NETWORK_AUTH_ERROR)
    expect(authErrorMessage({ status: 429 })).toMatch(/Aguarde/)
  })

  it('não expõe mensagens internas desconhecidas', () => {
    expect(authErrorMessage({ code: 'unexpected_failure', message: 'stack trace...' })).toBe(
      GENERIC_AUTH_ERROR,
    )
    expect(authErrorMessage(null)).toBe(GENERIC_AUTH_ERROR)
  })
})
