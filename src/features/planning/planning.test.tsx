import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fakeState,
  makeAccount,
  makeBudget,
  makeCategory,
  makeContribution,
  makeGoal,
  makeSession,
  makeTransaction,
  makeWorkspace,
} from '@/test/fakeSupabase'
import { renderApp } from '@/test/renderApp'

const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ')

beforeEach(() => {
  // "Hoje" = 24/12/2026.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-24T15:00:00Z'))
})
afterEach(() => vi.useRealTimers())

function seed() {
  fakeState.session = makeSession()
  fakeState.workspaces = [makeWorkspace('personal')]
  fakeState.accounts = [
    makeAccount({ id: 'bank', name: 'Corrente', initial_balance_cents: 300000 }),
    makeAccount({
      id: 'savings',
      name: 'Reserva viagem',
      kind: 'savings',
      initial_balance_cents: 150000,
    }),
    makeAccount({
      id: 'card',
      name: 'Nubank',
      kind: 'credit_card',
      card_closing_day: 3,
      card_due_day: 10,
    }),
  ]
  fakeState.categories = [
    makeCategory({ id: 'cat-food', name: 'Alimentação', kind: 'expense' }),
    makeCategory({ id: 'cat-fun', name: 'Lazer', kind: 'expense' }),
    makeCategory({ id: 'cat-salary', name: 'Salário', kind: 'income' }),
  ]
  // Exemplo aprovado: R$ 650 pagos (um deles no cartão) e R$ 100 pendentes em Alimentação.
  fakeState.transactions = [
    makeTransaction({ amount_cents: 50000, account_id: 'bank', category_id: 'cat-food' }),
    makeTransaction({
      amount_cents: 15000,
      account_id: 'card',
      category_id: 'cat-food',
      occurred_on: '2026-12-12',
      paid_on: '2026-12-12',
      invoice_on: '2027-01-10',
    }),
    makeTransaction({
      amount_cents: 10000,
      account_id: 'bank',
      category_id: 'cat-food',
      status: 'pending',
      paid_on: null,
      due_on: '2026-12-28',
    }),
    // Transferência e receita não entram.
    makeTransaction({
      type: 'transfer',
      account_id: 'bank',
      destination_account_id: 'savings',
      amount_cents: 70000,
    }),
    makeTransaction({
      type: 'income',
      account_id: 'bank',
      category_id: 'cat-salary',
      amount_cents: 500000,
    }),
  ]
}

