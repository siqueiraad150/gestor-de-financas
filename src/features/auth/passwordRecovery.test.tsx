import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeState, fakeSupabase, makeWorkspace } from '@/test/fakeSupabase'
import { renderApp } from '@/test/renderApp'

describe('esqueci minha senha', () => {
  it('é acessível pela tela de entrar', async () => {
    const user = userEvent.setup()
    renderApp('/entrar')
    await user.click(await screen.findByRole('link', { name: 'Esqueci minha senha' }))
    expect(await screen.findByRole('heading', { name: 'Esqueci minha senha' })).toBeInTheDocument()
  })

  it('pede o link com retorno para /redefinir-senha e não revela se a conta existe', async () => {
    const user = userEvent.setup()
    renderApp('/recuperar-senha')
    await user.type(await screen.findByLabelText('E-mail'), ' ana@exemplo.com ')
    await user.click(screen.getByRole('button', { name: 'Enviar link' }))
    expect(fakeSupabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('ana@exemplo.com', {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    })
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Se houver uma conta com ana@exemplo.com',
    )
  })

  it('valida o e-mail antes de enviar', async () => {
    const user = userEvent.setup()
    renderApp('/recuperar-senha')
    await user.click(await screen.findByRole('button', { name: 'Enviar link' }))
    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription('Informe seu e-mail.')
    expect(fakeSupabase.auth.resetPasswordForEmail).not.toHaveBeenCalled()
  })
})

describe('redefinir senha pelo link do e-mail', () => {
  it('link válido: verifica uma única vez, salva a nova senha e abre o app', async () => {
    fakeState.workspaces = [makeWorkspace('personal')]
    const user = userEvent.setup()
    renderApp('/redefinir-senha?token_hash=token-valido&type=recovery')
    const input = await screen.findByLabelText('Nova senha')
    expect(fakeSupabase.auth.verifyOtp).toHaveBeenCalledTimes(1)
    expect(fakeSupabase.auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: 'token-valido',
      type: 'recovery',
    })
    await user.type(input, 'novaSenha2027')
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    expect(fakeSupabase.auth.updateUser).toHaveBeenCalledWith({ password: 'novaSenha2027' })
    expect(await screen.findByRole('heading', { name: /^Visão geral/, level: 1 })).toBeInTheDocument()
  })

  it('aplica as mesmas regras de senha do cadastro', async () => {
    const user = userEvent.setup()
    renderApp('/redefinir-senha?token_hash=token-valido&type=recovery')
    await user.type(await screen.findByLabelText('Nova senha'), 'semnumero')
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    expect(screen.getByLabelText('Nova senha')).toHaveAccessibleDescription(
      'Use letras e números na senha.',
    )
    expect(fakeSupabase.auth.updateUser).not.toHaveBeenCalled()
  })

  it('informa quando a nova senha é igual à atual', async () => {
    fakeState.updateUserError = { code: 'same_password' }
    const user = userEvent.setup()
    renderApp('/redefinir-senha?token_hash=token-valido&type=recovery')
    await user.type(await screen.findByLabelText('Nova senha'), 'mesma1234')
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A nova senha precisa ser diferente da atual.',
    )
  })

  it('link expirado ou já usado: explica e oferece novo link', async () => {
    renderApp('/redefinir-senha?token_hash=token-usado&type=recovery')
    expect(
      await screen.findByRole('heading', { name: 'Link inválido ou expirado' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('expirou ou já foi usado')
    expect(screen.getByRole('link', { name: 'Pedir um novo link' })).toHaveAttribute(
      'href',
      '/recuperar-senha',
    )
  })

  it('sem token e sem sessão: link inválido', async () => {
    renderApp('/redefinir-senha')
    expect(
      await screen.findByRole('heading', { name: 'Link inválido ou expirado' }),
    ).toBeInTheDocument()
  })
})

describe('confirmar e-mail pelo link', () => {
  it('link válido entra no app', async () => {
    fakeState.workspaces = [makeWorkspace('personal')]
    renderApp('/auth/confirmar?token_hash=token-valido&type=email')
    expect(await screen.findByRole('heading', { name: /^Visão geral/, level: 1 })).toBeInTheDocument()
    expect(fakeSupabase.auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: 'token-valido',
      type: 'email',
    })
  })

  it('tipo de link inesperado é recusado sem chamar o servidor', async () => {
    renderApp('/auth/confirmar?token_hash=token-valido&type=recovery')
    expect(
      await screen.findByRole('heading', { name: 'Não foi possível confirmar' }),
    ).toBeInTheDocument()
    expect(fakeSupabase.auth.verifyOtp).not.toHaveBeenCalled()
  })

  it('link expirado orienta a entrar ou cadastrar de novo', async () => {
    renderApp('/auth/confirmar?token_hash=velho&type=email')
    expect(
      await screen.findByRole('heading', { name: 'Não foi possível confirmar' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Entrar' })).toBeInTheDocument()
  })
})
