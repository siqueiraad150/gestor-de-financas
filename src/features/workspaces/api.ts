import { supabase } from '@/lib/supabase/client'
import type { Workspace, WorkspaceKind } from '@/features/workspaces/types'
import { sortWorkspaces } from '@/features/workspaces/workspaceKinds'

export type ApiResult<T> = { ok: true; data: T } | { ok: false; message: string }

const LOAD_ERROR =
  'Não foi possível carregar seus ambientes. Verifique sua conexão e tente novamente.'

/** Lista os ambientes ativos do usuário. O RLS garante que só retornam ambientes dos quais ele é membro. */
export async function listWorkspaces(): Promise<ApiResult<Workspace[]>> {
  try {
    const { data, error } = await supabase.from('workspaces').select('*').is('archived_at', null)
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: sortWorkspaces(data) }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

/** Cria um ambiente pela função do banco (o dono é sempre o usuário autenticado). */
export async function createWorkspace(
  kind: WorkspaceKind,
  name: string,
): Promise<ApiResult<Workspace>> {
  try {
    const { data, error } = await supabase.rpc('create_workspace', { p_kind: kind, p_name: name })
    if (error) {
      return {
        ok: false,
        message:
          error.code === '23505'
            ? 'Você já possui um ambiente deste tipo.'
            : 'Não foi possível criar o ambiente. Tente novamente.',
      }
    }
    return { ok: true, data }
  } catch {
    return { ok: false, message: 'Não foi possível criar o ambiente. Tente novamente.' }
  }
}
