import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeState, fakeSupabase, makeSession, makeWorkspace } from '@/test/fakeSupabase'
import { renderApp } from '@/test/renderApp'

describe('primeiro acesso', () => {
  it('exige escolher pelo menos um ambiente', async () => {
    fakeState.session = makeSession()
    const user = userEvent.setup()
    renderApp('/app')
    await user.click(await screen.findByRole('button', { name: 'Continuar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Selecione pelo menos um ambiente')
    expect(fakeSupabase.rpc).not.toHaveBeenCalled()
  })

  it('cria os dois ambientes e abre o Pessoal', async () => {
    fakeState.session = makeSession()
    const user = userEvent.setup()
    const { router } = renderApp('/app')
    await user.click(await screen.findByRole('checkbox', { name: /Pessoal/ }))
    await user.click(screen.getByRole('checkbox', { name: /MEI/ }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(
      await screen.findByRole('heading', { name: /^Visão geral/, level: 1 }),
    ).toBeInTheDocument()
    // Ao abrir a Visão geral também roda a geração de recorrências; aqui contam só os ambientes.
    const created = fakeSupabase.rpc.mock.calls.filter(([fn]) => fn === 'create_workspace')
    expect(created).toHaveLength(2)
    expect(fakeSupabase.rpc).toHaveBeenCalledWith('create_workspace', {
      p_kind: 'personal',
      p_name: 'Pessoal',
    })
    expect(router.state.location.pathname).toBe('/app/ws-personal')
    const switcher = screen.getByRole('navigation', { name: 'Ambiente' })
    expect(within(switcher).getByRole('link', { name: 'MEI' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Ativar/ })).not.toBeInTheDocument()
  })

  it('descreve o MEI sem prometer substituir contador ou emissor de notas', async () => {
    fakeState.session = makeSession()
    renderApp('/app')
    const mei = await screen.findByRole('checkbox', { name: /MEI/ })
    expect(mei).toHaveAccessibleDescription(/Não substitui contador nem emissor oficial de notas/)
  })
})

describe('ativar ambiente depois', () => {
  it('mostra o ambiente existente como ativo e já seleciona o que falta', async () => {
    fakeState.session = makeSession()
    fakeState.workspaces = [makeWorkspace('personal')]
    const user = userEvent.setup()
    const { router } = renderApp('/app/ambientes/novo')
    expect(await screen.findByRole('heading', { name: 'Ativar ambiente' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Pessoal/ })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: /MEI/ })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByText('Ambiente MEI')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/app/ws-mei')
  })
})

describe('sair', () => {
  it('encerra a sessão pelo menu do usuário', async () => {
    fakeState.session = makeSession('Ana Souza')
    fakeState.workspaces = [makeWorkspace('personal')]
    const user = userEvent.setup()
    renderApp('/app')
    await user.click(await screen.findByRole('button', { name: 'Conta de Ana Souza' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Sair' }))
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(fakeSupabase.auth.signOut).toHaveBeenCalled()
  })
})
