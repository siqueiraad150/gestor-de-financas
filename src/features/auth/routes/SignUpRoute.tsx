import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { signUp } from '@/features/auth/api'
import { AuthLayout } from '@/features/auth/components/AuthLayout'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { PasswordInput } from '@/features/auth/components/PasswordInput'
import {
  PASSWORD_MIN_LENGTH,
  validateSignUp,
  type FieldErrors,
  type SignUpValues,
} from '@/features/auth/validation'

export function SignUpRoute() {
  const [values, setValues] = useState<SignUpValues>({ fullName: '', email: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors<SignUpValues>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null)

  const update = (field: keyof SignUpValues) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateSignUp(values)
    setErrors(validation)
    if (Object.keys(validation).length > 0) return

    setSubmitting(true)
    const result = await signUp(values)
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    if (result.data.needsEmailConfirmation) {
      setConfirmationSentTo(values.email.trim())
      setSubmitting(false)
    }
    // Sem confirmação: a sessão é criada e o redirecionamento acontece automaticamente.
  }

  if (confirmationSentTo) {
    return (
      <AuthLayout
        title="Confirme seu e-mail"
        description="Falta pouco para acessar sua conta."
        footer={
          <Link to="/entrar" className="text-foreground font-medium underline underline-offset-4">
            Voltar para entrar
          </Link>
        }
      >
        <div role="status" className="border-border bg-card flex gap-3 rounded-lg border p-4">
          <MailCheck className="text-income mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <p className="text-sm">
            Enviamos um link de confirmação para{' '}
            <strong className="font-medium">{confirmationSentTo}</strong>. Abra o e-mail e clique no
            link para ativar a conta. Se não encontrar, verifique a pasta de spam.
          </p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Criar conta"
      description="Depois do cadastro, você escolhe se quer usar o ambiente Pessoal, o MEI ou os dois."
      footer={
        <>
          Já tem conta?{' '}
          <Link to="/entrar" className="text-foreground font-medium underline underline-offset-4">
            Entrar
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate>
        <FieldGroup>
          <FormAlert message={formError} />
          <Field data-invalid={!!errors.fullName}>
            <FieldLabel htmlFor="signup-name">Nome</FieldLabel>
            <Input
              id="signup-name"
              autoComplete="name"
              value={values.fullName}
              onChange={(e) => update('fullName')(e.target.value)}
              aria-invalid={!!errors.fullName}
              aria-describedby={errors.fullName ? 'signup-name-error' : undefined}
            />
            {errors.fullName && <FieldError id="signup-name-error">{errors.fullName}</FieldError>}
          </Field>
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="signup-email">E-mail</FieldLabel>
            <Input
              id="signup-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={values.email}
              onChange={(e) => update('email')(e.target.value)}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'signup-email-error' : undefined}
            />
            {errors.email && <FieldError id="signup-email-error">{errors.email}</FieldError>}
          </Field>
          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="signup-password">Senha</FieldLabel>
            <PasswordInput
              id="signup-password"
              autoComplete="new-password"
              value={values.password}
              onChange={(e) => update('password')(e.target.value)}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'signup-password-error' : 'signup-password-help'}
            />
            {errors.password ? (
              <FieldError id="signup-password-error">{errors.password}</FieldError>
            ) : (
              <FieldDescription id="signup-password-help">
                Pelo menos {PASSWORD_MIN_LENGTH} caracteres, com letras e números.
              </FieldDescription>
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
            {submitting ? 'Criando conta…' : 'Criar conta'}
          </Button>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
