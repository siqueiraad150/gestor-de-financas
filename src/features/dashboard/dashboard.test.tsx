import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fakeState,
  makeAccount,
  makeCategory,
  makeSession,
  makeTransaction,
  makeWorkspace,
} from '@/test/fakeSupabase'
import { renderApp } from '@/test/renderApp'

beforeEach(() => {
  // Hoje: 24/12/2026, 12h em São Paulo. Só o Date é simulado.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-24T15:00:00Z'))
})
afterEach(() => vi.useRealTimers())

function seedPersonal() {
  fakeState.session = makeSession('Ana Souza')
  fakeState.workspaces = [makeWorkspace('personal')]
  fakeState.accounts = [makeAccount({ id: 'acc-1', name: 'Corrente' })]
  fakeState.categories = [
    makeCategory({ id: 'cat-sal', name: 'Salário', kind: 'income' }),
    makeCategory({ id: 'cat-mor', name: 'Moradia' }),
    makeCategory({ id: 'cat-ali', name: 'Alimentação' }),
  ]
}

describe('visão geral', () => {
  it('cumprimenta pelo primeiro nome e mostra o saldo real das contas ativas', async () => {
    seedPersonal()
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
    expect(heading).toHaveTextContent('Boa tarde, Ana')
    const panel = await screen.findByRole('region', { name: /Saldo atual/ })
    expect(panel).toHaveTextContent('R$ 2.000,00')
    expect(panel).toHaveTextContent('Sem lançamentos pendentes')
  })

  it('resultado do mês em regime de caixa e despesas por categoria', async () => {
    seedPersonal()
    fakeState.transactions = [
      makeTransaction({
        type: 'income',
        category_id: 'cat-sal',
        amount_cents: 500000,
        paid_on: '2026-12-05',
      }),
      makeTransaction({ category_id: 'cat-mor', amount_cents: 150000, paid_on: '2026-12-10' }),
      makeTransaction({ category_id: 'cat-ali', amount_cents: 50000, paid_on: '2026-12-12' }),
      // Pendente: fora do realizado, aparece como "a pagar".
      makeTransaction({
        category_id: 'cat-ali',
        amount_cents: 9900,
        status: 'pending',
        paid_on: null,
        due_on: '2026-12-30',
      }),
      // Transferência e cancelada: fora dos totais.
      makeTransaction({
        type: 'transfer',
        amount_cents: 70000,
        destination_account_id: 'acc-2',
        paid_on: '2026-12-11',
      }),
      makeTransaction({
        category_id: 'cat-ali',
        amount_cents: 12345,
        status: 'canceled',
        paid_on: '2026-12-11',
      }),
    ]
    renderApp('/app/ws-personal')

    const result = await screen.findByRole('region', { name: 'Resultado de dezembro de 2026' })
    expect(result).toHaveTextContent('RecebidoR$ 5.000,00')
    expect(result).toHaveTextContent('Pago-R$ 2.000,00')
    expect(result).toHaveTextContent('ResultadoR$ 3.000,00')
    expect(result).toHaveTextContent('a receber R$ 0,00, a pagar R$ 99,00')

    const categories = within(result).getAllByRole('listitem')
    expect(categories.map((li) => li.textContent?.replace(/\s+/g, ' '))).toEqual([
      'Moradia75%R$ 1.500,00',
      'Alimentação25%R$ 500,00',
    ])
    expect(within(result).getByRole('link', { name: 'Ver movimentações' })).toHaveAttribute(
      'href',
      '/app/ws-personal/movimentacoes',
    )
  })

  it('agenda: vencidas de meses anteriores, hoje e próximos 7 dias; marca como paga', async () => {
    seedPersonal()
    fakeState.transactions = [
      makeTransaction({
        id: 'tx-cartao',
        description: 'Cartão',
        category_id: 'cat-mor',
        amount_cents: 80000,
        status: 'pending',
        paid_on: null,
        due_on: '2026-11-28',
      }),
      makeTransaction({
        description: 'Água',
        category_id: 'cat-mor',
        status: 'pending',
        paid_on: null,
        due_on: '2026-12-24',
      }),
      makeTransaction({
        description: 'Freela',
        type: 'income',
        category_id: 'cat-sal',
        amount_cents: 120000,
        status: 'pending',
        paid_on: null,
        due_on: '2026-12-31',
      }),
      makeTransaction({
        description: 'Internet (fora da janela)',
        category_id: 'cat-mor',
        status: 'pending',
        paid_on: null,
        due_on: '2027-01-01',
      }),
    ]
    const user = userEvent.setup()
    renderApp('/app/ws-personal')

    const agenda = await screen.findByRole('region', { name: 'Vencimentos' })
    const overdue = await within(agenda).findByRole('region', { name: 'Vencidas (1)' })
    expect(overdue).toHaveTextContent('Despesa · vence 28/11/2026')
    expect(overdue).toHaveTextContent('-R$ 800,00')
    expect(within(agenda).getByRole('region', { name: 'Vence hoje (1)' })).toHaveTextContent('Água')
    expect(within(agenda).getByRole('region', { name: 'Próximos 7 dias (1)' })).toHaveTextContent(
      '+R$ 1.200,00',
    )
    expect(within(agenda).queryByText('Internet (fora da janela)')).not.toBeInTheDocument()

    await user.click(within(overdue).getByRole('button', { name: 'Marcar como paga: Cartão' }))
    expect(await screen.findByText('“Cartão” paga hoje')).toBeInTheDocument()
    expect(fakeState.transactions[0]).toMatchObject({ status: 'paid', paid_on: '2026-12-24' })
    expect(within(agenda).queryByRole('region', { name: /^Vencidas/ })).not.toBeInTheDocument()
  })

  it('sem lançamentos, explica o que aparece em cada bloco', async () => {
    seedPersonal()
    renderApp('/app/ws-personal')
    expect(await screen.findByText(/Nada lançado neste mês ainda/)).toBeInTheDocument()
    expect(screen.getByText(/Nada vencido nem vencendo nos próximos 7 dias/)).toBeInTheDocument()
  })

  it('erro ao carregar oferece tentar novamente', async () => {
    seedPersonal()
    fakeState.transactionsLoadError = true
    const user = userEvent.setup()
    renderApp('/app/ws-personal')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as movimentações',
    )
    fakeState.transactionsLoadError = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByRole('region', { name: 'Vencimentos' })).toBeInTheDocument()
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
