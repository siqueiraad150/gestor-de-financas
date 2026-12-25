import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { fakeSupabase, resetFakeSupabase } from '@/test/fakeSupabase'
import { resetRecurrenceSync } from '@/features/recurrences/sync'

// Nenhum teste de interface acessa o Supabase real.
vi.mock('@/lib/supabase/client', () => ({
  supabase: fakeSupabase,
  supabaseConfigError: null,
}))

afterEach(() => {
  cleanup()
  resetFakeSupabase()
  resetRecurrenceSync()
  localStorage.clear()
})

// O jsdom não implementa APIs que o Select do Radix usa ao abrir a lista de opções.
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.releasePointerCapture = () => {}
}
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
