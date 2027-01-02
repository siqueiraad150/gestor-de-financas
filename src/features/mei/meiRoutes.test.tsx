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

const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()

beforeEach(() => {
  // "Hoje" = 15/03/2027 às 12h em São Paulo.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-03-15T15:00:00Z'))
})
afterEach(() => vi.useRealTimers())

function seedMei() {
  fakeState.session = makeSession()
  fakeState.workspaces = [makeWorkspace('mei')]
  fakeState.accounts = [makeAccount({ id: 'bank', name: 'Conta PJ', workspace_id: 'ws-mei' })]
  fakeState.categories = [
    makeCategory({ id: 'cat-vendas', name: 'Vendas', kind: 'income', workspace_id: 'ws-mei' }),
    makeCategory({
      id: 'cat-material',
      name: 'Material',
      kind: 'expense',
      workspace_id: 'ws-mei',
    }),
  ]
}

async function pick(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('navegação do MEI', () => {
  it('mostra os módulos do MEI e agrupa o fiscal', async () => {
    const user = userEvent.setup()
    seedMei()
    renderApp('/app/ws-mei')
    const nav = await screen.findByRole('navigation', { name: 'Módulos' })
    expect(
      Array.from(nav.querySelectorAll<HTMLElement>(':scope > a, :scope > button')).map(
        (e) => e.getAttribute('aria-label') ?? e.textContent,
      ),
    ).toEqual([
      'Visão geral',
      'Movimentações',
      'Clientes',
      'Contas e caixas',
      'Fiscal',
      'Configurações',
    ])
    await user.click(within(nav).getByRole('button', { name: 'Fiscal' }))
    const menu = await screen.findByRole('menu')
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((i) => i.querySelector('span > span')?.textContent),
    ).toEqual(['Notas fiscais', 'Faturamento', 'Obrigações', 'Relatórios fiscais'])
  })

  it('módulo do MEI aberto no Pessoal volta para a visão geral', async () => {
    fakeState.session = makeSession()
    fakeState.workspaces = [makeWorkspace('personal')]
    const { router } = renderApp('/app/ws-personal/clientes')
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/ws-personal'))
  })
})

describe('clientes', () => {
  it('cadastra cliente e recusa CPF inválido', async () => {
    const user = userEvent.setup()
    seedMei()
    renderApp('/app/ws-mei/clientes')
    await user.click(await screen.findByRole('button', { name: 'Novo cliente' }))
    await user.type(screen.getByLabelText('Nome'), 'Maria Lima')
    await user.type(screen.getByLabelText('CPF (opcional)'), '529.982.247-24')
    await user.click(screen.getByRole('button', { name: 'Cadastrar cliente' }))
    expect(await screen.findByText(/CPF inválido/)).toBeInTheDocument()
    await user.clear(screen.getByLabelText('CPF (opcional)'))
    await user.type(screen.getByLabelText('CPF (opcional)'), '529.982.247-25')
    await user.click(screen.getByRole('button', { name: 'Cadastrar cliente' }))
    expect(await screen.findByRole('listitem', { name: 'Maria Lima' })).toBeInTheDocument()
    expect(fakeState.mei.clients[0]).toMatchObject({ name: 'Maria Lima', document: '52998224725' })
  })
})

