/**
 * Validação de formulários de autenticação (UX no cliente).
 * As mesmas regras são aplicadas pelo servidor (Supabase Auth: mínimo 8, letras e números).
 */
export interface SignUpValues {
  fullName: string
  email: string
  password: string
}

export type SignInValues = Omit<SignUpValues, 'fullName'>

export type FieldErrors<T> = Partial<Record<keyof T, string>>

export const PASSWORD_MIN_LENGTH = 8

// Validação pragmática: o servidor confirma o endereço de fato.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateEmail(email: string): string | undefined {
  const value = email.trim()
  if (!value) return 'Informe seu e-mail.'
  if (!EMAIL_PATTERN.test(value)) return 'Informe um e-mail válido, como nome@exemplo.com.'
  return undefined
}

export function validateNewPassword(password: string): string | undefined {
  if (!password) return 'Crie uma senha.'
  if (password.length < PASSWORD_MIN_LENGTH)
    return `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) return 'Use letras e números na senha.'
  return undefined
}

export function validateFullName(fullName: string): string | undefined {
  const value = fullName.trim()
  if (!value) return 'Informe seu nome.'
  if (value.length > 120) return 'Use no máximo 120 caracteres.'
  return undefined
}

function compact<T>(errors: FieldErrors<T>): FieldErrors<T> {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as FieldErrors<T>
}

export function validateSignUp(values: SignUpValues): FieldErrors<SignUpValues> {
  return compact({
    fullName: validateFullName(values.fullName),
    email: validateEmail(values.email),
    password: validateNewPassword(values.password),
  })
}

export function validateSignIn(values: SignInValues): FieldErrors<SignInValues> {
  return compact({
    email: validateEmail(values.email),
    // No login só exigimos preenchimento: regras de criação não se aplicam a senhas antigas.
    password: values.password ? undefined : 'Informe sua senha.',
  })
}
