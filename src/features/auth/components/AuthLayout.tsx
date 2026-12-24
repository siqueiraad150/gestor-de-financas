import type { ReactNode } from 'react'
import { Briefcase, ShieldCheck, UserRound } from 'lucide-react'

const points = [
  {
    icon: UserRound,
    title: 'Pessoal e MEI em uma conta',
    text: 'Ative um ou os dois ambientes e alterne entre eles quando precisar.',
  },
  {
    icon: Briefcase,
    title: 'Ambientes independentes',
    text: 'Saldos, categorias e relatórios de cada ambiente nunca se misturam.',
  },
  {
    icon: ShieldCheck,
    title: 'Acesso restrito aos seus dados',
    text: 'Regras de acesso no banco impedem que outra conta veja suas informações.',
  },
]

export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <p className="text-sm font-semibold tracking-tight">Gestor Financeiro</p>
        <div className="flex flex-1 items-center">
          <div className="mx-auto w-full max-w-sm py-10">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-muted-foreground mt-2">{description}</p>
            <div className="mt-8">{children}</div>
            {footer && <div className="text-muted-foreground mt-6 text-sm">{footer}</div>}
          </div>
        </div>
      </main>

      <aside
        className="bg-primary text-primary-foreground hidden flex-col justify-end px-10 py-12 lg:flex"
        aria-label="Sobre o sistema"
      >
        <p className="max-w-sm text-2xl leading-snug font-semibold">
          Suas finanças pessoais e as do seu MEI, organizadas e separadas.
        </p>
        <ul className="mt-10 space-y-6">
          {points.map(({ icon: Icon, title: pointTitle, text }) => (
            <li key={pointTitle} className="flex gap-4">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-white/10">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-medium">{pointTitle}</p>
                <p className="text-navy-100 mt-0.5 text-sm">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}
