import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import {
  fakeState,
  fakeSupabase,
  makeAccount,
  makeSession,
  makeWorkspace,
} from '@/test/fakeSupabase'
import { renderApp } from '@/test/renderApp'

function signedInWith(...kinds: Array<'personal' | 'mei'>) {
  fakeState.session = makeSession()
  fakeState.workspaces = kinds.map((k) => makeWorkspace(k))
}

describe('tela de contas', () => {
  it('aparece na navegação com o nome de cada ambiente', async () => {
    signedInWith('personal', 'mei')
    const user = userEvent.setup()
    renderApp('/app/ws-personal')
    const modules = await screen.findByRole('navigation', { name: 'Módulos' })
    await user.click(within(modules).getByRole('link', { name: 'Contas e carteiras' }))
    expect(
      await screen.findByRole('heading', { name: 'Contas e carteiras', level: 1 }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'MEI' }))
    const meiModules = await screen.findByRole('navigation', { name: 'Módulos' })
    expect(within(meiModules).getByRole('link', { name: 'Contas e caixas' })).toBeInTheDocument()
  })

  it('estado vazio explica o próximo passo e cria a primeira conta', async () => {
    signedInWith('personal')
    const user = userEvent.setup()
    renderApp('/app/ws-personal/contas')

    expect(await screen.findByText('Comece pelas contas que você já usa')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cadastrar primeira conta' }))

    const dialog = await screen.findByRole('dialog', { name: 'Nova conta' })
    await user.type(within(dialog).getByLabelText('Nome'), 'Nubank')
    await user.type(within(dialog).getByLabelText('Saldo inicial'), '1.234,56')
    await user.click(within(dialog).getByRole('button', { name: 'Criar conta' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fakeState.accounts).toHaveLength(1)
    expect(fakeState.accounts[0]).toMatchObject({
      workspace_id: 'ws-personal',
      name: 'Nubank',
      kind: 'checking',
      initial_balance_cents: 123456,
    })

    const row = screen.getByRole('listitem', { name: 'Nubank' })
    expect(row).toHaveTextContent('Conta corrente')
    expect(row).toHaveTextContent('R$ 1.234,56')
    expect(await screen.findByText('Conta criada')).toBeInTheDocument()
  })

  it('valida no cliente antes de enviar', async () => {
    signedInWith('personal')
    const user = userEvent.setup()
    renderApp('/app/ws-personal/contas')
    await user.click(await screen.findByRole('button', { name: 'Cadastrar primeira conta' }))

    const dialog = await screen.findByRole('dialog', { name: 'Nova conta' })
    await user.type(within(dialog).getByLabelText('Saldo inicial'), '12.5')
    await user.click(within(dialog).getByRole('button', { name: 'Criar conta' }))

    expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription(
      'Informe o nome da conta.',
    )
    expect(within(dialog).getByLabelText('Saldo inicial')).toHaveAccessibleDescription(
      /Valor inválido\. Use o formato 1\.234,56\./,
    )
    expect(fakeState.accounts).toHaveLength(0)
  })

  it('mostra o erro do servidor para nome repetido', async () => {
    signedInWith('personal')
    fakeState.accounts = [makeAccount({ name: 'Nubank' })]
    const user = userEvent.setup()
    renderApp('/app/ws-personal/contas')
    await user.click(await screen.findByRole('button', { name: 'Nova conta' }))

    const dialog = await screen.findByRole('dialog', { name: 'Nova conta' })
    await user.type(within(dialog).getByLabelText('Nome'), 'nubank')
    await user.click(within(dialog).getByRole('button', { name: 'Criar conta' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Já existe uma conta ativa com esse nome neste ambiente.',
    )
    expect(fakeState.accounts).toHaveLength(1)
  })

  it('totais: saldo atual só com pagos; previsto inclui pendentes', async () => {
    signedInWith('personal')
    fakeState.accounts = [
      makeAccount({ id: 'c', name: 'Corrente', initial_balance_cents: 100000 }),
      makeAccount({ id: 'p', name: 'Poupança', kind: 'savings' }),
    ]
    // Exemplos da regra: transferência de R$ 500,00 e aluguel pendente de R$ 200,00.
    fakeState.balances = {
      c: { current: 150000, projected: 130000 },
      p: { current: 50000, projected: 50000 },
    }
    renderApp('/app/ws-personal/contas')

    const panel = await screen.findByRole('region', { name: /Saldo atual/ })
    expect(panel).toHaveTextContent('R$ 2.000,00')
    expect(panel).toHaveTextContent('Saldo previsto R$ 1.800,00')
    // Diferença explicada em texto, com sinal (não só por cor)
    expect(panel).toHaveTextContent('Pendências: -R$ 200,00')
    // Distribuição do saldo atual entre as contas
    expect(panel).toHaveTextContent('Corrente75%')

    const row = screen.getByRole('listitem', { name: 'Corrente' })
    expect(row).toHaveTextContent('R$ 1.500,00')
    expect(row).toHaveTextContent('Previsto R$ 1.300,00')
  })

  it('saldo negativo tem sinal de menos e cor de despesa', async () => {
    signedInWith('personal')
    fakeState.accounts = [makeAccount({ name: 'Itaú', initial_balance_cents: -5000 })]
    renderApp('/app/ws-personal/contas')

    const row = await screen.findByRole('listitem', { name: 'Itaú' })
    const values = within(row).getAllByText('-R$ 50,00')
    expect(values[0]).toHaveClass('text-expense')
  })

  it('edita a conta com os valores atuais preenchidos', async () => {
    signedInWith('personal')
    fakeState.accounts = [makeAccount({ id: 'c', name: 'Corrente', initial_balance_cents: 123456 })]
    const user = userEvent.setup()
    renderApp('/app/ws-personal/contas')

    await user.click(await screen.findByRole('button', { name: 'Ações da conta Corrente' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Editar' }))

    const dialog = await screen.findByRole('dialog', { name: 'Editar conta' })
    expect(within(dialog).getByLabelText('Saldo inicial')).toHaveValue('1.234,56')
    const name = within(dialog).getByLabelText('Nome')
    await user.clear(name)
    await user.type(name, 'Conta Itaú')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fakeState.accounts[0]).toMatchObject({
      name: 'Conta Itaú',
      initial_balance_cents: 123456,
    })
    expect(screen.getByRole('listitem', { name: 'Conta Itaú' })).toBeInTheDocument()
  })

  it('não mostra sucesso falso quando o banco não altera nenhuma linha (sem permissão)', async () => {
    signedInWith('personal')
    fakeState.accounts = [makeAccount({ name: 'Corrente' })]
    fakeState.updateMatchesNothing = true
    const user = userEvent.setup()
    renderApp('/app/ws-personal/contas')

    await user.click(await screen.findByRole('button', { name: 'Ações da conta Corrente' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Editar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Editar conta' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Você não tem permissão para alterar as contas deste ambiente.',
    )
  })

  it('arquiva com confirmação, avisa sobre saldo e permite reativar', async () => {
    signedInWith('personal')
    fakeState.accounts = [
      makeAccount({ name: 'Corrente', initial_balance_cents: 10000 }),
      makeAccount({ name: 'Antiga', kind: 'other', initial_balance_cents: 2500 }),
    ]
    const user = userEvent.setup()
    renderApp('/app/ws-personal/contas')

    await user.click(await screen.findByRole('button', { name: 'Ações da conta Antiga' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Arquivar' }))

    const confirm = await screen.findByRole('alertdialog', { name: 'Arquivar “Antiga”?' })
    expect(confirm).toHaveTextContent('ainda tem saldo atual de R$ 25,00')
    expect(confirm).toHaveTextContent('histórico continuam guardados')
    await user.click(within(confirm).getByRole('button', { name: 'Arquivar conta' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(fakeState.accounts[1].archived_at).not.toBeNull()
    await waitFor(() =>
      expect(screen.queryByRole('listitem', { name: 'Antiga' })).not.toBeInTheDocument(),
    )
    // Arquivada sai dos totais.
    expect(screen.getByRole('region', { name: /Saldo atual/ })).toHaveTextContent('R$ 100,00')

    const toggle = screen.getByRole('button', { name: 'Contas arquivadas (1)' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    await user.click(await screen.findByRole('button', { name: 'Reativar Antiga' }))

    expect(await screen.findByRole('listitem', { name: 'Antiga' })).toBeInTheDocument()
    expect(fakeState.accounts[1].archived_at).toBeNull()
    expect(fakeSupabase.from).toHaveBeenCalledWith('accounts')
  })

  it('erro de carregamento tem ação de tentar novamente', async () => {
    signedInWith('personal')
    fakeState.accountsLoadError = true
    const user = userEvent.setup()
    renderApp('/app/ws-personal/contas')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as contas',
    )
    fakeState.accountsLoadError = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText('Comece pelas contas que você já usa')).toBeInTheDocument()
  })

  it('não mostra contas de outro ambiente', async () => {
    signedInWith('personal', 'mei')
    fakeState.accounts = [
      makeAccount({ name: 'Conta pessoal' }),
      makeAccount({ name: 'Conta PJ', workspace_id: 'ws-mei' }),
    ]
    renderApp('/app/ws-mei/contas')
    expect(await screen.findByRole('listitem', { name: 'Conta PJ' })).toBeInTheDocument()
    expect(screen.queryByText('Conta pessoal')).not.toBeInTheDocument()
  })
})
