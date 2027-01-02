import { supabase } from '@/lib/supabase/client'
import { deleteDocument, listDocuments } from '@/features/documents/api'
import type { ApiResult } from '@/features/workspaces/api'
import type { Workspace } from '@/features/workspaces/types'

/** Tabelas com dados do ambiente, na ordem em que aparecem na exportação. */
export const EXPORT_TABLES = [
  'accounts',
  'categories',
  'transactions',
  'recurrences',
  'category_budgets',
  'goals',
  'goal_contributions',
  'documents',
  'business_profiles',
  'clients',
  'fiscal_notes',
  'mei_obligations',
] as const
type ExportTable = (typeof EXPORT_TABLES)[number]

export interface AccountExport {
  format: 'gestor-financeiro/v1'
  exportedAt: string
  note: string
  profile: unknown
  workspaces: { workspace: Workspace; data: Record<ExportTable, unknown[]> }[]
}

const LOAD_ERROR = 'Não foi possível gerar a exportação. Tente novamente.'

/**
 * Portabilidade (LGPD art. 18, V): tudo o que a pessoa pode ver, em JSON legível por máquina.
 * Arquivos enviados não vão no JSON (só os dados deles); baixe-os em Documentos.
 */
export async function exportAccountData(
  userId: string,
  workspaces: readonly Workspace[],
): Promise<ApiResult<AccountExport>> {
  try {
    const profile = await supabase.from('profiles').select('*').eq('id', userId)
    if (profile.error) return { ok: false, message: LOAD_ERROR }
    const result: AccountExport['workspaces'] = []
    for (const workspace of workspaces) {
      const data = {} as Record<ExportTable, unknown[]>
      for (const table of EXPORT_TABLES) {
        // Cada consulta passa pela RLS: só volta o que a pessoa tem permissão de ler.
        const { data: rows, error } = await supabase
          .from(table as 'accounts')
          .select('*')
          .eq('workspace_id', workspace.id)
        if (error) return { ok: false, message: LOAD_ERROR }
        data[table] = rows
      }
      result.push({ workspace, data })
    }
    return {
      ok: true,
      data: {
        format: 'gestor-financeiro/v1',
        exportedAt: new Date().toISOString(),
        note: 'Valores em centavos (amount_cents). Arquivos anexados não estão incluídos: baixe-os em Documentos.',
        profile: profile.data[0] ?? null,
        workspaces: result,
      },
    }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

export function downloadJson(filename: string, value: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: 'application/json;charset=utf-8' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const DELETE_CONFIRMATION = 'EXCLUIR'

/**
 * Exclui a conta: primeiro os arquivos privados dos ambientes de que a pessoa é dona (o banco
 * recusa enquanto restar arquivo), depois a função do banco apaga ambientes, dados e o login.
 */
export async function deleteAccount(
  userId: string,
  workspaces: readonly Workspace[],
  confirmation: string,
): Promise<ApiResult<null>> {
  if (confirmation !== DELETE_CONFIRMATION)
    return { ok: false, message: `Digite ${DELETE_CONFIRMATION} para confirmar.` }
  try {
    for (const w of workspaces.filter((w) => w.owner_id === userId)) {
      const docs = await listDocuments(w.id)
      if (!docs.ok) return { ok: false, message: docs.message }
      for (const doc of docs.data) {
        const removed = await deleteDocument(doc)
        if (!removed.ok) return { ok: false, message: removed.message }
      }
    }
    const { error } = await supabase.rpc('delete_my_account', { p_confirmation: confirmation })
    if (error) {
      return {
        ok: false,
        message:
          error.code === '55000'
            ? 'Ainda há arquivos guardados. Tente de novo em instantes.'
            : 'Não foi possível excluir a conta. Tente novamente.',
      }
    }
    await supabase.auth.signOut()
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: 'Não foi possível excluir a conta. Tente novamente.' }
  }
}
