import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fakeState,
  makeAccount,
  makeCategory,
  makeRecurrence,
  makeSession,
  makeTransaction,
  makeWorkspace,
} from '@/test/fakeSupabase'
import { renderApp } from '@/test/renderApp'

const URL = '/app/ws-personal/movimentacoes/recorrencias'
const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ')

beforeEach(() => {
  // "Hoje" = 24/12/2026 às 12h em São Paulo. Janela de geração: até 24/01/2027.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-24T15:00:00Z'))
})
afterEach(() => vi.useRealTimers())

function seed() {
  fakeState.session = makeSession()
  fakeState.workspaces = [makeWorkspace('personal')]
  fakeState.accounts = [
    makeAccount({ id: 'acc-1', name: 'Nubank' }),
    makeAccount({ id: 'acc-2', name: 'Poupança', kind: 'savings' }),
  ]
  fakeState.categories = [
    makeCategory({ id: 'cat-salario', name: 'Salário', kind: 'income' }),
    makeCategory({ id: 'cat-moradia', name: 'Moradia', kind: 'expense' }),
  ]
}

async function pick(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('recorrências', () => {
  it('fica dentro de Movimentações, com estado vazio que explica o próximo passo', async () => {
    seed()
    const user = userEvent.setup()
    renderApp('/app/ws-personal/movimentacoes')
    const tabs = await screen.findByRole('navigation', { name: 'Seções de movimentações' })
    await user.click(within(tabs).getByRole('link', { name: 'Recorrências' }))

    expect(await screen.findByText('Nada se repete por aqui ainda')).toBeInTheDocument()
    const currentTabs = screen.getByRole('navigation', { name: 'Seções de movimentações' })
    expect(within(currentTabs).getByRole('link', { name: 'Recorrências' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const modules = screen.getByRole('navigation', { name: 'Módulos' })
    expect(within(modules).getByRole('button', { name: 'Movimentações' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('cria um aluguel mensal: mostra o próximo vencimento e gera a ocorrência pendente', async () => {
    seed()
    const user = userEvent.setup()
    renderApp(URL)
    await user.click(await screen.findByRole('button', { name: 'Nova recorrência' }))

    const dialog = await screen.findByRole('dialog', { name: 'Nova recorrência' })
    await user.type(within(dialog).getByLabelText('Valor'), '1.500,00')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Aluguel')
    await pick(user, 'Sai de', 'Nubank')
    await pick(user, 'Categoria', 'Moradia')
    const day = within(dialog).getByLabelText('Dia do vencimento')
    await user.clear(day)
    await user.type(day, '10')
    // Hoje é 24/12: o dia 10 deste mês já passou, então o primeiro vencimento é em janeiro.
    expect(within(dialog).getByTestId('rec-preview')).toHaveTextContent(
      'Próximo vencimento: 10/01/2027. Aparece como pendente em 24/12/2026.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Criar despesa recorrente' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fakeState.recurrences[0]).toMatchObject({
      type: 'expense',
      description: 'Aluguel',
      amount_cents: 150000,
      frequency: 'monthly',
      day_of_month: 10,
      month_of_year: null,
      start_on: '2026-12-24',
      end_on: null,
    })
    // Rodar a geração de novo não duplica: uma ocorrência, pendente, com vencimento em 10/01.
    expect(fakeState.transactions).toHaveLength(1)
    expect(fakeState.transactions[0]).toMatchObject({
      status: 'pending',
      due_on: '2027-01-10',
      recurrence_id: fakeState.recurrences[0].id,
    })

    const row = await screen.findByRole('listitem', { name: 'Aluguel' })
    expect(text(row)).toContain('Todo dia 10')
    expect(text(row)).toContain('Moradia · Nubank')
    expect(text(row)).toContain('próximo 10/01/2027')
    const fixed = screen.getByRole('region', { name: 'Compromissos fixos' })
    expect(text(fixed)).toContain('Sai por mês-R$ 1.500,00')
    expect(await screen.findByText('Recorrência criada')).toBeInTheDocument()
  })

  it('ao abrir Movimentações, a ocorrência do período aparece como pendente e recorrente', async () => {
    seed()
    fakeState.recurrences = [
      makeRecurrence({
        type: 'income',
        description: 'Salário',
        amount_cents: 500000,
        category_id: 'cat-salario',
        day_of_month: 28,
      }),
    ]
    renderApp('/app/ws-personal/movimentacoes')
    const row = await screen.findByRole('listitem', { name: 'Salário' })
    expect(text(row)).toContain('Recorrente')
    expect(text(row)).toContain('vence 28/12/2026')
    // Pendente não é pago: fica em "a receber", não no realizado.
    const summary = screen.getByRole('region', { name: 'Resumo do mês' })
    expect(text(summary)).toContain('A receberR$ 5.000,00')
    expect(text(summary)).toContain('RecebidoR$ 0,00')
  })

  it('pausa, retoma e encerra; encerrada sai de uso e mantém o histórico', async () => {
    seed()
    fakeState.recurrences = [
      makeRecurrence({ description: 'Internet', category_id: 'cat-moradia', amount_cents: 9990 }),
    ]
    const user = userEvent.setup()
    renderApp(URL)

    await user.click(await screen.findByRole('button', { name: 'Ações de “Internet”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Pausar' }))
    await waitFor(() => expect(fakeState.recurrences[0].paused_at).not.toBeNull())
    const paused = await screen.findByRole('listitem', { name: 'Internet' })
    await waitFor(() => expect(text(paused)).toContain('Pausada'))
    expect(text(paused)).toContain('não gera lançamentos')

    await user.click(screen.getByRole('button', { name: 'Ações de “Internet”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Retomar' }))
    await waitFor(() => expect(fakeState.recurrences[0].paused_at).toBeNull())
    expect(await screen.findByText('Recorrência retomada a partir de hoje')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ações de “Internet”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Encerrar' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Encerrar “Internet”?' })
    await user.click(within(confirm).getByRole('button', { name: 'Encerrar recorrência' }))

    await waitFor(() => expect(fakeState.recurrences[0].ended_at).not.toBeNull())
    const ended = await screen.findByRole('region', { name: 'Encerradas (1)' })
    expect(within(ended).getByRole('listitem', { name: 'Internet' })).toHaveTextContent('Encerrada')
    expect(screen.queryByRole('button', { name: 'Ações de “Internet”' })).not.toBeInTheDocument()
    // A ocorrência já criada (10/01) continua existindo.
    expect(fakeState.transactions).toHaveLength(1)
  })

  it('editar vale para as próximas: a ocorrência já criada não muda', async () => {
    seed()
    fakeState.recurrences = [
      makeRecurrence({
        id: 'rec-academia',
        description: 'Academia',
        category_id: 'cat-moradia',
        amount_cents: 12000,
      }),
    ]
    // Ocorrência de janeiro já criada antes da edição.
    fakeState.transactions = [
      makeTransaction({
        description: 'Academia',
        status: 'pending',
        amount_cents: 12000,
        category_id: 'cat-moradia',
        occurred_on: '2027-01-10',
        due_on: '2027-01-10',
        paid_on: null,
        recurrence_id: 'rec-academia',
        recurrence_on: '2027-01-10',
      }),
    ]
    const user = userEvent.setup()
    renderApp(URL)
    await user.click(await screen.findByRole('button', { name: 'Ações de “Academia”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Editar' }))

    const dialog = await screen.findByRole('dialog', { name: 'Editar “Academia”' })
    expect(within(dialog).queryByRole('radiogroup', { name: 'Tipo de lançamento' })).toBeNull()
    const amount = within(dialog).getByLabelText('Valor')
    expect(amount).toHaveValue('120,00')
    await user.clear(amount)
    await user.type(amount, '150,00')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }))

    await waitFor(() => expect(fakeState.recurrences[0].amount_cents).toBe(15000))
    expect(fakeState.transactions).toHaveLength(1)
    expect(fakeState.transactions[0].amount_cents).toBe(12000)
  })

  it('anual exige o mês e descreve a agenda', async () => {
    seed()
    const user = userEvent.setup()
    renderApp(URL)
    await user.click(await screen.findByRole('button', { name: 'Nova recorrência' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova recorrência' })
    await user.type(within(dialog).getByLabelText('Valor'), '1.800,00')
    await user.type(within(dialog).getByLabelText('Descrição'), 'IPVA')
    await pick(user, 'Sai de', 'Nubank')
    await pick(user, 'Categoria', 'Moradia')
    await user.click(within(dialog).getByRole('radio', { name: 'Todo ano' }))
    const day = within(dialog).getByLabelText('Dia do vencimento')
    await user.clear(day)
    await user.type(day, '20')
    await user.click(within(dialog).getByRole('button', { name: 'Criar despesa recorrente' }))
    expect(within(dialog).getByRole('combobox', { name: 'Mês' })).toHaveAccessibleDescription(
      'Escolha o mês.',
    )

    await pick(user, 'Mês', 'Janeiro')
    await user.click(within(dialog).getByRole('button', { name: 'Criar despesa recorrente' }))
    const row = await screen.findByRole('listitem', { name: 'IPVA' })
    expect(text(row)).toContain('Todo ano em 20 de janeiro')
    expect(text(row)).toContain('próximo 20/01/2027')
    const fixed = screen.getByRole('region', { name: 'Compromissos fixos' })
    expect(text(fixed)).toContain('saem R$ 1.800,00 por ano')
  })
})

describe('"Repetir todo mês" no formulário de movimentação', () => {
  it('registra o lançamento e cria a recorrência a partir do mês seguinte, sem duplicar', async () => {
    seed()
    const user = userEvent.setup()
    renderApp('/app/ws-personal/movimentacoes')
    await user.click(await screen.findByRole('button', { name: 'Nova movimentação' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova movimentação' })
    await user.type(within(dialog).getByLabelText('Valor'), '89,90')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Streaming')
    await pick(user, 'Sai de', 'Nubank')
    await pick(user, 'Categoria', 'Moradia')
    await user.click(within(dialog).getByRole('switch', { name: 'Repetir todo mês' }))
    expect(
      within(dialog).getByRole('switch', { name: 'Repetir todo mês' }),
    ).toHaveAccessibleDescription(/todo dia 24, a partir de 24\/01\/2027/)
    await user.click(within(dialog).getByRole('button', { name: 'Registrar despesa' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fakeState.recurrences).toHaveLength(1)
    expect(fakeState.recurrences[0]).toMatchObject({
      description: 'Streaming',
      amount_cents: 8990,
      day_of_month: 24,
      start_on: '2027-01-24',
    })
    // O de hoje (pago, avulso) + o de janeiro (pendente, gerado: 24/01 está na janela de 31 dias).
    expect(
      fakeState.transactions.map((t) => [t.status, t.paid_on ?? t.due_on, t.recurrence_id]),
    ).toEqual([
      ['paid', '2026-12-24', null],
      ['pending', '2027-01-24', fakeState.recurrences[0].id],
    ])
    expect(await screen.findByText('Despesa registrada e repetição criada')).toBeInTheDocument()
  })
})