async function pick(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  option: string | RegExp,
) {
  await user.click(screen.getByRole('combobox', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('orçamento', () => {
  it('define um limite e mostra gasto pago, pendente à parte e o que sobra', async () => {
    seed()
    const user = userEvent.setup()
    renderApp('/app/ws-personal/planejamento')
    const modules = await screen.findByRole('navigation', { name: 'Módulos' })
    expect(within(modules).getByRole('link', { name: 'Planejamento' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(
      await screen.findByRole('heading', { name: 'Nenhum limite em dezembro de 2026' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Definir primeiro limite' }))

    const dialog = await screen.findByRole('dialog', { name: 'Definir limite mensal' })
    expect(text(dialog)).toContain('Vale a partir de dezembro de 2026 e nos meses seguintes')
    await pick(user, 'Categoria', 'Alimentação')
    // Só categorias de despesa são oferecidas.
    await user.type(within(dialog).getByLabelText('Limite por mês'), '800,00')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar limite' }))

    const row = await screen.findByRole('listitem', { name: 'Alimentação' })
    expect(text(row)).toContain('R$ 650,00 de R$ 800,00 (81%)')
    expect(text(row)).toContain('Perto do limite')
    expect(text(row)).toContain('Sobram R$ 150,00')
    expect(text(row)).toContain('R$ 100,00 a pagar; se pagar, sobram R$ 50,00')
    expect(fakeState.budgets).toMatchObject([
      { category_id: 'cat-food', effective_from: '2026-12-01', limit_cents: 80000 },
    ])
    const summary = screen.getByRole('region', { name: 'Resumo do orçamento' })
    expect(text(summary)).toMatch(/Orçado no mês\s*R\$ 800,00/)
    expect(text(summary)).toMatch(/Gasto \(pago\)\s*R\$ 650,00/)
  })

  it('oferece só categorias de despesa', async () => {
    seed()
    const user = userEvent.setup()
    renderApp('/app/ws-personal/planejamento')
    await user.click(await screen.findByRole('button', { name: 'Definir primeiro limite' }))
    await user.click(screen.getByRole('combobox', { name: 'Categoria' }))
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(options).toEqual(['Alimentação', 'Lazer'])
  })

  it('alterar num mês vale dali em diante; meses anteriores mantêm o limite', async () => {
    seed()
    fakeState.budgets = [
      makeBudget({ category_id: 'cat-food', effective_from: '2026-11-01', limit_cents: 80000 }),
    ]
    const user = userEvent.setup()
    renderApp('/app/ws-personal/planejamento?mes=2027-01')
    const row = await screen.findByRole('listitem', { name: 'Alimentação' })
    expect(text(row)).toContain('R$ 0,00 de R$ 800,00 (0%)')

    await user.click(within(row).getByRole('button', { name: 'Ações de “Alimentação”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Alterar limite' }))
    const dialog = await screen.findByRole('dialog', { name: 'Alterar limite de “Alimentação”' })
    const input = within(dialog).getByLabelText('Limite por mês')
    await user.clear(input)
    await user.type(input, '1.000,00')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar limite' }))

    await waitFor(() =>
      expect(text(screen.getByRole('listitem', { name: 'Alimentação' }))).toContain(
        'de R$ 1.000,00',
      ),
    )
    expect(fakeState.budgets.map((b) => [b.effective_from, b.limit_cents])).toEqual([
      ['2026-11-01', 80000],
      ['2027-01-01', 100000],
    ])

    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(text(await screen.findByRole('listitem', { name: 'Alimentação' }))).toContain(
      'R$ 650,00 de R$ 800,00',
    )
  })

  it('remover o limite grava "sem limite" a partir do mês', async () => {
    seed()
    fakeState.budgets = [
      makeBudget({ category_id: 'cat-food', effective_from: '2026-12-01', limit_cents: 50000 }),
    ]
    const user = userEvent.setup()
    renderApp('/app/ws-personal/planejamento')
    const row = await screen.findByRole('listitem', { name: 'Alimentação' })
    expect(text(row)).toContain('Estourou')
    expect(text(row)).toContain('Passou R$ 150,00 do limite')
    await user.click(within(row).getByRole('button', { name: 'Ações de “Alimentação”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Remover limite' }))
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Remover limite' }))
    expect(
      await screen.findByRole('heading', { name: 'Nenhum limite em dezembro de 2026' }),
    ).toBeInTheDocument()
    expect(fakeState.budgets[0].limit_cents).toBeNull()
  })
})

describe('metas', () => {
  it('cria meta do zero e mostra o plano mês a mês', async () => {
    seed()
    const user = userEvent.setup()
    renderApp('/app/ws-personal/planejamento/metas')
    await user.click(await screen.findByRole('button', { name: 'Criar meta' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova meta' })
    await user.type(within(dialog).getByLabelText('Nome'), 'Viagem')
    await user.type(within(dialog).getByLabelText('Quanto juntar'), '6.000,00')
    fireEvent.change(within(dialog).getByLabelText('Até quando'), { target: { value: '2027-12' } })
    expect(text(dialog)).toContain(
      'Plano de 13 meses, de dezembro de 2026 a dezembro de 2027: 12 × R$ 461,54 e o último de R$ 461,52.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Criar meta' }))

    const card = await screen.findByRole('listitem', { name: 'Viagem' })
    expect(text(card)).toContain('R$ 0,00 de R$ 6.000,00 (0%)')
    expect(text(card)).toContain('Este mês: R$ 0,00 de R$ 461,54')
    expect(text(card)).toContain('Pendente')
    expect(fakeState.goals).toMatchObject([
      {
        name: 'Viagem',
        target_cents: 600000,
        target_month: '2027-12-01',
        initial_cents: 0,
        plan_total_cents: 600000,
      },
    ])
  })

  it('com valor que já tem: o plano distribui só o que falta', async () => {
    seed()
    const user = userEvent.setup()
    renderApp('/app/ws-personal/planejamento/metas')
    await user.click(await screen.findByRole('button', { name: 'Criar meta' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova meta' })
    await user.type(within(dialog).getByLabelText('Nome'), 'Viagem')
    await user.type(within(dialog).getByLabelText('Quanto juntar'), '6.000,00')
    fireEvent.change(within(dialog).getByLabelText('Até quando'), { target: { value: '2027-12' } })
    await user.click(within(dialog).getByRole('radio', { name: 'Já tenho um valor' }))
    await user.type(within(dialog).getByLabelText('Quanto você já tem'), '1.000,00')
    expect(text(dialog)).toContain('12 × R$ 384,62 e o último de R$ 384,56')
    await user.click(within(dialog).getByRole('button', { name: 'Criar meta' }))
    const card = await screen.findByRole('listitem', { name: 'Viagem' })
    expect(text(card)).toContain('R$ 1.000,00 de R$ 6.000,00 (16%)')
    expect(fakeState.goals[0]).toMatchObject({ initial_cents: 100000, plan_total_cents: 500000 })
  })

  it('guardar só na meta não lança movimentação', async () => {
    seed()
    fakeState.goals = [makeGoal({ id: 'g1', name: 'Viagem', target_cents: 600000 })]
    const before = fakeState.transactions.length
    const user = userEvent.setup()
    renderApp('/app/ws-personal/planejamento/metas')
    const card = await screen.findByRole('listitem', { name: 'Viagem' })
    await user.click(within(card).getByRole('button', { name: 'Guardar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Guardar em “Viagem”' })
    expect(within(dialog).getByLabelText('Valor')).toHaveValue('461,54')
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(text(screen.getByRole('listitem', { name: 'Viagem' }))).toContain(
        'Este mês: R$ 461,54 de R$ 461,54',
      ),
    )
    expect(text(screen.getByRole('listitem', { name: 'Viagem' }))).toContain('Guardado')
    expect(fakeState.contributions).toMatchObject([
      { goal_id: 'g1', amount_cents: 46154, contributed_on: '2026-12-24', transfer_id: null },
    ])
    expect(fakeState.transactions).toHaveLength(before)
  })

  it('guardar com transferência lança a transferência entre as contas', async () => {
    seed()
    fakeState.goals = [makeGoal({ id: 'g1', name: 'Viagem', target_cents: 600000 })]
    const user = userEvent.setup()
    renderApp('/app/ws-personal/planejamento/metas')
    const card = await screen.findByRole('listitem', { name: 'Viagem' })
    await user.click(within(card).getByRole('button', { name: 'Guardar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Guardar em “Viagem”' })
    await user.click(within(dialog).getByRole('switch', { name: /Também lançar transferência/ }))
    await pick(user, 'Sai de', 'Corrente')
    // Cartão não aparece como opção.
    await user.click(screen.getByRole('combobox', { name: 'Vai para' }))
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
      'Corrente',
      'Reserva viagem',
    ])
    await user.click(screen.getByRole('option', { name: 'Reserva viagem' }))
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(fakeState.contributions).toHaveLength(1))
    const transfer = fakeState.transactions.find(
      (t) => t.id === fakeState.contributions[0].transfer_id,
    )
    expect(transfer).toMatchObject({
      type: 'transfer',
      status: 'paid',
      description: 'Meta: Viagem',
      amount_cents: 46154,
      account_id: 'bank',
      destination_account_id: 'savings',
    })
  })

  it('página do plano: mês atrasado, sugestão recalculada e desfazer depósito', async () => {
    seed()
    // Plano de R$ 6.000 de nov/2026 a out/2027 (12 × R$ 500). Em novembro guardou só R$ 200.
    fakeState.goals = [
      makeGoal({
        id: 'g1',
        name: 'Viagem',
        target_cents: 600000,
        target_month: '2027-10-01',
        plan_start_month: '2026-11-01',
        plan_total_cents: 600000,
      }),
    ]
    fakeState.contributions = [
      makeContribution({
        id: 'c1',
        goal_id: 'g1',
        amount_cents: 20000,
        contributed_on: '2026-11-20',
      }),
    ]
    const user = userEvent.setup()
    renderApp('/app/ws-personal/planejamento/metas/g1')
    const table = await screen.findByRole('table')
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(13)
    expect(text(rows[1])).toMatch(/novembro de 2026\s*R\$ 500,00\s*R\$ 200,00\s*Atrasado/)
    expect(text(rows[2])).toContain('este mês')
    expect(text(rows[2])).toContain('Pendente')
    // Faltam R$ 5.800 de dez a out (11 meses) → R$ 527,28.
    const summary = screen.getByRole('region', { name: 'Resumo da meta' })
    expect(text(summary)).toContain(
      'Para chegar no prazo, guarde R$ 527,28 por mês daqui em diante.',
    )

    await user.click(screen.getByRole('button', { name: 'Desfazer depósito de 20/11/2026' }))
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Desfazer depósito' }))
    await waitFor(() => expect(fakeState.contributions[0].canceled_at).not.toBeNull())
    expect(text(await screen.findByRole('listitem', { name: 'Depósito de 20/11/2026' }))).toContain(
      'Desfeito',
    )
  })

  it('concluir move para o histórico e reativar traz de volta', async () => {
    seed()
    fakeState.goals = [
      makeGoal({ id: 'g1', name: 'Viagem', target_cents: 100000, initial_cents: 100000 }),
    ]
    const user = userEvent.setup()
    renderApp('/app/ws-personal/planejamento/metas')
    const card = await screen.findByRole('listitem', { name: 'Viagem' })
    expect(text(card)).toContain('Alcançada')
    await user.click(within(card).getByRole('button', { name: 'Ações de “Viagem”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Concluir meta' }))
    const history = await screen.findByRole('region', { name: 'Concluídas e arquivadas (1)' })
    expect(text(history)).toContain('Concluída')
    await user.click(within(history).getByRole('button', { name: 'Reativar Viagem' }))
    expect(await screen.findByRole('listitem', { name: 'Viagem' })).toBeInTheDocument()
    expect(fakeState.goals[0].completed_at).toBeNull()
  })
})

describe('visão geral', () => {
  it('mostra as categorias estouradas ou perto do limite', async () => {
    seed()
    fakeState.budgets = [
      makeBudget({ category_id: 'cat-food', effective_from: '2026-12-01', limit_cents: 60000 }),
      makeBudget({ category_id: 'cat-fun', effective_from: '2026-12-01', limit_cents: 20000 }),
    ]
    renderApp('/app/ws-personal')
    const panel = await screen.findByRole('region', { name: 'Orçamento de dezembro de 2026' })
    const items = within(panel).getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(text(items[0])).toContain('Alimentação')
    expect(text(items[0])).toContain('Estourou')
    expect(text(items[0])).toContain('passou R$ 50,00')
  })

  it('no MEI não aparece (Planejamento é só do Pessoal)', async () => {
    seed()
    fakeState.workspaces = [makeWorkspace('mei')]
    fakeState.accounts = [makeAccount({ id: 'mei-bank', workspace_id: 'ws-mei', name: 'Caixa' })]
    renderApp('/app/ws-mei')
    await screen.findByRole('heading', { level: 1 })
    await screen.findByText(/Saldo atual/)
    expect(screen.queryByRole('region', { name: /Orçamento de/ })).not.toBeInTheDocument()
  })
})
