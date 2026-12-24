import type { RouteObject } from 'react-router'
import { RedirectIfAuthenticated, RequireAuth, RootRedirect } from '@/features/auth/guards'
import { SignInRoute } from '@/features/auth/routes/SignInRoute'
import { SignUpRoute } from '@/features/auth/routes/SignUpRoute'
import { DashboardRoute } from '@/features/dashboard/DashboardRoute'
import { OnboardingRoute } from '@/features/workspaces/routes/OnboardingRoute'
import { WorkspaceIndexRedirect } from '@/features/workspaces/routes/WorkspaceIndexRedirect'
import { WorkspaceLayout } from '@/features/workspaces/routes/WorkspaceLayout'
import { WorkspacesProvider } from '@/features/workspaces/WorkspacesProvider'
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
      { index: true, element: <RootRedirect /> },
      {
        element: <RedirectIfAuthenticated />,
        children: [
          { path: 'entrar', element: <SignInRoute /> },
          { path: 'cadastro', element: <SignUpRoute /> },
        ],
      },
      {
        path: 'app',
        element: <RequireAuth />,
        children: [
          {
            element: <WorkspacesProvider />,
            children: [
              { index: true, element: <WorkspaceIndexRedirect /> },
              { path: 'ambientes/novo', element: <OnboardingRoute /> },
              {
                path: ':workspaceId',
                element: <WorkspaceLayout />,
                children: [{ index: true, element: <DashboardRoute /> }],
              },
            ],
          },
        ],
      },
      ...devRoutes,
      { path: '*', element: <NotFoundRoute /> },
    ],
  },
]
