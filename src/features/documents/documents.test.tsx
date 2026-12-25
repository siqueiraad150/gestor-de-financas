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
import type { DocumentRow } from '@/features/documents/types'

const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-24T15:00:00Z'))
  fakeState.session = makeSession()
  fakeState.workspaces = [makeWorkspace('personal')]
  fakeState.accounts = [makeAccount({ id: 'bank', name: 'Corrente' })]
  fakeState.categories = [makeCategory({ id: 'cat-food', name: 'Alimentação', kind: 'expense' })]
})
afterEach(() => vi.useRealTimers())

function pdf(name = 'Nota dezembro.pdf', size?: number) {
  const file = new File(['%PDF-1.4 teste'], name, { type: 'application/pdf' })
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size })
  return file
}

function storedDoc(overrides: Partial<DocumentRow> = {}): DocumentRow {
  const id = overrides.id ?? `doc-${fakeState.documents.length + 1}`
  const path = overrides.storage_path ?? `ws-personal/${id}.pdf`
  fakeState.storage[path] = { contentType: 'application/pdf', size: overrides.size_bytes ?? 2048 }
  const row: DocumentRow = {
    id,
    workspace_id: 'ws-personal',
    name: 'Documento',
    kind: 'other',
    document_on: '2026-12-10',
    transaction_id: null,
    storage_path: path,
    mime_type: 'application/pdf',
    size_bytes: 2048,
    created_by: 'user-1',
    created_at: '2026-12-10T12:00:00Z',
    updated_at: '2026-12-10T12:00:00Z',
    ...overrides,
  }
  fakeState.documents.push(row)
  return row
}

