import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { PageLoading } from '@/components/shared/PageStatus'
import { hasSession, updatePassword, verifyEmailLink } from '@/features/auth/api'
import { AuthLayout } from '@/features/auth/components/AuthLayout'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { PasswordInput } from '@/features/auth/components/PasswordInput'
import { PASSWORD_MIN_LENGTH, validateNewPassword } from '@/features/auth/validation'

type LinkState = 'verifying' | 'ready' | 'invalid'

/**
 * Destino do link "redefinir senha".
 * Aceita o link próprio (?token_hash=...&type=recovery, funciona em qualquer aparelho)
 * e o link padrão do Supabase (sessão criada automaticamente a partir da URL).
 */
export function ResetPasswordRoute() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [linkState, setLinkState] = useState<LinkState>('verifying')
  const [linkError, setLinkError] = useState<string | null>(null)
  const started = useRef(false)

  const [password, setPassword] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    // Evita verificar duas vezes (o token só pode ser usado uma vez; StrictMode repete efeitos).
    if (started.current) return
    started.current = true
    const tokenHash = params.get('token_hash')
    const verify =
      tokenHash && params.get('type') === 'recovery'
        ? verifyEmailLink(tokenHash, 'recovery').then((r) => {
            if (!r.ok) setLinkError(r.message)
            return r.ok
          })
        : hasSession()
    verify.then((ok) => setLinkState(ok ? 'ready' : 'invalid'))
  }, [params])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const error = validateNewPassword(password)
    setFieldError(error)
    if (error) return

    setSubmitting(true)
    const result = await updatePassword(password)
    setSubmitting(false)
    if (!result.ok) {
      setFormError(result.message)
      return
    }
    toast.success('Senha alterada', { description: 'Use a nova senha nos próximos acessos.' })
    navigate('/app', { replace: true })
  }

  if (linkState === 'verifying') return <PageLoading label="Validando link…" />

  if (linkState === 'invalid') {
    return (
      <AuthLayout
        title="Link inválido ou expirado"
        description="Por segurança, o link de redefinição vale por 1 hora e só pode ser usado uma vez."
      >
        <FormAlert message={linkError ?? 'Não foi possível validar este link.'} />
        <Button asChild size="lg" className="mt-6 w-full">
          <Link to="/recuperar-senha">Pedir um novo link</Link>
        </Button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Criar nova senha" description="Escolha uma senha que você não usa em outros sites.">
      <form onSubmit={handleSubmit} noValidate>
        <FieldGroup>
          <FormAlert message={formError} />
          <Field data-invalid={!!fieldError}>
            <FieldLabel htmlFor="reset-password">Nova senha</FieldLabel>
            <PasswordInput
              id="reset-password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setFieldError(undefined)
              }}
              aria-invalid={!!fieldError}
              aria-describedby={fieldError ? 'reset-password-error' : 'reset-password-help'}
            />
            {fieldError ? (
              <FieldError id="reset-password-error">{fieldError}</FieldError>
            ) : (
              <FieldDescription id="reset-password-help">
                Pelo menos {PASSWORD_MIN_LENGTH} caracteres, com letras e números.
              </FieldDescription>
            )}
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={submitting} aria-busy={submitting}>
            {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {submitting ? 'Salvando…' : 'Salvar nova senha'}
          </Button>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
