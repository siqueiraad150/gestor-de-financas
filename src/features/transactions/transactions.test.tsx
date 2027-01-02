import { screen, waitFor, within } from '@testing-library/react'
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

const URL = '/app/ws-personal/movimentacoes'

beforeEach(() => {
  // "Hoje" = 24/12/2026 às 12h em São Paulo. Só o Date é simulado (os timers seguem reais).
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-24T15:00:00Z'))
})
afterEach(() => vi.useRealTimers())

function seed() {
  fakeState.session = makeSession()
  fakeState.workspaces = [makeWorkspace('personal')]
  fakeState.accounts = [
    makeAccount({ id: 'acc-1', name: 'Nubank' }),
    makeAccount({ id: 'acc-2', name: 'Carteira', kind: 'cash' }),
  ]
  fakeState.categories = [
    makeCategory({ id: 'cat-salario', name: 'Salário', kind: 'income' }),
    makeCategory({ id: 'cat-mercado', name: 'Mercado', kind: 'expense' }),
    makeCategory({ id: 'cat-moradia', name: 'Moradia', kind: 'expense' }),
  ]
}

async function pick(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('movimentações', () => {
  it('menu do topo: poucos itens, Movimentações agrupa as telas de lançamentos', async () => {
    const user = userEvent.setup()
    seed()
    renderApp('/app/ws-personal')
    const modules = await screen.findByRole('navigation', { name: 'Módulos' })
    const top = Array.from(
      modules.querySelectorAll<HTMLElement>(':scope > a, :scope > button'),
    ).map((e) => e.getAttribute('aria-label') ?? e.textContent)
    expect(top).toEqual([
      'Visão geral',
      'Movimentações',
      'Contas e carteiras',
      'Cartões',
      'Planejamento',
      'Documentos',
      'Relatórios',
      'Configurações',
    ])
    await user.click(within(modules).getByRole('button', { name: 'Movimentações' }))
    const menu = await screen.findByRole('menu')
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((i) => i.querySelector('span > span')?.textContent),
    ).toEqual(['Todas as movimentações', 'Contas a pagar', 'Recorrências', 'Importar extrato'])
    await user.click(within(menu).getByRole('menuitem', { name: /Contas a pagar/ }))
    expect(
      await screen.findByRole('heading', { name: 'Contas a pagar', level: 1 }),
    ).toBeInTheDocument()
    expect(within(modules).getByRole('button', { name: 'Movimentações' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('em telas menores, o botão Menu abre o painel com todos os módulos', async () => {
    const user = userEvent.setup()
    seed()
    renderApp('/app/ws-personal')
    await user.click(await screen.findByRole('button', { name: 'Abrir menu' }))
    const panel = await screen.findByRole('dialog', { name: 'Menu' })
    const nav = within(panel).getByRole('navigation', { name: 'Menu principal' })
    expect(within(nav).getAllByRole('link')).toHaveLength(11)
    await user.click(within(nav).getByRole('link', { name: 'Cartões' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument(),
    )
    expect(await screen.findByRole('heading', { name: 'Cartões', level: 1 })).toBeInTheDocument()
  })

  it('sem contas, explica que é preciso cadastrar uma conta antes', async () => {
    seed()
    fakeState.accounts = []
    renderApp(URL)
    expect(await screen.findByText('Primeiro, cadastre uma conta')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir para Contas e carteiras' })).toHaveAttribute(
      'href',
      '/app/ws-personal/contas',
    )
    expect(screen.queryByRole('button', { name: 'Nova movimentação' })).not.toBeInTheDocument()
  })

  it('resumo do mês: realizado pela data do pagamento, pendente separado, transferência fora', async () => {
    seed()
    fakeState.transactions = [
      makeTransaction({
        type: 'income',
        description: 'Salário',
        amount_cents: 500000,
        category_id: 'cat-salario',
        paid_on: '2026-12-05',
      }),
      makeTransaction({
        description: 'Mercado',
        amount_cents: 35025,
        category_id: 'cat-mercado',
        paid_on: '2026-12-20',
      }),
      makeTransaction({
        description: 'Aluguel',
        amount_cents: 150000,
        category_id: 'cat-moradia',
        status: 'pending',
        paid_on: null,
        due_on: '2026-12-20',
      }),
      makeTransaction({
        type: 'transfer',
        description: 'Reserva',
        amount_cents: 100000,
        destination_account_id: 'acc-2',
        paid_on: '2026-12-15',
      }),
      makeTransaction({
        description: 'Cinema',
        amount_cents: 8000,
        category_id: 'cat-mercado',
        status: 'canceled',
        paid_on: '2026-12-18',
      }),
      // Outro mês: não aparece em dezembro.
      makeTransaction({ description: 'Novembro', paid_on: '2026-11-30' }),
    ]
    renderApp(URL)

    expect(await screen.findByRole('heading', { name: 'dezembro de 2026' })).toBeInTheDocument()
    const summary = await screen.findByRole('region', { name: 'Resumo do mês' })
    expect(summary).toHaveTextContent('RecebidoR$ 5.000,00')
    expect(summary).toHaveTextContent('Pago-R$ 350,25')
    expect(summary).toHaveTextContent('ResultadoR$ 4.649,75')
    expect(summary).toHaveTextContent('A receberR$ 0,00')
    expect(summary).toHaveTextContent('A pagarR$ 1.500,00')

    const aluguel = screen.getByRole('listitem', { name: 'Aluguel' })
    expect(aluguel).toHaveTextContent('Vencida')
    expect(aluguel).toHaveTextContent('Moradia · Nubank')
    expect(aluguel).toHaveTextContent('-R$ 1.500,00')
    expect(screen.getByRole('listitem', { name: 'Reserva' })).toHaveTextContent('Nubank → Carteira')
    expect(screen.getByRole('listitem', { name: 'Cinema' })).toHaveTextContent('Cancelada')
    expect(screen.queryByRole('listitem', { name: 'Novembro' })).not.toBeInTheDocument()
    // Cancelada não tem ações (é imutável).
    expect(screen.queryByRole('button', { name: 'Ações de “Cinema”' })).not.toBeInTheDocument()
  })

  it('registra uma despesa pendente com vencimento', async () => {
    seed()
    const user = userEvent.setup()
    renderApp(URL)
    expect(await screen.findByText('Nada lançado em dezembro de 2026')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Nova movimentação' }))

    const dialog = await screen.findByRole('dialog', { name: 'Nova movimentação' })
    await user.type(within(dialog).getByLabelText('Valor'), '1.500,00')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Aluguel')
    await pick(user, 'Sai de', 'Nubank')
    await pick(user, 'Categoria', 'Moradia')
    await user.click(within(dialog).getByRole('switch', { name: 'Já foi paga?' }))
    await user.type(within(dialog).getByLabelText('Vencimento (opcional)'), '2026-12-28')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar despesa' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fakeState.transactions).toHaveLength(1)
    expect(fakeState.transactions[0]).toMatchObject({
      workspace_id: 'ws-personal',
      type: 'expense',
      status: 'pending',
      description: 'Aluguel',
      amount_cents: 150000,
      account_id: 'acc-1',
      category_id: 'cat-moradia',
      occurred_on: '2026-12-24',
      paid_on: null,
      due_on: '2026-12-28',
    })
    const row = await screen.findByRole('listitem', { name: 'Aluguel' })
    expect(row).toHaveTextContent('A vencer')
    expect(row).toHaveTextContent('vence 28/12/2026')
    expect(await screen.findByText('Despesa registrada')).toBeInTheDocument()
  })

  it('registra uma transferência sem categoria, entre contas diferentes', async () => {
    seed()
    const user = userEvent.setup()
    renderApp(URL)
    await user.click(await screen.findByRole('button', { name: 'Nova movimentação' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova movimentação' })
    await user.click(within(dialog).getByRole('radio', { name: 'Transferência' }))
    expect(within(dialog).queryByRole('combobox', { name: 'Categoria' })).not.toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Valor'), '200,00')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Saque')
    await pick(user, 'Sai de', 'Nubank')
    await pick(user, 'Entra em', 'Carteira')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar transferência' }))

    await waitFor(() => expect(fakeState.transactions).toHaveLength(1))
    expect(fakeState.transactions[0]).toMatchObject({
      type: 'transfer',
      status: 'paid',
      paid_on: '2026-12-24',
      account_id: 'acc-1',
      destination_account_id: 'acc-2',
      category_id: null,
    })
  })

  it('valida no cliente e não envia', async () => {
    seed()
    const user = userEvent.setup()
    renderApp(URL)
    await user.click(await screen.findByRole('button', { name: 'Nova movimentação' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova movimentação' })
    await user.type(within(dialog).getByLabelText('Valor'), '0')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar despesa' }))

    expect(within(dialog).getByLabelText('Valor')).toHaveAccessibleDescription(
      'O valor precisa ser maior que zero.',
    )
    expect(within(dialog).getByLabelText('Descrição')).toHaveAccessibleDescription(
      'Informe uma descrição.',
    )
    expect(within(dialog).getByRole('combobox', { name: 'Categoria' })).toHaveAccessibleDescription(
      'Escolha uma categoria.',
    )
    expect(fakeState.transactions).toHaveLength(0)
  })

  it('mostra o erro do servidor sem fechar o formulário', async () => {
    seed()
    fakeState.transactionWriteError = {
      code: '22023',
      message: 'A conta escolhida está arquivada.',
    }
    const user = userEvent.setup()
    renderApp(URL)
    await user.click(await screen.findByRole('button', { name: 'Nova movimentação' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova movimentação' })
    await user.click(within(dialog).getByRole('radio', { name: 'Receita' }))
    await user.type(within(dialog).getByLabelText('Valor'), '10,00')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Pix')
    await pick(user, 'Entra em', 'Nubank')
    await pick(user, 'Categoria', 'Salário')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar receita' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'A conta escolhida está arquivada.',
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('marca uma pendência como paga hoje', async () => {
    seed()
    fakeState.transactions = [
      makeTransaction({
        id: 'tx-luz',
        description: 'Conta de luz',
        category_id: 'cat-moradia',
        status: 'pending',
        paid_on: null,
        due_on: '2026-12-24',
      }),
    ]
    const user = userEvent.setup()
    renderApp(URL)
    const row = await screen.findByRole('listitem', { name: 'Conta de luz' })
    expect(row).toHaveTextContent('Vence hoje')

    await user.click(within(row).getByRole('button', { name: 'Ações de “Conta de luz”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Marcar como paga' }))

    expect(await screen.findByText('Marcada como paga hoje')).toBeInTheDocument()
    expect(fakeState.transactions[0]).toMatchObject({ status: 'paid', paid_on: '2026-12-24' })
    expect(screen.getByRole('listitem', { name: 'Conta de luz' })).toHaveTextContent('Paga')
  })

  it('cancela com confirmação: some dos totais e continua na lista', async () => {
    seed()
    fakeState.transactions = [
      makeTransaction({
        description: 'Mercado',
        amount_cents: 35025,
        category_id: 'cat-mercado',
        paid_on: '2026-12-20',
      }),
    ]
    const user = userEvent.setup()
    renderApp(URL)
    const row = await screen.findByRole('listitem', { name: 'Mercado' })
    await user.click(within(row).getByRole('button', { name: 'Ações de “Mercado”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Cancelar lançamento' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Cancelar “Mercado”?' })
    expect(dialog).toHaveTextContent('R$ 350,25')
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar lançamento' }))

    expect(await screen.findByText('Lançamento cancelado')).toBeInTheDocument()
    expect(fakeState.transactions[0].status).toBe('canceled')
    expect(screen.getByRole('listitem', { name: 'Mercado' })).toHaveTextContent('Cancelada')
    expect(screen.getByRole('region', { name: 'Resumo do mês' })).toHaveTextContent('PagoR$ 0,00')
  })

  it('edita sem trocar o tipo e preenche o valor no formato pt-BR', async () => {
    seed()
    fakeState.transactions = [
      makeTransaction({
        description: 'Mercado',
        amount_cents: 123456,
        category_id: 'cat-mercado',
        paid_on: '2026-12-20',
      }),
    ]
    const user = userEvent.setup()
    renderApp(URL)
    const row = await screen.findByRole('listitem', { name: 'Mercado' })
    await user.click(within(row).getByRole('button', { name: 'Ações de “Mercado”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Editar' }))

    const dialog = await screen.findByRole('dialog', { name: 'Editar despesa' })
    expect(within(dialog).queryByRole('radiogroup')).not.toBeInTheDocument()
    const amount = within(dialog).getByLabelText('Valor')
    expect(amount).toHaveValue('1.234,56')
    await user.clear(amount)
    await user.type(amount, '99,90')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }))

    expect(await screen.findByText('Movimentação atualizada')).toBeInTheDocument()
    expect(fakeState.transactions[0]).toMatchObject({ amount_cents: 9990, type: 'expense' })
  })

  it('filtra por tipo e navega entre meses pelo endereço', async () => {
    seed()
    fakeState.transactions = [
      makeTransaction({
        type: 'income',
        description: 'Salário',
        category_id: 'cat-salario',
        paid_on: '2026-12-05',
      }),
      makeTransaction({
        description: 'Mercado',
        category_id: 'cat-mercado',
        paid_on: '2026-12-06',
      }),
      makeTransaction({ description: 'Feira', category_id: 'cat-mercado', paid_on: '2026-11-10' }),
    ]
    const user = userEvent.setup()
    const { router } = renderApp(URL)
    await screen.findByRole('listitem', { name: 'Salário' })

    await user.click(screen.getByRole('radio', { name: 'Receitas' }))
    expect(screen.queryByRole('listitem', { name: 'Mercado' })).not.toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: 'Salário' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(await screen.findByRole('heading', { name: 'novembro de 2026' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?mes=2026-11')
    expect(await screen.findByRole('listitem', { name: 'Feira' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Voltar para o mês atual' }))
    expect(await screen.findByRole('heading', { name: 'dezembro de 2026' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
  })

  it('busca no mês por descrição, categoria ou conta, sem acentos', async () => {
    seed()
    fakeState.transactions = [
      makeTransaction({
        description: 'Conta de água',
        category_id: 'cat-moradia',
        paid_on: '2026-12-05',
      }),
      makeTransaction({ description: 'Feira', category_id: 'cat-mercado', paid_on: '2026-12-06' }),
      makeTransaction({
        type: 'transfer',
        description: 'Reserva',
        destination_account_id: 'acc-2',
        paid_on: '2026-12-07',
      }),
    ]
    const user = userEvent.setup()
    renderApp(URL)
    await screen.findByRole('listitem', { name: 'Feira' })

    const search = screen.getByRole('searchbox', { name: 'Buscar neste mês' })
    await user.type(search, 'AGUA')
    expect(screen.getByRole('listitem', { name: 'Conta de água' })).toBeInTheDocument()
    expect(screen.queryByRole('listitem', { name: 'Feira' })).not.toBeInTheDocument()

    await user.clear(search)
    await user.type(search, 'mercado')
    expect(screen.getByRole('listitem', { name: 'Feira' })).toBeInTheDocument()

    await user.clear(search)
    await user.type(search, 'carteira')
    expect(screen.getByRole('listitem', { name: 'Reserva' })).toBeInTheDocument()
    expect(screen.queryByRole('listitem', { name: 'Feira' })).not.toBeInTheDocument()

    await user.clear(search)
    await user.type(search, 'xyz')
    expect(screen.getByText(/Nenhuma movimentação com esses filtros/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(search).toHaveValue('')
    for (const name of ['Conta de água', 'Feira', 'Reserva'])
      expect(screen.getByRole('listitem', { name })).toBeInTheDocument()
  })

  it('erro ao carregar oferece tentar novamente', async () => {
    seed()
    fakeState.transactionsLoadError = true
    const user = userEvent.setup()
    renderApp(URL)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as movimentações',
    )
    fakeState.transactionsLoadError = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText('Nada lançado em dezembro de 2026')).toBeInTheDocument()
  })
})
