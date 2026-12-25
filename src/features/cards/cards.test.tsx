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

const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ')

beforeEach(() => {
  // "Hoje" = 24/12/2026. Cartão fecha dia 3 e vence dia 10: compras de hoje → fatura 10/01/2027.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-24T15:00:00Z'))
})
afterEach(() => vi.useRealTimers())

function seed({ withCard = true } = {}) {
  fakeState.session = makeSession()
  fakeState.workspaces = [makeWorkspace('personal')]
  fakeState.accounts = [makeAccount({ id: 'bank', name: 'Corrente' })]
  if (withCard) {
    fakeState.accounts.push(
      makeAccount({
        id: 'card',
        name: 'Nubank',
        kind: 'credit_card',
        card_closing_day: 3,
        card_due_day: 10,
        card_limit_cents: 500000,
      }),
    )
  }
  fakeState.categories = [
    makeCategory({ id: 'cat-mercado', name: 'Mercado', kind: 'expense' }),
    makeCategory({ id: 'cat-salario', name: 'Salário', kind: 'income' }),
  ]
}

/** Compra de novembro: fatura que venceu em 10/12 (já vencida em 24/12). */
function novemberPurchase(amount = 150000) {
  return makeTransaction({
    description: 'Passagem',
    amount_cents: amount,
    account_id: 'card',
    category_id: 'cat-mercado',
    occurred_on: '2026-11-20',
    paid_on: '2026-11-20',
    invoice_on: '2026-12-10',
  })
}

