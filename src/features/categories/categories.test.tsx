import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeState, makeCategory, makeSession, makeWorkspace } from '@/test/fakeSupabase'
import { renderApp } from '@/test/renderApp'

const URL = '/app/ws-personal/configuracoes'

function seed() {
  fakeState.session = makeSession()
  fakeState.workspaces = [makeWorkspace('personal')]
  fakeState.categories = [
    makeCategory({ id: 'cat-sal', name: 'Salário', kind: 'income' }),
    makeCategory({ id: 'cat-mor', name: 'Moradia' }),
    makeCategory({ id: 'cat-ali', name: 'Alimentação' }),
    makeCategory({
      id: 'cat-pet',
      name: 'Pet',
      archived_at: '2026-12-01T00:00:00Z',
    }),
  ]
}

describe('configurações → categorias', () => {
  it('aparece na navegação e lista receitas e despesas ativas em ordem alfabética', async () => {
    seed()
    renderApp('/app/ws-personal')
    const modules = await screen.findByRole('navigation', { name: 'Módulos' })
    await userEvent.setup().click(within(modules).getByRole('link', { name: 'Configurações' }))

    const expenses = await screen.findByRole('region', { name: 'Despesas' })
    expect(
      within(expenses)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Alimentação', 'Moradia'])
    expect(expenses).toHaveTextContent('2 ativas')
    const income = screen.getByRole('region', { name: 'Receitas' })
    expect(within(income).getByRole('listitem', { name: 'Salário' })).toBeInTheDocument()
  })

  it('cria categoria e bloqueia nome repetido no mesmo tipo', async () => {
    seed()
    const user = userEvent.setup()
    renderApp(URL)
    const expenses = await screen.findByRole('region', { name: 'Despesas' })
    const input = within(expenses).getByLabelText('Nova categoria de despesa')

    await user.type(input, 'moradia')
    await user.click(within(expenses).getByRole('button', { name: 'Adicionar' }))
    expect(input).toHaveAccessibleDescription('Já existe uma categoria ativa com esse nome.')

    await user.clear(input)
    await user.type(input, '  Assinaturas ')
    await user.click(within(expenses).getByRole('button', { name: 'Adicionar' }))
    expect(
      await within(expenses).findByRole('listitem', { name: 'Assinaturas' }),
    ).toBeInTheDocument()
    expect(fakeState.categories.at(-1)).toMatchObject({
      workspace_id: 'ws-personal',
      kind: 'expense',
      name: 'Assinaturas',
    })
    expect(input).toHaveValue('')
  })

  it('renomeia pelo menu de ações', async () => {
    seed()
    const user = userEvent.setup()
    renderApp(URL)
    await user.click(await screen.findByRole('button', { name: 'Ações da categoria Moradia' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Renomear' }))
    const dialog = await screen.findByRole('dialog', { name: 'Renomear categoria' })
    const input = within(dialog).getByLabelText('Nome')
    await user.clear(input)
    await user.type(input, 'Casa')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Categoria renomeada')).toBeInTheDocument()
    expect(fakeState.categories.find((c) => c.id === 'cat-mor')?.name).toBe('Casa')
    expect(screen.getByRole('listitem', { name: 'Casa' })).toBeInTheDocument()
  })

  it('arquiva com confirmação e reativa', async () => {
    seed()
    const user = userEvent.setup()
    renderApp(URL)
    await user.click(await screen.findByRole('button', { name: 'Ações da categoria Alimentação' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Arquivar' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Arquivar “Alimentação”?' })
    expect(confirm).toHaveTextContent('continuam com ela')
    await user.click(within(confirm).getByRole('button', { name: 'Arquivar' }))

    expect(await screen.findByText('Categoria “Alimentação” arquivada')).toBeInTheDocument()
    expect(fakeState.categories.find((c) => c.id === 'cat-ali')?.archived_at).not.toBeNull()
    await waitFor(() =>
      expect(screen.queryByRole('listitem', { name: 'Alimentação' })).not.toBeInTheDocument(),
    )

    await user.click(screen.getByRole('button', { name: 'Categorias arquivadas (2)' }))
    await user.click(await screen.findByRole('button', { name: 'Reativar Pet' }))
    expect(await screen.findByText('Categoria “Pet” reativada')).toBeInTheDocument()
    expect(fakeState.categories.find((c) => c.id === 'cat-pet')?.archived_at).toBeNull()
  })

  it('não reativa se já existe uma ativa com o mesmo nome', async () => {
    seed()
    fakeState.categories.push(makeCategory({ name: 'Pet' }))
    const user = userEvent.setup()
    renderApp(URL)
    await user.click(await screen.findByRole('button', { name: 'Categorias arquivadas (1)' }))
    await user.click(await screen.findByRole('button', { name: 'Reativar Pet' }))
    expect(
      await screen.findByText(/Já existe uma categoria ativa chamada “Pet”/),
    ).toBeInTheDocument()
    expect(fakeState.categories.find((c) => c.id === 'cat-pet')?.archived_at).not.toBeNull()
  })

  it('erro de permissão do servidor não vira sucesso', async () => {
    seed()
    fakeState.updateMatchesNothing = true
    const user = userEvent.setup()
    renderApp(URL)
    await user.click(await screen.findByRole('button', { name: 'Ações da categoria Moradia' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Renomear' }))
    const dialog = await screen.findByRole('dialog', { name: 'Renomear categoria' })
    await user.clear(within(dialog).getByLabelText('Nome'))
    await user.type(within(dialog).getByLabelText('Nome'), 'Casa')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Você não tem permissão para alterar as categorias deste ambiente.',
    )
  })
})
