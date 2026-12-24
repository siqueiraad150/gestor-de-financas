import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { fakeState, makeSession, makeWorkspace } from '@/test/fakeSupabase'
import { renderApp } from '@/test/renderApp'

describe('rotas e proteção de acesso', () => {
  it('visitante em / vai para a tela de entrar', async () => {
    const { router } = renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/entrar')
  })

  it('visitante não acessa /app', async () => {
    const { router } = renderApp('/app/ws-personal')
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/entrar')
  })

  it('usuário logado sem ambientes vai para o primeiro acesso', async () => {
    fakeState.session = makeSession()
    renderApp('/')
    expect(
      await screen.findByRole('heading', { name: 'Quais ambientes você quer usar?' }),
    ).toBeInTheDocument()
  })

  it('usuário logado com ambiente abre a visão geral com o seletor visível', async () => {
    fakeState.session = makeSession()
    fakeState.workspaces = [makeWorkspace('personal')]
    const { router } = renderApp('/app')
    expect(
      await screen.findByRole('heading', { name: /^Visão geral/, level: 1 }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/app/ws-personal')
    const switcher = screen.getByRole('navigation', { name: 'Ambiente' })
    expect(switcher).toHaveTextContent('Pessoal')
    expect(screen.getByRole('link', { name: 'Pessoal' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Ativar MEI' })).toHaveAttribute(
      'href',
      '/app/ambientes/novo',
    )
  })

  it('volta para o último ambiente usado', async () => {
    fakeState.session = makeSession()
    fakeState.workspaces = [makeWorkspace('personal'), makeWorkspace('mei')]
    localStorage.setItem('gf:last-workspace:user-1', 'ws-mei')
    const { router } = renderApp('/app')
    expect(await screen.findByText('Ambiente MEI')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/app/ws-mei')
  })

  it('ID de ambiente desconhecido (ou de outra conta) não abre: redireciona', async () => {
    fakeState.session = makeSession()
    fakeState.workspaces = [makeWorkspace('personal')]
    const { router } = renderApp('/app/ws-de-outra-pessoa')
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/ws-personal'))
  })

  it('logado em /entrar vai direto para o app', async () => {
    fakeState.session = makeSession()
    fakeState.workspaces = [makeWorkspace('personal')]
    renderApp('/entrar')
    expect(
      await screen.findByRole('heading', { name: /^Visão geral/, level: 1 }),
    ).toBeInTheDocument()
  })

  it('mostra erro com opção de tentar novamente se os ambientes não carregam', async () => {
    fakeState.session = makeSession()
    fakeState.listError = true
    renderApp('/app')
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar')
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })
})

describe('rotas de desenvolvimento', () => {
  it('carrega o catálogo em /dev/componentes quando em DEV', async () => {
    renderApp('/dev/componentes')
    expect(
      await screen.findByRole('heading', { name: 'Catálogo do design system' }),
    ).toBeInTheDocument()
  })
})
