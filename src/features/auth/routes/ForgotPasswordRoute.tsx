import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { requestPasswordReset } from '@/features/auth/api'
import { AuthLayout } from '@/features/auth/components/AuthLayout'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { validateEmail } from '@/features/auth/validation'

const backToSignIn = (
  <Link to="/entrar" className="font-medium text-foreground underline underline-offset-4">
    Voltar para entrar
  </Link>
)

export function ForgotPasswordRoute() {
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const error = validateEmail(email)
    setFieldError(error)
    if (error) return

    setSubmitting(true)
    const result = await requestPasswordReset(email)
    setSubmitting(false)
    if (!result.ok) setFormError(result.message)
    else setSentTo(email.trim())
  }

  if (sentTo) {
    return (
      <AuthLayout title="Verifique seu e-mail" description="Enviamos as instruções, se a conta existir." footer={backToSignIn}>
        <div role="status" className="flex gap-3 rounded-lg border border-border bg-card p-4">
          <MailCheck className="mt-0.5 size-5 shrink-0 text-income" aria-hidden="true" />
          <p className="text-sm">
            Se houver uma conta com <strong className="font-medium">{sentTo}</strong>, você receberá um
            link para criar uma nova senha em alguns minutos. O link vale por 1 hora. Verifique também a
            pasta de spam.
          </p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Esqueci minha senha"
      description="Informe o e-mail da sua conta para receber um link de redefinição."
      footer={backToSignIn}
    >
      <form onSubmit={handleSubmit} noValidate>
        <FieldGroup>
          <FormAlert message={formError} />
          <Field data-invalid={!!fieldError}>
            <FieldLabel htmlFor="forgot-email">E-mail</FieldLabel>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setFieldError(undefined)
              }}
              aria-invalid={!!fieldError}
              aria-describedby={fieldError ? 'forgot-email-error' : undefined}
            />
            {fieldError && <FieldError id="forgot-email-error">{fieldError}</FieldError>}
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={submitting} aria-busy={submitting}>
            {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {submitting ? 'Enviando…' : 'Enviar link'}
          </Button>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
