import { Link } from 'react-router'

export function NotFoundRoute() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-semibold">Página não encontrada</h1>
      <p className="mt-2">O endereço acessado não existe.</p>
      <Link to="/" className="mt-4 inline-block underline">
        Voltar para o início
      </Link>
    </main>
  )
}
