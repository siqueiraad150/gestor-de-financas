import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeState, makeAccount, makeSession, makeWorkspace } from '@/test/fakeSupabase'
import { renderApp } from '@/test/renderApp'

describe('visão geral', () => {
  it('cumprimenta pelo primeiro nome e mostra o saldo real das contas', async () => {
    fakeState.session = makeSession('Ana Souza')
    fakeState.workspaces = [makeWorkspace('personal')]
    fakeState.accounts = [
      makeAccount({ name: 'Corrente', initial_balance_cents: 150000 }),
      makeAccount({ name: 'Poupança', kind: 'savings', initial_balance_cents: 50000 }),
      makeAccount({
        name: 'Antiga',
        initial_balance_cents: 999,
        archived_at: '2026-12-01T00:00:00Z',
      }),
    ]
    renderApp('/app/ws-personal')

    const heading = await screen.findByRole('heading', { name: /^Visão geral/, level: 1 })
    expect(heading).toHaveTextContent(/(Bom dia|Boa tarde|Boa noite), Ana$/)

    // Total só das contas ativas (a arquivada fica de fora).
    const panel = await screen.findByRole('region', { name: /Saldo atual/ })
    expect(panel).toHaveTextContent('R$ 2.000,00')
    expect(panel).toHaveTextContent('Sem lançamentos pendentes')

    const top = screen.getByRole('region', { name: 'Maiores saldos' })
    const items = within(top).getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Corrente'),
      expect.stringContaining('Poupança'),
    ])
    const next = screen.getByRole('complementary', { name: 'Lançar movimentações' })
    expect(within(next).getByRole('link', { name: 'Ir para movimentações' })).toHaveAttribute(
      'href',
      '/app/ws-personal/movimentacoes',
    )
  })

  it('sem contas, explica o primeiro passo e leva ao cadastro', async () => {
    fakeState.session = makeSession()
    fakeState.workspaces = [makeWorkspace('mei')]
    const user = userEvent.setup()
    const { router } = renderApp('/app/ws-mei')

    expect(
      await screen.findByRole('heading', { name: 'O primeiro passo é cadastrar suas contas' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Cadastrar contas' }))
    expect(router.state.location.pathname).toBe('/app/ws-mei/contas')
    expect(
      await screen.findByRole('heading', { name: 'Contas e caixas', level: 1 }),
    ).toBeInTheDocument()
  })
})