describe('recebimentos', () => {
  it('PIX importado fica “a classificar” e não conta no faturamento até ser classificado', async () => {
    const user = userEvent.setup()
    seedMei()
    fakeState.transactions = [
      makeTransaction({
        id: 'pix',
        workspace_id: 'ws-mei',
        type: 'income',
        description: 'PIX recebido',
        amount_cents: 120000,
        account_id: 'bank',
        category_id: 'cat-vendas',
        occurred_on: '2027-03-10',
        paid_on: '2027-03-10',
        payment_method: 'pix',
      }),
    ]
    renderApp('/app/ws-mei/recebimentos')
    const row = await screen.findByRole('listitem', { name: /PIX recebido/ })
    expect(within(row).getByText('A classificar')).toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: 'Ações de “PIX recebido”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Classificar recebimento' }))
    await pick(user, 'Natureza do recebimento', 'Prestação de serviços')
    await user.click(screen.getByRole('button', { name: 'Salvar classificação' }))
    await waitFor(() => expect(fakeState.transactions[0].revenue_kind).toBe('services'))
  })

  it('faturamento soma só venda e serviço e mostra o limite com a fonte', async () => {
    seedMei()
    const income = (id: string, amount: number, kind: 'services' | 'own_funds' | null) =>
      makeTransaction({
        id,
        workspace_id: 'ws-mei',
        type: 'income',
        amount_cents: amount,
        account_id: 'bank',
        category_id: 'cat-vendas',
        occurred_on: '2027-02-10',
        paid_on: '2027-02-10',
        revenue_kind: kind,
      })
    fakeState.transactions = [
      income('a', 500000, 'services'),
      income('b', 300000, 'own_funds'),
      income('c', 10000, null),
      makeTransaction({
        workspace_id: 'ws-mei',
        type: 'income',
        status: 'pending',
        paid_on: null,
        due_on: '2027-03-20',
        amount_cents: 999900,
        account_id: 'bank',
        category_id: 'cat-vendas',
        revenue_kind: 'services',
      }),
    ]
    renderApp('/app/ws-mei/faturamento')
    const meter = await screen.findByRole('meter', {
      name: 'Faturamento em relação ao limite anual',
    })
    expect(meter).toBeInTheDocument()
    // R$ 5.000 de R$ 110.000 → 4%; pendente e dinheiro próprio ficam fora.
    expect(screen.getByText('4%')).toBeInTheDocument()
    expect(screen.getByText(/LC nº 238\/2026/)).toBeInTheDocument()
    expect(screen.getByText(/1 recebimento/)).toBeInTheDocument()
  })
})

describe('obrigações', () => {
  it('lista o DAS de cada mês e marca como pago', async () => {
    const user = userEvent.setup()
    seedMei()
    renderApp('/app/ws-mei/obrigacoes')
    const jan = await screen.findByRole('listitem', { name: 'DAS de janeiro de 2027' })
    expect(norm(jan.textContent)).toContain('Vence 20/02/2027')
    expect(norm(jan.textContent)).toContain('Vencido')
    const fev = screen.getByRole('listitem', { name: 'DAS de fevereiro de 2027' })
    expect(norm(fev.textContent)).toContain('Vence em breve')
    await user.click(within(jan).getByRole('button', { name: 'Paguei' }))
    await user.type(screen.getByLabelText('Valor pago (opcional)'), '75,90')
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    await waitFor(() =>
      expect(fakeState.mei.mei_obligations[0]).toMatchObject({
        kind: 'das',
        reference_on: '2027-01-01',
        due_on: '2027-02-20',
        done_on: '2027-03-15',
        amount_cents: 7590,
      }),
    )
    expect(
      norm((await screen.findByRole('listitem', { name: 'DAS de janeiro de 2027' })).textContent),
    ).toContain('Pago em 15/03/2027')
  })
})

describe('notas fiscais', () => {
  it('registra a nota emitida no emissor oficial', async () => {
    const user = userEvent.setup()
    seedMei()
    renderApp('/app/ws-mei/notas-fiscais')
    await user.click(
      (await screen.findAllByRole('button', { name: 'Registrar nota' }))[0] as HTMLElement,
    )
    await user.type(screen.getByLabelText('Número'), '42')
    await user.type(screen.getByLabelText('Valor da nota'), '1.500,00')
    await user.click(screen.getByRole('button', { name: 'Registrar nota' }))
    expect(await screen.findByRole('listitem', { name: 'NFS-e nº 42' })).toBeInTheDocument()
    expect(fakeState.mei.fiscal_notes[0]).toMatchObject({
      number: '42',
      amount_cents: 150000,
      status: 'issued',
    })
  })
})

