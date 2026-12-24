import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/**
 * Erro de configuração exibido no lugar da aplicação quando as variáveis não existem.
 * Somente a chave PUBLICÁVEL pode estar aqui: ela vai para o navegador.
 * A proteção dos dados é feita pelo RLS no banco, não pelo segredo desta chave.
 */
export const supabaseConfigError: string | null =
  !url || !publishableKey
    ? 'Configuração ausente: defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.'
    : null

export const supabase = createClient<Database>(
  url ?? 'http://supabase-nao-configurado.invalid',
  publishableKey ?? 'chave-nao-configurada',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  },
)
