import { Navigate, Outlet, useLocation } from 'react-router'
import { PageLoading } from '@/components/shared/PageStatus'
import { useAuth } from '@/features/auth/useAuth'

/** Rotas que exigem login. Guarda o destino para voltar após entrar. */
export function RequireAuth() {
  const auth = useAuth()
  const location = useLocation()

  if (auth.status === 'loading') return <PageLoading label="Verificando sessão…" />
  if (auth.status === 'signedOut') {
    return <Navigate to="/entrar" replace state={{ from: location.pathname }} />
  }
  return <Outlet />
}

/** Rotas públicas de autenticação: quem já está logado vai direto para o app. */
export function RedirectIfAuthenticated() {
  const auth = useAuth()
  const location = useLocation()
  if (auth.status === 'loading') return <PageLoading label="Verificando sessão…" />
  if (auth.status === 'signedIn') {
    const from = (location.state as { from?: unknown } | null)?.from
    // Só aceita caminhos internos do app (evita redirecionamento para fora).
    const target = typeof from === 'string' && from.startsWith('/app') ? from : '/app'
    return <Navigate to={target} replace />
  }
  return <Outlet />
}

export function RootRedirect() {
  const auth = useAuth()
  if (auth.status === 'loading') return <PageLoading label="Verificando sessão…" />
  return <Navigate to={auth.status === 'signedIn' ? '/app' : '/entrar'} replace />
}
