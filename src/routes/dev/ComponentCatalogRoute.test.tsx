import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/AppProviders'
import { ComponentCatalogRoute } from '@/routes/dev/ComponentCatalogRoute'

function renderCatalog() {
  render(
    <AppProviders>
      <ComponentCatalogRoute />
    </AppProviders>,
  )
}

describe('catálogo do design system', () => {
  it('identifica que os dados são de exemplo', () => {
    renderCatalog()
    expect(screen.getByText(/dados de exemplo/i)).toBeInTheDocument()
  })

  it('formata valores em pt-BR na tabela', () => {
    renderCatalog()
    expect(screen.getByText('R$ 1.850,00')).toBeInTheDocument()
    expect(screen.getByText('-R$ 1.200,00')).toBeInTheDocument()
  })

  it('associa o erro do campo ao input', () => {
    renderCatalog()
    const input = screen.getByLabelText('Valor')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Informe um valor maior que zero.')
  })

  it('abre o diálogo com nome acessível, move o foco e fecha com Esc', async () => {
    const user = userEvent.setup()
    renderCatalog()
    await user.click(screen.getByRole('button', { name: 'Abrir confirmação' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cancelar lançamento?' })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
