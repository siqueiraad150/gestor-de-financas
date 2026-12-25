import { supabase } from '@/lib/supabase/client'
import type { ApiResult } from '@/features/workspaces/api'
import type { CategoryKind } from '@/features/transactions/types'

const SAVE_ERROR = 'Não foi possível salvar a categoria. Tente novamente.'

/** Erros do banco traduzidos (sem detalhes internos). */
function saveErrorMessage(code: string | undefined): string {
  switch (code) {
    case '23505':
      return 'Já existe uma categoria ativa com esse nome neste tipo.'
    case '42501':
      return 'Você não tem permissão para alterar as categorias deste ambiente.'
    case '23514':
      return 'O nome precisa ter entre 1 e 60 caracteres.'
    default:
      return SAVE_ERROR
  }
}

export async function createCategory(
  workspaceId: string,
  kind: CategoryKind,
  name: string,
): Promise<ApiResult<null>> {
  try {
    const { error } = await supabase
      .from('categories')
      .insert({ workspace_id: workspaceId, kind, name })
    if (error) return { ok: false, message: saveErrorMessage(error.code) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/** Update filtrado pelo RLS (0 linhas, sem erro) vira erro de permissão, nunca sucesso falso. */
async function updateCategory(
  id: string,
  changes: { name?: string; archived_at?: string | null },
): Promise<ApiResult<null>> {
  try {
    const { data, error } = await supabase
      .from('categories')
      .update(changes)
      .eq('id', id)
      .select('id')
    if (error) return { ok: false, message: saveErrorMessage(error.code) }
    if (data.length === 0) return { ok: false, message: saveErrorMessage('42501') }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/** Renomear muda o nome também nos lançamentos antigos (a categoria é a mesma). */
export function renameCategory(id: string, name: string) {
  return updateCategory(id, { name })
}

/**
 * Arquivar: some das opções de novos lançamentos; os lançamentos existentes continuam com ela.
 * Nada é excluído.
 */
export function setCategoryArchived(id: string, archived: boolean) {
  return updateCategory(id, { archived_at: archived ? new Date().toISOString() : null })
}
