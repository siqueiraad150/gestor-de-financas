import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/AppProviders'
import { routes } from '@/app/routes'

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  )
}

describe('rotas', () => {
  it('renderiza a página inicial em /', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Gestor Financeiro' })).toBeInTheDocument()
  })

  it('renderiza a página de não encontrado para rotas desconhecidas', () => {
    renderAt('/rota-inexistente')
    expect(screen.getByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar para o início' })).toHaveAttribute('href', '/')
  })
})

describe('rotas de desenvolvimento', () => {
  it('carrega o catálogo em /dev/componentes quando em DEV', async () => {
    renderAt('/dev/componentes')
    expect(
      await screen.findByRole('heading', { name: 'Catálogo do design system' }),
    ).toBeInTheDocument()
  })
})
