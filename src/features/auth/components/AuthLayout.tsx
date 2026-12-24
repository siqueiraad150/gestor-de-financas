import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { Briefcase, ShieldCheck, UserRound } from 'lucide-react'
import { Brand } from '@/components/shared/BrandMark'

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
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,36rem)]">
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <Brand tone="dark" />
        <div className="flex flex-1 items-center">
          <div className="mx-auto w-full max-w-sm py-10">
            <h1 className="font-display text-4xl leading-tight tracking-tight">{title}</h1>
            <p className="text-muted-foreground mt-2">{description}</p>
            <div className="mt-8">{children}</div>
            {footer && <div className="text-muted-foreground mt-6 text-sm">{footer}</div>}
          </div>
        </div>
      </main>

      <aside
        className="bg-navy-900 relative isolate hidden flex-col justify-between overflow-hidden px-10 py-12 text-white lg:flex"
        aria-label="Sobre o sistema"
      >
        <div aria-hidden="true" className="bg-dots pointer-events-none absolute inset-0 -z-10" />

        <p className="font-display max-w-md text-5xl leading-[1.05] tracking-tight">
          Pessoal e MEI, <em className="text-green-300">cada um</em> no seu lugar.
        </p>

        <TwoWorkspacesIllustration />

        <ul className="space-y-5">
          {points.map(({ icon: Icon, title: pointTitle, text }) => (
            <li key={pointTitle} className="flex gap-4">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-white/10">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-medium">{pointTitle}</p>
                <p className="text-navy-200 mt-0.5 text-sm">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}

/**
 * Dois "painéis" abstratos, um por ambiente, separados por uma divisória.
 * Só formas: não exibe valores (não é um exemplo de dado real).
 */
function TwoWorkspacesIllustration() {
  const panels = [
    { label: 'Pessoal', dot: 'bg-green-300', bar: 'bg-green-300', rotate: -3, y: 0 },
    { label: 'MEI', dot: 'bg-ocean-300', bar: 'bg-ocean-300', rotate: 2, y: 18 },
  ]
  return (
    <div aria-hidden="true" className="my-10 grid max-w-md grid-cols-2 gap-5">
      {panels.map((panel, index) => (
        <motion.div
          key={panel.label}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: panel.y }}
          transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1], delay: 0.15 + index * 0.1 }}
          style={{ rotate: panel.rotate }}
          className="rounded-xl bg-white/[0.06] p-4 ring-1 ring-white/10"
        >
          <p className="flex items-center gap-2 text-sm font-medium">
            <span className={`size-2 rounded-full ${panel.dot}`} />
            {panel.label}
          </p>
          <div className="mt-5 h-3 w-3/4 rounded-full bg-white/80" />
          <div className="mt-2 h-2 w-1/2 rounded-full bg-white/25" />
          <div className="mt-5 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-white/10">
            <span className={`h-full w-1/2 ${panel.bar}`} />
            <span className="h-full w-1/4 bg-white/60" />
          </div>
          <div className="mt-4 space-y-2">
            <div className="h-1.5 w-full rounded-full bg-white/15" />
            <div className="h-1.5 w-5/6 rounded-full bg-white/15" />
          </div>
        </motion.div>
      ))}
    </div>
  )
}