async function pick(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  option: string | RegExp,
) {
  await user.click(screen.getByRole('combobox', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('cartões', () => {
  it('fica na navegação do Pessoal e cadastra um cartão com prévia da fatura', async () => {
    seed({ withCard: false })
    const user = userEvent.setup()
    renderApp('/app/ws-personal/cartoes')
    const modules = await screen.findByRole('navigation', { name: 'Módulos' })
    expect(within(modules).getByRole('link', { name: 'Cartões' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await user.click(await screen.findByRole('button', { name: 'Cadastrar cartão' }))

    const dialog = await screen.findByRole('dialog', { name: 'Novo cartão' })
    await user.type(within(dialog).getByLabelText('Nome'), 'Nubank')
    await user.type(within(dialog).getByLabelText('Dia do fechamento'), '3')
    await user.type(within(dialog).getByLabelText('Dia do vencimento'), '10')
    await user.type(within(dialog).getByLabelText('Limite (opcional)'), '5.000,00')
    expect(text(dialog)).toContain(
      'Compras feitas até 02/01/2027 entram na fatura que vence em 10/01/2027.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Cadastrar cartão' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fakeState.accounts.at(-1)).toMatchObject({
      name: 'Nubank',
      kind: 'credit_card',
      initial_balance_cents: 0,
      card_closing_day: 3,
      card_due_day: 10,
      card_limit_cents: 500000,
    })
    const card = await screen.findByRole('listitem', { name: 'Nubank' })
    expect(text(card)).toContain('Fecha dia 3 · vence dia 10')
    expect(text(card)).toContain('Disponível R$ 5.000,00')
  })

  it('compra no cartão: sem "pendente", cai na fatura 10/01 e o saldo da conta não muda', async () => {
    seed()
    const user = userEvent.setup()
    renderApp('/app/ws-personal/cartoes/card')
    await user.click(await screen.findByRole('button', { name: 'Nova compra' }))

    const dialog = await screen.findByRole('dialog', { name: 'Nova movimentação' })
    expect(within(dialog).queryByRole('switch', { name: 'Já foi paga?' })).toBeNull()
    expect(text(dialog)).toContain('entra na fatura que vence em 10/01/2027')
    await user.type(within(dialog).getByLabelText('Valor'), '300,00')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Mercado')
    await pick(user, 'Categoria', 'Mercado')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar despesa' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fakeState.transactions[0]).toMatchObject({
      type: 'expense',
      status: 'paid',
      account_id: 'card',
      paid_on: '2026-12-24',
      invoice_on: '2027-01-10',
    })
    const strip = await screen.findByRole('region', { name: 'Resumo da fatura' })
    await waitFor(() => expect(text(strip)).toContain('Total da faturaR$ 300,00'))
    expect(screen.getByRole('heading', { name: 'Fatura de janeiro de 2027' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('navigation', { name: 'Fatura' })).getByText('Aberta'),
    ).toBeVisible()
  })

  it('parcelado em 3x: centavos exatos (resto na 1ª) e uma parcela por fatura', async () => {
    seed()
    const user = userEvent.setup()
    renderApp('/app/ws-personal/cartoes/card')
    await user.click(await screen.findByRole('button', { name: 'Nova compra' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova movimentação' })
    await user.type(within(dialog).getByLabelText('Valor'), '100,00')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Fone')
    await pick(user, 'Categoria', 'Mercado')
    // O Intl usa espaço não separável depois de "R$".
    await pick(user, 'Parcelas', /^3x \(1ª de R\$\s33,34, demais de R\$\s33,33\)$/)
    // Parcelado não combina com "Repetir todo mês".
    expect(within(dialog).queryByRole('switch', { name: 'Repetir todo mês' })).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Registrar despesa' }))

    await waitFor(() => expect(fakeState.transactions).toHaveLength(3))
    expect(
      fakeState.transactions.map((t) => [t.amount_cents, t.occurred_on, t.invoice_on]),
    ).toEqual([
      [3334, '2026-12-24', '2027-01-10'],
      [3333, '2027-01-24', '2027-02-10'],
      [3333, '2027-02-24', '2027-03-10'],
    ])
    const row = await screen.findByRole('listitem', { name: 'Fone' })
    expect(text(row)).toContain('Parcela 1/3')
    expect(await screen.findByText('Compra parcelada em 3x registrada')).toBeInTheDocument()
  })

  it('cancelar compra parcelada cancela todas as parcelas', async () => {
    seed()
    fakeState.transactions = [1, 2].map((n) =>
      makeTransaction({
        description: 'TV',
        amount_cents: 50000,
        account_id: 'card',
        category_id: 'cat-mercado',
        occurred_on: n === 1 ? '2026-12-20' : '2027-01-20',
        invoice_on: n === 1 ? '2027-01-10' : '2027-02-10',
        installment_group: 'grp-tv',
        installment_number: n,
        installment_count: 2,
      }),
    )
    const user = userEvent.setup()
    renderApp('/app/ws-personal/cartoes/card')
    await user.click(await screen.findByRole('button', { name: 'Ações de “TV”' }))
    await user.click(
      await screen.findByRole('menuitem', { name: 'Cancelar compra (todas as parcelas)' }),
    )
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Cancelar todas as parcelas' }))
    await waitFor(() =>
      expect(fakeState.transactions.every((t) => t.status === 'canceled')).toBe(true),
    )
  })

  it('pagamento parcial de fatura vencida: transferência da conta, faltam R$ 500', async () => {
    seed()
    fakeState.transactions = [novemberPurchase()]
    const user = userEvent.setup()
    renderApp('/app/ws-personal/cartoes/card')

    // Sem mês no endereço, abre a fatura que precisa de atenção.
    expect(
      await screen.findByRole('heading', { name: 'Fatura de dezembro de 2026' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pagar fatura' }))
    const dialog = await screen.findByRole('dialog', { name: 'Pagar fatura de Nubank' })
    const amount = within(dialog).getByLabelText('Valor pago')
    expect(amount).toHaveValue('1.500,00')
    await user.clear(amount)
    await user.type(amount, '1.000,00')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }))

    await waitFor(() => expect(fakeState.transactions).toHaveLength(2))
    expect(fakeState.transactions[1]).toMatchObject({
      type: 'transfer',
      status: 'paid',
      account_id: 'bank',
      destination_account_id: 'card',
      amount_cents: 100000,
      invoice_on: '2026-12-10',
      category_id: null,
    })
    const strip = await screen.findByRole('region', { name: 'Resumo da fatura' })
    await waitFor(() => expect(text(strip)).toContain('Falta pagarR$ 500,00'))
    expect(text(screen.getByRole('navigation', { name: 'Fatura' }))).toContain(
      'Vencida · paga em parte',
    )
    expect(await screen.findByText('Pagamento parcial registrado')).toBeInTheDocument()
  })

  it('cartão não aparece como conta de receita nem como origem de transferência', async () => {
    seed()
    const user = userEvent.setup()
    renderApp('/app/ws-personal/movimentacoes')
    await user.click(await screen.findByRole('button', { name: 'Nova movimentação' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova movimentação' })
    await user.click(within(dialog).getByRole('radio', { name: 'Receita' }))
    await user.click(within(dialog).getByRole('combobox', { name: 'Entra em' }))
    expect(screen.queryByRole('option', { name: 'Nubank' })).toBeNull()
    expect(screen.getByRole('option', { name: 'Corrente' })).toBeInTheDocument()
  })
})

describe('cartões na Visão geral', () => {
  it('fatura vencida entra na agenda; dívida do cartão fica fora do saldo', async () => {
    seed()
    fakeState.balances = { card: { current: -150000, projected: -150000 } }
    fakeState.accounts[0].initial_balance_cents = 200000
    fakeState.transactions = [novemberPurchase()]
    renderApp('/app/ws-personal')

    const agenda = await screen.findByRole('region', { name: 'Vencimentos' })
    const item = await within(agenda).findByRole('listitem', { name: 'Fatura Nubank' })
    expect(text(item)).toContain('vence 10/12/2026')
    expect(text(item)).toContain('-R$ 1.500,00')
    expect(within(item).getByRole('link', { name: 'Pagar fatura de Nubank' })).toHaveAttribute(
      'href',
      '/app/ws-personal/cartoes/card?fatura=2026-12',
    )

    const cards = screen.getByRole('region', { name: 'Cartões' })
    expect(text(cards)).toContain('A pagarR$ 1.500,00')
    expect(text(cards)).toContain('Disponível R$ 3.500,00')
    // Só a conta corrente entra no saldo (o cartão não).
    expect(screen.getByText(/^Saldo da conta ativa,/)).toBeInTheDocument()
  })
})
