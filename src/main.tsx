import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import { PageError } from '@/components/shared/PageStatus'
import { supabaseConfigError } from '@/lib/supabase/client'
import '@/styles/index.css'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Elemento #root não encontrado em index.html')
}

createRoot(rootElement).render(
  <StrictMode>
    {supabaseConfigError ? (
      <PageError
        title="Sistema indisponível"
        description={
          import.meta.env.DEV
            ? `${supabaseConfigError} Copie .env.example para .env.local.`
            : 'O sistema está temporariamente indisponível. Tente novamente mais tarde.'
        }
      />
    ) : (
      <App />
    )}
  </StrictMode>,
)
