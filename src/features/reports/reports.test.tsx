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

const URL = '/app/ws-personal/relatorios'
const norm = (el: Element) => el.textContent?.replace(/\s+/g, ' ').trim() ?? ''
const cells = (row: HTMLElement) => within(row).queryAllByRole('cell').map(norm)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-24T15:00:00Z'))
})
afterEach(() => vi.useRealTimers())

function seed() {
  fakeState.session = makeSession()
  fakeState.workspaces = [makeWorkspace('personal')]
  fakeState.accounts = [makeAccount({ id: 'acc-1', name: 'Corrente' })]
  fakeState.categories = [
    makeCategory({ id: 'cat-sal', name: 'Salário', kind: 'income' }),
    makeCategory({ id: 'cat-mor', name: 'Moradia' }),
    makeCategory({ id: 'cat-ali', name: 'Alimentação' }),
  ]
  fakeState.transactions = [
    makeTransaction({
      type: 'income',
      category_id: 'cat-sal',
      amount_cents: 500000,
      paid_on: '2026-11-05',
    }),
    makeTransaction({ category_id: 'cat-mor', amount_cents: 150000, paid_on: '2026-11-10' }),
    makeTransaction({
      type: 'income',
      category_id: 'cat-sal',
      amount_cents: 500000,
      paid_on: '2026-12-05',
    }),
    makeTransaction({ category_id: 'cat-mor', amount_cents: 150000, paid_on: '2026-12-10' }),
    makeTransaction({ category_id: 'cat-ali', amount_cents: 50000, paid_on: '2026-12-12' }),
    // Fora: pendente, cancelada, transferência e outro ano.
    makeTransaction({
      category_id: 'cat-ali',
      amount_cents: 9999,
      status: 'pending',
      paid_on: null,
      due_on: '2026-12-30',
    }),
    makeTransaction({
      category_id: 'cat-ali',
      amount_cents: 7777,
      status: 'canceled',
      paid_on: '2026-12-11',
    }),
    makeTransaction({
      type: 'transfer',
      amount_cents: 70000,
      destination_account_id: 'acc-2',
      paid_on: '2026-12-11',
    }),
    makeTransaction({ category_id: 'cat-mor', amount_cents: 120000, paid_on: '2025-06-10' }),
  ]
}

describe('relatórios', () => {
  it('totais do ano, tabela mês a mês e categorias, só com o realizado', async () => {
    seed()
    renderApp(URL)

    const totals = await screen.findByText('Recebido no ano')
    const strip = totals.closest('dl') as HTMLElement
    expect([...strip.querySelectorAll('dd')].map(norm)).toEqual([
      'R$ 10.000,00',
      '-R$ 3.500,00',
      'R$ 6.500,00',
    ])

    const table = screen.getByRole('table')
    expect(cells(within(table).getByRole('row', { name: /^novembro/ }))).toEqual([
      'R$ 5.000,00',
      '-R$ 1.500,00',
      'R$ 3.500,00',
      'R$ 3.500,00',
    ])
    expect(cells(within(table).getByRole('row', { name: /^dezembro/ }))).toEqual([
      'R$ 5.000,00',
      '-R$ 2.000,00',
      'R$ 3.000,00',
      'R$ 6.500,00',
    ])
    expect(cells(within(table).getByRole('row', { name: /^Total/ }))).toEqual([
      'R$ 10.000,00',
      '-R$ 3.500,00',
      'R$ 6.500,00',
      '',
    ])

    const expenses = screen.getByRole('region', { name: 'Despesas por categoria' })
    expect(within(expenses).getAllByRole('listitem').map(norm)).toEqual([
      'Moradia86% · 2 lançamentosR$ 3.000,00',
      'Alimentação14% · 1 lançamentoR$ 500,00',
    ])
  })

  it('gráfico acessível: cada mês tem nome com os valores', async () => {
    seed()
    renderApp(URL)
    await screen.findByText('Recebido no ano')
    expect(
      await screen.findByRole('img', {
        name: (name) =>
          name.replace(/\s/g, ' ') ===
          'dezembro: recebido R$ 5.000,00, pago R$ 2.000,00, resultado R$ 3.000,00',
      }),
    ).toBeInTheDocument()
  })

  it('navega entre anos pelo endereço e mostra estado vazio', async () => {
    seed()
    const user = userEvent.setup()
    const { router } = renderApp(URL)
    await screen.findByText('Recebido no ano')
    expect(screen.getByRole('button', { name: 'Próximo ano' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Ano anterior' }))
    expect(router.state.location.search).toBe('?ano=2025')
    const table = await screen.findByRole('table')
    expect(cells(within(table).getByRole('row', { name: /^junho/ }))[1]).toBe('-R$ 1.200,00')

    await user.click(screen.getByRole('button', { name: 'Ano anterior' }))
    expect(
      await screen.findByRole('heading', { name: 'Nenhum pagamento registrado em 2024' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Voltar para 2026' }))
    expect(router.state.location.search).toBe('')
  })

  it('erro ao carregar oferece tentar novamente', async () => {
    seed()
    fakeState.reportLoadError = true
    const user = userEvent.setup()
    renderApp(URL)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar o relatório',
    )
    fakeState.reportLoadError = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText('Recebido no ano')).toBeInTheDocument()
  })
})
