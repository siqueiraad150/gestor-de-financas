import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeState, fakeSupabase } from '@/test/fakeSupabase'
import { renderApp } from '@/test/renderApp'

describe('entrar', () => {
  it('valida os campos sem chamar o servidor', async () => {
    const user = userEvent.setup()
    renderApp('/entrar')
    await user.click(await screen.findByRole('button', { name: 'Entrar' }))
    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription('Informe seu e-mail.')
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('Informe sua senha.')
    expect(fakeSupabase.auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it('mostra mensagem traduzida para credenciais inválidas', async () => {
    fakeState.signInError = { code: 'invalid_credentials' }
    const user = userEvent.setup()
    renderApp('/entrar')
    await user.type(await screen.findByLabelText('E-mail'), 'ana@exemplo.com')
    await user.type(screen.getByLabelText('Senha'), 'errada123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.')
  })

  it('após entrar, segue para o primeiro acesso', async () => {
    const user = userEvent.setup()
    renderApp('/entrar')
    await user.type(await screen.findByLabelText('E-mail'), 'ana@exemplo.com')
    await user.type(screen.getByLabelText('Senha'), 'senha123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(
      await screen.findByRole('heading', { name: 'Quais ambientes você quer usar?' }),
    ).toBeInTheDocument()
  })

  it('permite mostrar e ocultar a senha', async () => {
    const user = userEvent.setup()
    renderApp('/entrar')
    const password = await screen.findByLabelText('Senha')
    expect(password).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Ocultar senha' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})

describe('criar conta', () => {
  async function fillSignUp(user: ReturnType<typeof userEvent.setup>) {
    await user.type(await screen.findByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await user.type(screen.getByLabelText('Senha'), 'senha123')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))
  }

  it('exige senha com letras e números', async () => {
    const user = userEvent.setup()
    renderApp('/cadastro')
    await user.type(await screen.findByLabelText('Senha'), '12345678')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(
      'Use letras e números na senha.',
    )
    expect(fakeSupabase.auth.signUp).not.toHaveBeenCalled()
  })

  it('envia o nome para o perfil e entra direto quando não há confirmação de e-mail', async () => {
    const user = userEvent.setup()
    renderApp('/cadastro')
    await fillSignUp(user)
    expect(fakeSupabase.auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'ana@exemplo.com',
        options: expect.objectContaining({ data: { full_name: 'Ana Souza' } }),
      }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Quais ambientes você quer usar?' }),
    ).toBeInTheDocument()
  })

  it('orienta a confirmar o e-mail quando o projeto exige confirmação', async () => {
    fakeState.signUpReturnsSession = false
    const user = userEvent.setup()
    renderApp('/cadastro')
    await fillSignUp(user)
    expect(await screen.findByRole('heading', { name: 'Confirme seu e-mail' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('ana@exemplo.com')
  })
})