describe('Documentos', () => {
  it('aparece no menu do Pessoal', async () => {
    renderApp('/app/ws-personal/documentos')
    const modules = await screen.findByRole('navigation', { name: 'Módulos' })
    expect(within(modules).getByRole('link', { name: 'Documentos' })).toHaveAttribute(
      'href',
      '/app/ws-personal/documentos',
    )
  })

  it('estado vazio → envia um PDF com o nome do arquivo e mostra o espaço usado', async () => {
    const user = userEvent.setup()
    renderApp('/app/ws-personal/documentos')
    await screen.findByRole('heading', { name: 'Nenhum documento ainda' })
    await user.click(screen.getByRole('button', { name: 'Enviar documento' }))

    const dialog = await screen.findByRole('dialog', { name: 'Enviar documento' })
    await user.upload(within(dialog).getByLabelText('Arquivo'), pdf())
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Nota dezembro')
    await user.click(within(dialog).getByRole('combobox', { name: 'Tipo' }))
    await user.click(await screen.findByRole('option', { name: 'Nota fiscal' }))
    await user.click(within(dialog).getByRole('button', { name: 'Enviar' }))

    const row = await screen.findByRole('listitem', { name: 'Nota dezembro' })
    expect(text(row)).toMatch(/Nota fiscal.*24\/12\/2026.*14 B/)
    expect(text(screen.getByText(/neste ambiente/).closest('p')!)).toBe(
      '1 documento neste ambiente · 14 B usados',
    )
    // Caminho na pasta do ambiente; tipo e tamanho vêm do arquivo guardado.
    const [doc] = fakeState.documents
    expect(doc.storage_path).toMatch(/^ws-personal\/[0-9a-f-]+\.pdf$/)
    expect(doc).toMatchObject({ kind: 'invoice', mime_type: 'application/pdf', size_bytes: 14 })
  })

  it('recusa tipo não aceito e arquivo acima de 10 MB, sem enviar nada', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderApp('/app/ws-personal/documentos')
    await user.click(await screen.findByRole('button', { name: 'Enviar documento' }))
    const dialog = await screen.findByRole('dialog', { name: 'Enviar documento' })
    const input = within(dialog).getByLabelText('Arquivo')

    await user.upload(input, new File(['x'], 'foto.heic', { type: 'image/heic' }))
    expect(within(dialog).getByText(/HEIC do iPhone ainda não são aceitas/)).toBeInTheDocument()

    await user.upload(input, pdf('grande.pdf', 10 * 1024 * 1024 + 1))
    expect(within(dialog).getByText(/passa de 10 MB/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Enviar' }))
    expect(within(dialog).getByText(/passa de 10 MB/)).toBeInTheDocument()
    expect(fakeState.storage).toEqual({})
    expect(fakeState.documents).toEqual([])
  })

  it('se o banco recusar o registro, o arquivo enviado é removido', async () => {
    const user = userEvent.setup()
    renderApp('/app/ws-personal/documentos')
    await user.click(await screen.findByRole('button', { name: 'Enviar documento' }))
    const dialog = await screen.findByRole('dialog', { name: 'Enviar documento' })
    await user.upload(within(dialog).getByLabelText('Arquivo'), pdf())
    // O envio "dá certo" mas o arquivo não fica guardado: o banco recusa o registro (22023).
    const { fakeSupabase } = await import('@/test/fakeSupabase')
    const bucket = fakeSupabase.storage.from()
    vi.mocked(fakeSupabase.storage.from).mockReturnValueOnce({
      ...bucket,
      upload: vi.fn(async (path: string) => ({ data: { path }, error: null })),
    })
    await user.click(within(dialog).getByRole('button', { name: 'Enviar' }))
    expect(await within(dialog).findByText('Arquivo não encontrado.')).toBeInTheDocument()
    expect(fakeState.documents).toEqual([])
    expect(fakeState.storage).toEqual({})
  })

  it('lista por mês, filtra por tipo e busca em todos os meses', async () => {
    const user = userEvent.setup()
    storedDoc({ name: 'Aluguel dezembro', kind: 'receipt', document_on: '2026-12-05' })
    storedDoc({ name: 'Contrato de aluguel', kind: 'contract', document_on: '2026-11-02' })
    storedDoc({ name: 'Nota do mercado', kind: 'invoice', document_on: '2026-12-20' })
    renderApp('/app/ws-personal/documentos')

    const list = await screen.findByRole('region', { name: 'Documentos de dezembro de 2026' })
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.getAttribute('aria-label')),
    ).toEqual(['Nota do mercado', 'Aluguel dezembro'])
    await user.click(screen.getByRole('combobox', { name: 'Filtrar por tipo' }))
    await user.click(await screen.findByRole('option', { name: 'Comprovante' }))
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    await user.click(screen.getByRole('combobox', { name: 'Filtrar por tipo' }))
    await user.click(await screen.findByRole('option', { name: 'Todos os tipos' }))

    await user.type(screen.getByRole('searchbox', { name: 'Buscar em todos os meses' }), 'aluguel')
    const results = screen.getByRole('region', { name: 'Resultado da busca' })
    expect(
      within(results)
        .getAllByRole('listitem')
        .map((li) => li.getAttribute('aria-label')),
    ).toEqual(['Aluguel dezembro', 'Contrato de aluguel'])
    expect(screen.queryByRole('navigation', { name: 'Mês' })).not.toBeInTheDocument()
  })

  it('abre com link temporário de 60 segundos', async () => {
    const user = userEvent.setup()
    const tab = { opener: {}, location: { href: '' }, close: vi.fn() }
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    storedDoc({ id: 'doc-a', name: 'Recibo' })
    renderApp('/app/ws-personal/documentos')
    await user.click(await screen.findByRole('button', { name: 'Abrir Recibo' }))
    await waitFor(() =>
      expect(tab.location.href).toBe('https://storage.test/ws-personal/doc-a.pdf?expires=60'),
    )
    expect(open).toHaveBeenCalledWith('', '_blank')
    expect(tab.opener).toBeNull()
    open.mockRestore()
  })

  it('renomeia e exclui de vez (arquivo e registro)', async () => {
    const user = userEvent.setup()
    storedDoc({ id: 'doc-a', name: 'Recibo' })
    renderApp('/app/ws-personal/documentos')

    await user.click(await screen.findByRole('button', { name: 'Ações de “Recibo”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Alterar nome, tipo ou data' }))
    const dialog = await screen.findByRole('dialog', { name: 'Alterar documento' })
    await user.clear(within(dialog).getByLabelText('Nome'))
    await user.type(within(dialog).getByLabelText('Nome'), 'Recibo do aluguel')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await screen.findByRole('listitem', { name: 'Recibo do aluguel' })

    await user.click(screen.getByRole('button', { name: 'Ações de “Recibo do aluguel”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Excluir' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Excluir “Recibo do aluguel”?' })
    await user.click(within(confirm).getByRole('button', { name: 'Excluir de vez' }))

    await screen.findByRole('heading', { name: 'Nenhum documento ainda' })
    expect(fakeState.documents).toEqual([])
    expect(fakeState.storage).toEqual({})
  })
})

describe('Comprovante na movimentação', () => {
  it('anexa pelo menu da movimentação e mostra o clipe e "Ver comprovante"', async () => {
    const user = userEvent.setup()
    fakeState.transactions = [
      makeTransaction({
        id: 'tx-rent',
        description: 'Aluguel',
        amount_cents: 150000,
        paid_on: '2026-12-05',
        occurred_on: '2026-12-05',
      }),
    ]
    renderApp('/app/ws-personal/movimentacoes')

    await user.click(await screen.findByRole('button', { name: 'Ações de “Aluguel”' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Anexar comprovante' }))
    const dialog = await screen.findByRole('dialog', { name: 'Anexar comprovante' })
    expect(text(dialog)).toContain('Ligado à movimentação Aluguel')
    expect(within(dialog).getByLabelText('Data do documento')).toHaveValue('2026-12-05')
    await user.upload(
      within(dialog).getByLabelText('Arquivo'),
      new File(['png'], 'pix.png', { type: 'image/png' }),
    )
    await user.click(within(dialog).getByRole('button', { name: 'Anexar' }))

    const row = await screen.findByRole('listitem', { name: 'Aluguel' })
    await waitFor(() => expect(text(row)).toContain('Comprovante'))
    expect(fakeState.documents[0]).toMatchObject({
      transaction_id: 'tx-rent',
      kind: 'receipt',
      name: 'pix',
      mime_type: 'image/png',
    })
    await user.click(within(row).getByRole('button', { name: 'Ações de “Aluguel”' }))
    expect(await screen.findByRole('menuitem', { name: 'Ver comprovante' })).toBeInTheDocument()
  })

  it('no MEI não oferece anexar (Documentos é do Pessoal por ora)', async () => {
    const user = userEvent.setup()
    fakeState.workspaces = [makeWorkspace('mei')]
    fakeState.accounts = [makeAccount({ id: 'bank', workspace_id: 'ws-mei' })]
    fakeState.categories = [
      makeCategory({ id: 'cat-food', workspace_id: 'ws-mei', kind: 'expense' }),
    ]
    fakeState.transactions = [
      makeTransaction({ workspace_id: 'ws-mei', description: 'Material', category_id: 'cat-food' }),
    ]
    renderApp('/app/ws-mei/movimentacoes')
    await user.click(await screen.findByRole('button', { name: 'Ações de “Material”' }))
    await screen.findByRole('menuitem', { name: 'Editar' })
    expect(screen.queryByRole('menuitem', { name: 'Anexar comprovante' })).not.toBeInTheDocument()
  })
})
