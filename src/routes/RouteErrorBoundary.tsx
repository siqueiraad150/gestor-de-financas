import { Link } from 'react-router'

/** Exibe uma mensagem útil sem expor detalhes internos do erro. */
export function RouteErrorBoundary() {
  return (
    <main role="alert" className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-semibold">Algo deu errado</h1>
      <p className="mt-2">Não foi possível carregar esta página. Tente novamente em instantes.</p>
      <Link to="/" className="mt-4 inline-block underline">
        Voltar para o início
      </Link>
    </main>
  )
}
