import { screen, waitFor } from '@testing-library/react'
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

let blobs: Blob[] = []
let downloads: string[] = []

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-24T15:00:00Z'))
  blobs = []
  downloads = []
  URL.createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob)
    return 'blob:teste'
  })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download)
  })
  fakeState.session = makeSession()
  fakeState.workspaces = [makeWorkspace('personal')]
  fakeState.accounts = [makeAccount({ id: 'bank', name: 'Corrente' })]
  fakeState.categories = [makeCategory({ id: 'cat-food', name: 'Alimentação', kind: 'expense' })]
  fakeState.transactions = [
    makeTransaction({
      description: 'Mercado',
      amount_cents: 65000,
      account_id: 'bank',
      category_id: 'cat-food',
    }),
    makeTransaction({
      description: 'Farmácia',
      amount_cents: 4000,
      category_id: 'cat-food',
      occurred_on: '2026-03-10',
      paid_on: '2026-03-10',
    }),
  ]
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Exportar CSV', () => {
  it('Movimentações: mês exibido e ano inteiro', async () => {
    const user = userEvent.setup()
    renderApp('/app/ws-personal/movimentacoes')
    await user.click(await screen.findByRole('button', { name: 'Exportar CSV' }))
    await user.click(await screen.findByRole('menuitem', { name: /Mês exibido/ }))
    await waitFor(() => expect(downloads).toEqual(['movimentacoes-2026-12.csv']))
    const month = await blobs[0].text()
    expect(month).toContain('Mercado;Despesa;Pago;Alimentação;Corrente;;-650,00')
    expect(month).not.toContain('Farmácia')

    await user.click(screen.getByRole('button', { name: 'Exportar CSV' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Ano de 2026 inteiro' }))
    await waitFor(() => expect(downloads).toHaveLength(2))
    expect(downloads[1]).toBe('movimentacoes-2026.csv')
    const year = await blobs[1].text()
    expect(year.indexOf('Farmácia')).toBeLessThan(year.indexOf('Mercado'))
  })

  it('Relatórios: um arquivo com o ano', async () => {
    const user = userEvent.setup()
    renderApp('/app/ws-personal/relatorios')
    await user.click(await screen.findByRole('button', { name: 'Exportar CSV' }))
    await waitFor(() => expect(downloads).toEqual(['relatorio-2026.csv']))
    expect(await blobs[0].text()).toMatch(/Total 2026;0,00;-690,00;-690,00;/)
  })
})
