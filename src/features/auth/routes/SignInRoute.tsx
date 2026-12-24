import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { signIn } from '@/features/auth/api'
import { AuthLayout } from '@/features/auth/components/AuthLayout'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { PasswordInput } from '@/features/auth/components/PasswordInput'
import { validateSignIn, type FieldErrors, type SignInValues } from '@/features/auth/validation'

export function SignInRoute() {
  const [values, setValues] = useState<SignInValues>({ email: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors<SignInValues>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (field: keyof SignInValues) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateSignIn(values)
    setErrors(validation)
    if (Object.keys(validation).length > 0) return

    setSubmitting(true)
    const result = await signIn(values)
    // Em caso de sucesso, a mudança de sessão redireciona para o app.
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Entrar"
      description="Acesse seus ambientes Pessoal e MEI."
      footer={
        <>
          Ainda não tem conta?{' '}
          <Link to="/cadastro" className="text-foreground font-medium underline underline-offset-4">
            Criar conta
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate>
        <FieldGroup>
          <FormAlert message={formError} />
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="signin-email">E-mail</FieldLabel>
            <Input
              id="signin-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={values.email}
              onChange={(e) => update('email')(e.target.value)}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'signin-email-error' : undefined}
            />
            {errors.email && <FieldError id="signin-email-error">{errors.email}</FieldError>}
          </Field>
          <Field data-invalid={!!errors.password}>
            <div className="flex items-center justify-between gap-3">
              <FieldLabel htmlFor="signin-password">Senha</FieldLabel>
              <Link
                to="/recuperar-senha"
                className="text-muted-foreground hover:text-foreground text-sm font-medium underline-offset-4 hover:underline"
              >
                Esqueci minha senha
              </Link>
            </div>
            <PasswordInput
              id="signin-password"
              autoComplete="current-password"
              value={values.password}
              onChange={(e) => update('password')(e.target.value)}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'signin-password-error' : undefined}
            />
            {errors.password && (
              <FieldError id="signin-password-error">{errors.password}</FieldError>
            )}
          </Field>
          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={submitting}
            aria-busy={submitting}
          >
            {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
            {submitting ? 'Entrando…' : 'Entrar'}
          </Button>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
