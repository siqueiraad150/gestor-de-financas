import type { EmailOtpType } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase/client'
import { authErrorMessage } from '@/features/auth/authErrors'
import type { SignInValues, SignUpValues } from '@/features/auth/validation'

export type AuthResult<T = void> = { ok: true; data: T } | { ok: false; message: string }

export async function signIn(values: SignInValues): Promise<AuthResult> {
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email.trim(),
      password: values.password,
    })
    return error ? { ok: false, message: authErrorMessage(error) } : { ok: true, data: undefined }
  } catch (error) {
    return { ok: false, message: authErrorMessage(error) }
  }
}

/**
 * Cria a conta. `needsEmailConfirmation` é true quando o projeto exige confirmação de e-mail
 * (sem sessão no retorno). O perfil é criado no banco por trigger, com o nome informado.
 */
export async function signUp(
  values: SignUpValues,
): Promise<AuthResult<{ needsEmailConfirmation: boolean }>> {
  try {
    const { data, error } = await supabase.auth.signUp({
      email: values.email.trim(),
      password: values.password,
      options: {
        data: { full_name: values.fullName.trim() },
        emailRedirectTo: `${window.location.origin}/app`,
      },
    })
    if (error) return { ok: false, message: authErrorMessage(error) }
    return { ok: true, data: { needsEmailConfirmation: !data.session } }
  } catch (error) {
    return { ok: false, message: authErrorMessage(error) }
  }
}

export async function signOut(): Promise<AuthResult> {
  try {
    const { error } = await supabase.auth.signOut()
    return error ? { ok: false, message: authErrorMessage(error) } : { ok: true, data: undefined }
  } catch (error) {
    return { ok: false, message: authErrorMessage(error) }
  }
}

/**
 * Pede o e-mail de redefinição. Por segurança, a tela não revela se o e-mail tem conta:
 * só erros de limite e de conexão são mostrados.
 */
export async function requestPasswordReset(email: string): Promise<AuthResult> {
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    })
    if (error && (error.status === 429 || error.name === 'AuthRetryableFetchError')) {
      return { ok: false, message: authErrorMessage(error) }
    }
    return { ok: true, data: undefined }
  } catch (error) {
    return { ok: false, message: authErrorMessage(error) }
  }
}

/** Valida o link recebido por e-mail (token_hash) e cria a sessão. */
export async function verifyEmailLink(tokenHash: string, type: EmailOtpType): Promise<AuthResult> {
  try {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
    return error ? { ok: false, message: authErrorMessage(error) } : { ok: true, data: undefined }
  } catch (error) {
    return { ok: false, message: authErrorMessage(error) }
  }
}

export async function hasSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession()
  return !!data.session
}

export async function updatePassword(password: string): Promise<AuthResult> {
  try {
    const { error } = await supabase.auth.updateUser({ password })
    return error ? { ok: false, message: authErrorMessage(error) } : { ok: true, data: undefined }
  } catch (error) {
    return { ok: false, message: authErrorMessage(error) }
  }
}
