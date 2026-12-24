import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import type { EmailOtpType } from '@supabase/supabase-js'
import { Button } from '@/components/ui/button'
import { PageLoading } from '@/components/shared/PageStatus'
import { verifyEmailLink } from '@/features/auth/api'
import { AuthLayout } from '@/features/auth/components/AuthLayout'
import { FormAlert } from '@/features/auth/components/FormAlert'

const CONFIRMATION_TYPES: EmailOtpType[] = ['email', 'signup']

/** Destino do link de confirmação de cadastro (?token_hash=...&type=email). */
export function ConfirmEmailRoute() {
  const [params] = useSearchParams()
  const tokenHash = params.get('token_hash')
  const type = params.get('type') as EmailOtpType | null
  // Link malformado é detectado na renderização, sem chamar o servidor.
  const wellFormed = !!tokenHash && !!type && CONFIRMATION_TYPES.includes(type)

  const [state, setState] = useState<'verifying' | 'confirmed' | 'invalid'>('verifying')
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (!wellFormed || !tokenHash || !type || started.current) return
    started.current = true
    verifyEmailLink(tokenHash, type).then((result) => {
      if (!result.ok) setError(result.message)
      setState(result.ok ? 'confirmed' : 'invalid')
    })
  }, [wellFormed, tokenHash, type])

  const effectiveState = wellFormed ? state : 'invalid'

  if (effectiveState === 'verifying') return <PageLoading label="Confirmando e-mail…" />
  if (effectiveState === 'confirmed') return <Navigate to="/app" replace />

  return (
    <AuthLayout
      title="Não foi possível confirmar"
      description="O link de confirmação vale por 1 hora e só pode ser usado uma vez."
    >
      <FormAlert message={error ?? 'Link de confirmação inválido.'} />
      <p className="text-muted-foreground mt-4 text-sm">
        Se você já confirmou antes, basta entrar. Caso contrário, faça o cadastro novamente para
        receber um novo link.
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg" className="flex-1">
          <Link to="/entrar">Entrar</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="flex-1">
          <Link to="/cadastro">Criar conta</Link>
        </Button>
      </div>
    </AuthLayout>
  )
}
