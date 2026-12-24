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
