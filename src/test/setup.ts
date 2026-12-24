import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { fakeSupabase, resetFakeSupabase } from '@/test/fakeSupabase'

// Nenhum teste de interface acessa o Supabase real.
vi.mock('@/lib/supabase/client', () => ({
  supabase: fakeSupabase,
  supabaseConfigError: null,
}))

afterEach(() => {
  cleanup()
  resetFakeSupabase()
  localStorage.clear()
})
