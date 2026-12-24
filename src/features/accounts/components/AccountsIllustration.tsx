import { cn } from '@/lib/utils'

/**
 * Ilustração do estado vazio: três "contas" empilhadas, em formas abstratas.
 * Sem números nem nomes: não é um exemplo de dado e não pode ser confundido com um.
 * Usa a cor do ambiente (verde no Pessoal, oceano no MEI).
 */
export function AccountsIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 200" aria-hidden="true" className={cn('text-workspace', className)}>
      {/* sombra de base */}
      <ellipse cx="120" cy="184" rx="88" ry="8" className="fill-navy-100" />

      {/* conta de trás */}
      <g transform="rotate(-8 120 100)">
        <rect x="44" y="40" width="152" height="92" rx="10" className="fill-navy-100" />
      </g>

      {/* conta do meio */}
      <g transform="rotate(-3 120 110)">
        <rect
          x="38"
          y="56"
          width="164"
          height="96"
          rx="10"
          className="fill-workspace-soft stroke-navy-100"
          strokeWidth="1.5"
        />
        <rect x="54" y="74" width="40" height="8" rx="4" fill="currentColor" opacity="0.35" />
      </g>

      {/* conta da frente (azul-marinho, como o painel de saldo) */}
      <rect x="30" y="76" width="180" height="100" rx="12" className="fill-navy-900" />
      <circle cx="54" cy="100" r="9" fill="currentColor" />
      <circle cx="64" cy="100" r="9" className="fill-white" opacity="0.25" />
      <rect x="48" y="128" width="96" height="10" rx="5" className="fill-white" opacity="0.9" />
      <rect x="48" y="146" width="60" height="6" rx="3" className="fill-white" opacity="0.35" />
      <rect x="150" y="146" width="44" height="6" rx="3" fill="currentColor" />
    </svg>
  )
}