describe('estorno', () => {
  it('estorna parte de uma despesa paga, com vínculo à original', async () => {
    const user = userEvent.setup()
    seedMei()
    fakeState.transactions = [
      makeTransaction({
        id: 'orig',
        workspace_id: 'ws-mei',
        description: 'Compra de material',
        amount_cents: 10000,
        account_id: 'bank',
        category_id: 'cat-material',
        occurred_on: '2027-03-10',
        paid_on: '2027-03-10',
      }),
    ]
    renderApp('/app/ws-mei/despesas')
    await user.click(await screen.findByRole('button', { name: 'Ações de “Compra de material”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Estornar' }))
    const amount = screen.getByLabelText('Valor do estorno')
    await user.clear(amount)
    await user.type(amount, '30,00')
    await user.click(screen.getByRole('button', { name: 'Registrar estorno' }))
    await waitFor(() => expect(fakeState.transactions).toHaveLength(2))
    expect(fakeState.transactions[1]).toMatchObject({
      reversal_of_id: 'orig',
      amount_cents: 3000,
      type: 'expense',
    })
  })
})

describe('contas a pagar', () => {
  it('agrupa pendências e dá baixa com um clique', async () => {
    const user = userEvent.setup()
    fakeState.session = makeSession()
    fakeState.workspaces = [makeWorkspace('personal')]
    fakeState.accounts = [makeAccount({ id: 'acc-1' })]
    fakeState.categories = [makeCategory({ id: 'cat-casa', kind: 'expense' })]
    fakeState.transactions = [
      makeTransaction({
        description: 'Internet',
        status: 'pending',
        paid_on: null,
        due_on: '2027-03-14',
        occurred_on: '2027-03-01',
        category_id: 'cat-casa',
        amount_cents: 9990,
      }),
    ]
    renderApp('/app/ws-personal/contas-a-pagar')
    expect(await screen.findByRole('heading', { name: /Vencidas/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Paga hoje: Internet' }))
    await waitFor(() =>
      expect(fakeState.transactions[0]).toMatchObject({ status: 'paid', paid_on: '2027-03-15' }),
    )
  })
})

describe('importar extrato', () => {
  it('lê o CSV, dá baixa na pendência igual e cria o resto', async () => {
    const user = userEvent.setup()
    seedMei()
    fakeState.transactions = [
      makeTransaction({
        id: 'aluguel',
        workspace_id: 'ws-mei',
        description: 'Aluguel da sala',
        status: 'pending',
        paid_on: null,
        due_on: '2027-03-05',
        occurred_on: '2027-03-01',
        account_id: 'bank',
        category_id: 'cat-material',
        amount_cents: 80000,
      }),
    ]
    renderApp('/app/ws-mei/movimentacoes/importar')
    const csv = 'Data;Descrição;Valor\n06/03/2027;Aluguel;-800,00\n07/03/2027;PIX Maria;150,00\n'
    const file = new File([csv], 'extrato.csv', { type: 'text/csv' })
    await user.upload(await screen.findByLabelText('Arquivo do banco'), file)
    expect(await screen.findByText('Dá baixa em: Aluguel da sala')).toBeInTheDocument()
    expect(screen.getByText('Nova')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Importar 2 linha(s)' }))
    await waitFor(() => expect(fakeState.transactions).toHaveLength(2))
    expect(fakeState.transactions[0]).toMatchObject({
      status: 'paid',
      paid_on: '2027-03-06',
      import_ref: 'csv:2027-03-06:-80000:aluguel:1',
    })
    // Recebimento importado no MEI: pago, sem natureza (a classificar).
    expect(fakeState.transactions[1]).toMatchObject({
      type: 'income',
      status: 'paid',
      amount_cents: 15000,
      category_id: 'cat-vendas',
      revenue_kind: null,
    })
  })
})

describe('seus dados (LGPD)', () => {
  it('exclui a conta só depois de digitar EXCLUIR', async () => {
    const user = userEvent.setup()
    seedMei()
    const { router } = renderApp('/app/ws-mei/configuracoes')
    await user.click(await screen.findByRole('button', { name: 'Excluir conta' }))
    const confirm = screen.getByRole('button', { name: 'Excluir tudo' })
    expect(confirm).toBeDisabled()
    await user.type(screen.getByLabelText('Confirmação'), 'EXCLUIR')
    await user.click(confirm)
    await waitFor(() => expect(fakeState.accountDeleted).toBe(true))
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'))
  })
})
