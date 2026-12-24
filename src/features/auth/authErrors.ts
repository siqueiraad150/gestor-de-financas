/**
 * Traduz erros do Supabase Auth para mensagens úteis, sem expor detalhes internos.
 * Códigos: https://supabase.com/docs/guides/auth/debugging/error-codes
 */
const messages: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_not_confirmed: 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.',
  user_already_exists: 'Já existe uma conta com este e-mail.',
  email_exists: 'Já existe uma conta com este e-mail.',
  weak_password: 'A senha precisa ter pelo menos 8 caracteres, com letras e números.',
  over_request_rate_limit: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos.',
  over_email_send_rate_limit: 'Muitos e-mails enviados em pouco tempo. Aguarde alguns minutos.',
  email_address_not_authorized:
    'Não foi possível enviar o e-mail de confirmação no momento. Tente novamente mais tarde.',
  email_address_invalid: 'Este endereço de e-mail não é aceito. Verifique e tente novamente.',
  signup_disabled: 'Novos cadastros estão temporariamente desativados.',
  validation_failed: 'Verifique os dados informados.',
  same_password: 'A nova senha precisa ser diferente da atual.',
  otp_expired: 'Este link expirou ou já foi usado. Peça um novo.',
}

export const GENERIC_AUTH_ERROR = 'Não foi possível concluir agora. Tente novamente.'
export const NETWORK_AUTH_ERROR =
  'Sem conexão com o servidor. Verifique sua internet e tente novamente.'

export function authErrorMessage(error: unknown): string {
  if (!error || typeof error !== 'object') return GENERIC_AUTH_ERROR
  const { code, name, status } = error as { code?: string; name?: string; status?: number }
  if (code && messages[code]) return messages[code]
  if (name === 'AuthRetryableFetchError' || status === 0) return NETWORK_AUTH_ERROR
  if (status === 429) return messages.over_request_rate_limit
  return GENERIC_AUTH_ERROR
}
