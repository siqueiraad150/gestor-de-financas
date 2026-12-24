import type { Session } from '@supabase/supabase-js'
import { vi } from 'vitest'
import type { Workspace, WorkspaceKind } from '@/features/workspaces/types'

/**
 * Supabase falso para testes de interface. Estado controlável por teste; nenhuma chamada de rede.
 */
type AuthListener = (event: string, session: Session | null) => void

export const fakeState = {
  session: null as Session | null,
  workspaces: [] as Workspace[],
  listError: false,
  signInError: null as { code: string } | null,
  signUpReturnsSession: true,
  validTokenHash: 'token-valido',
  updateUserError: null as { code: string } | null,
}

const listeners = new Set<AuthListener>()

export function makeSession(fullName = 'Ana Souza', id = 'user-1'): Session {
  return {
    access_token: 't',
    refresh_token: 'r',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id,
      email: 'ana@exemplo.com',
      app_metadata: {},
      user_metadata: { full_name: fullName },
      aud: 'authenticated',
      created_at: '2026-12-24T00:00:00Z',
    },
  } as Session
}

export function makeWorkspace(kind: WorkspaceKind, id = `ws-${kind}`): Workspace {
  return {
    id,
    kind,
    name: kind === 'personal' ? 'Pessoal' : 'MEI',
    owner_id: 'user-1',
    time_zone: 'America/Sao_Paulo',
    archived_at: null,
    created_at: '2026-12-24T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  }
}

function setSession(session: Session | null) {
  fakeState.session = session
  for (const listener of listeners) listener(session ? 'SIGNED_IN' : 'SIGNED_OUT', session)
}

export const fakeSupabase = {
  auth: {
    getSession: vi.fn(async () => ({ data: { session: fakeState.session }, error: null })),
    onAuthStateChange: vi.fn((callback: AuthListener) => {
      listeners.add(callback)
      return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } }
    }),
    signInWithPassword: vi.fn(async () => {
      if (fakeState.signInError) return { data: { session: null }, error: fakeState.signInError }
      const session = makeSession()
      setSession(session)
      return { data: { session }, error: null }
    }),
    signUp: vi.fn(async ({ options }: { options?: { data?: { full_name?: string } } }) => {
      if (!fakeState.signUpReturnsSession) return { data: { session: null, user: {} }, error: null }
      const session = makeSession(options?.data?.full_name)
      setSession(session)
      return { data: { session }, error: null }
    }),
    resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
    verifyOtp: vi.fn(async ({ token_hash }: { token_hash: string }) => {
      if (token_hash !== fakeState.validTokenHash) {
        return { data: { session: null }, error: { code: 'otp_expired', status: 403 } }
      }
      const session = makeSession()
      setSession(session)
      return { data: { session }, error: null }
    }),
    updateUser: vi.fn(async () =>
      fakeState.updateUserError
        ? { data: { user: null }, error: fakeState.updateUserError }
        : { data: { user: fakeState.session?.user ?? null }, error: null },
    ),
    signOut: vi.fn(async () => {
      setSession(null)
      return { error: null }
    }),
  },
  from: vi.fn(() => ({
    select: () => ({
      is: async () =>
        fakeState.listError
          ? { data: null, error: { message: 'falha' } }
          : { data: [...fakeState.workspaces], error: null },
    }),
  })),
  rpc: vi.fn(async (_fn: string, args: { p_kind: WorkspaceKind; p_name: string }) => {
    if (fakeState.workspaces.some((w) => w.kind === args.p_kind)) {
      return { data: null, error: { code: '23505' } }
    }
    const workspace = { ...makeWorkspace(args.p_kind), name: args.p_name }
    fakeState.workspaces.push(workspace)
    return { data: workspace, error: null }
  }),
}

export function resetFakeSupabase() {
  fakeState.session = null
  fakeState.workspaces = []
  fakeState.listError = false
  fakeState.signInError = null
  fakeState.signUpReturnsSession = true
  fakeState.validTokenHash = 'token-valido'
  fakeState.updateUserError = null
  listeners.clear()
  vi.clearAllMocks()
}
