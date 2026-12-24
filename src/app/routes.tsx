import type { RouteObject } from 'react-router'
import { HomeRoute } from '@/routes/HomeRoute'
import { NotFoundRoute } from '@/routes/NotFoundRoute'
import { RouteErrorBoundary } from '@/routes/RouteErrorBoundary'

/** Rotas disponíveis apenas em desenvolvimento (não entram no build de produção). */
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: 'dev/componentes',
        lazy: async () => {
          const { ComponentCatalogRoute } = await import('@/routes/dev/ComponentCatalogRoute')
          return { Component: ComponentCatalogRoute }
        },
      },
    ]
  : []

export const routes: RouteObject[] = [
  {
    path: '/',
    errorElement: <RouteErrorBoundary />,
    children: [
      { index: true, element: <HomeRoute /> },
      ...devRoutes,
      { path: '*', element: <NotFoundRoute /> },
    ],
  },
]
