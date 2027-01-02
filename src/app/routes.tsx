import type { RouteObject } from 'react-router'
import { RedirectIfAuthenticated, RequireAuth, RootRedirect } from '@/features/auth/guards'
import { ConfirmEmailRoute } from '@/features/auth/routes/ConfirmEmailRoute'
import { ForgotPasswordRoute } from '@/features/auth/routes/ForgotPasswordRoute'
import { ResetPasswordRoute } from '@/features/auth/routes/ResetPasswordRoute'
import { SignInRoute } from '@/features/auth/routes/SignInRoute'
import { SignUpRoute } from '@/features/auth/routes/SignUpRoute'
import { AccountsRoute } from '@/features/accounts/routes/AccountsRoute'
import { TransactionsRoute } from '@/features/transactions/routes/TransactionsRoute'
import { RecurrencesRoute } from '@/features/recurrences/RecurrencesRoute'
import { CardsRoute } from '@/features/cards/CardsRoute'
import { CardRoute } from '@/features/cards/CardRoute'
import { BudgetRoute } from '@/features/planning/BudgetRoute'
import { GoalsRoute } from '@/features/planning/GoalsRoute'
import { GoalRoute } from '@/features/planning/GoalRoute'
import { DocumentsRoute } from '@/features/documents/DocumentsRoute'
import { ReportsRoute } from '@/features/reports/ReportsRoute'
import { SettingsRoute } from '@/features/settings/SettingsRoute'
import { PayablesRoute } from '@/features/payables/PayablesRoute'
import { ImportStatementRoute } from '@/features/imports/ImportStatementRoute'
import { ClientsRoute } from '@/features/mei/ClientsRoute'
import { FiscalNotesRoute } from '@/features/mei/FiscalNotesRoute'
import { RevenueRoute } from '@/features/mei/RevenueRoute'
import { ObligationsRoute } from '@/features/mei/ObligationsRoute'
import { FiscalNotesArchiveRoute, MeiOnly, ReportsIndexRoute } from '@/features/mei/MeiOnly'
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
          { path: 'recuperar-senha', element: <ForgotPasswordRoute /> },
        ],
      },
      // Destinos de links enviados por e-mail: criam a sessão, por isso ficam fora dos guards.
      { path: 'redefinir-senha', element: <ResetPasswordRoute /> },
      { path: 'auth/confirmar', element: <ConfirmEmailRoute /> },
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
                children: [
                  { index: true, element: <DashboardRoute /> },
                  { path: 'movimentacoes', element: <TransactionsRoute /> },
                  { path: 'movimentacoes/recorrencias', element: <RecurrencesRoute /> },
                  { path: 'movimentacoes/importar', element: <ImportStatementRoute /> },
                  { path: 'contas-a-pagar', element: <PayablesRoute /> },
                  { path: 'contas', element: <AccountsRoute /> },
                  { path: 'cartoes', element: <CardsRoute /> },
                  { path: 'cartoes/:cardId', element: <CardRoute /> },
                  { path: 'planejamento', element: <BudgetRoute /> },
                  { path: 'planejamento/metas', element: <GoalsRoute /> },
                  { path: 'planejamento/metas/:goalId', element: <GoalRoute /> },
                  { path: 'documentos', element: <DocumentsRoute /> },
                  { path: 'relatorios', element: <ReportsIndexRoute /> },
                  {
                    element: <MeiOnly />,
                    children: [
                      { path: 'recebimentos', element: <TransactionsRoute variant="income" /> },
                      { path: 'despesas', element: <TransactionsRoute variant="expense" /> },
                      { path: 'clientes', element: <ClientsRoute /> },
                      { path: 'notas-fiscais', element: <FiscalNotesRoute /> },
                      {
                        path: 'notas-fiscais/arquivos',
                        element: <FiscalNotesArchiveRoute />,
                      },
                      { path: 'faturamento', element: <RevenueRoute /> },
                      { path: 'obrigacoes', element: <ObligationsRoute /> },
                      { path: 'relatorios/resultado', element: <ReportsRoute /> },
                    ],
                  },
                  { path: 'configuracoes', element: <SettingsRoute /> },
                ],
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
