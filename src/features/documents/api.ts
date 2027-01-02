import { toIsoDate } from '@/lib/finance/dates'
import { supabase } from '@/lib/supabase/client'
import type { ApiResult } from '@/features/workspaces/api'
import { ACCEPTED_FILE_TYPES } from '@/features/documents/documentKinds'
import type { DocumentInput, DocumentRow, FinanceDocument } from '@/features/documents/types'

const BUCKET = 'documents'
const LOAD_ERROR =
  'Não foi possível carregar os documentos. Verifique sua conexão e tente novamente.'
const SAVE_ERROR = 'Não foi possível salvar o documento. Tente novamente.'
/** Validade dos links para abrir/baixar (regra aprovada: 60 segundos). */
export const SIGNED_URL_SECONDS = 60

function errorMessage(error: { code?: string; message?: string; statusCode?: string }): string {
  switch (error.code) {
    case '22023':
      return error.message ?? SAVE_ERROR
    case '42501':
      return 'Você não tem permissão para alterar os documentos deste ambiente.'
    case '23514':
      return 'Algum campo está fora do permitido. Revise os dados.'
    default:
      return SAVE_ERROR
  }
}

const toDocument = (row: DocumentRow): FinanceDocument => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
  documentOn: toIsoDate(row.document_on),
  transactionId: row.transaction_id,
  path: row.storage_path,
  mimeType: row.mime_type,
  size: row.size_bytes,
  createdAt: row.created_at,
})

/** Todos os documentos do ambiente (o RLS limita aos membros). */
export async function listDocuments(workspaceId: string): Promise<ApiResult<FinanceDocument[]>> {
  try {
    const { data, error } = await supabase
      .from('documents')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('document_on', { ascending: false })
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data.map(toDocument) }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

/** Documentos ligados às movimentações informadas (em lotes, para a URL não crescer demais). */
export async function listDocumentsForTransactions(
  workspaceId: string,
  transactionIds: readonly string[],
): Promise<ApiResult<FinanceDocument[]>> {
  try {
    const found: FinanceDocument[] = []
    for (let i = 0; i < transactionIds.length; i += 150) {
      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .eq('workspace_id', workspaceId)
        .in('transaction_id', transactionIds.slice(i, i + 150))
      if (error) return { ok: false, message: LOAD_ERROR }
      found.push(...data.map(toDocument))
    }
    return { ok: true, data: found }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}

/**
 * Envia o arquivo para <workspace>/<id>.<ext> e grava a linha. Se a linha falhar, o arquivo é
 * removido (não fica arquivo sem documento). Tamanho e tipo são gravados pelo banco.
 */
export async function uploadDocument(
  workspaceId: string,
  file: File,
  input: DocumentInput,
): Promise<ApiResult<string>> {
  const id = crypto.randomUUID()
  const path = `${workspaceId}/${id}.${ACCEPTED_FILE_TYPES[file.type] ?? 'bin'}`
  try {
    const upload = await supabase.storage
      .from(BUCKET)
      // Sem cache (padrão do Supabase é 1 h): o arquivo excluído não continua sendo servido.
      .upload(path, file, { contentType: file.type, upsert: false, cacheControl: '0' })
    if (upload.error) {
      return {
        ok: false,
        message:
          'O arquivo não foi aceito. Confira se é PDF, JPG, PNG ou WEBP de até 10 MB e tente de novo.',
      }
    }
    const { error } = await supabase.from('documents').insert({
      id,
      workspace_id: workspaceId,
      name: input.name,
      kind: input.kind,
      document_on: input.documentOn,
      transaction_id: input.transactionId,
      storage_path: path,
    })
    if (error) {
      await supabase.storage.from(BUCKET).remove([path])
      return { ok: false, message: errorMessage(error) }
    }
    return { ok: true, data: id }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

export async function updateDocument(
  id: string,
  input: Omit<DocumentInput, 'transactionId'>,
): Promise<ApiResult<null>> {
  try {
    const { data, error } = await supabase
      .from('documents')
      .update({ name: input.name, kind: input.kind, document_on: input.documentOn })
      .eq('id', id)
      .select('id')
    if (error) return { ok: false, message: errorMessage(error) }
    if (data.length === 0) return { ok: false, message: errorMessage({ code: '42501' }) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: SAVE_ERROR }
  }
}

/**
 * Exclui de vez (regra aprovada): primeiro o arquivo, depois a linha — assim nunca sobra arquivo
 * privado esquecido. O histórico (audit_log) guarda só nome, tipo, tamanho, quem e quando.
 */
export async function deleteDocument(doc: FinanceDocument): Promise<ApiResult<null>> {
  try {
    const removed = await supabase.storage.from(BUCKET).remove([doc.path])
    if (removed.error)
      return { ok: false, message: 'Não foi possível excluir o arquivo. Tente novamente.' }
    const { data, error } = await supabase.from('documents').delete().eq('id', doc.id).select('id')
    if (error) return { ok: false, message: errorMessage(error) }
    if (data.length === 0) return { ok: false, message: errorMessage({ code: '42501' }) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, message: 'Não foi possível excluir o documento. Tente novamente.' }
  }
}

/** Link temporário (60 s). Com `downloadAs`, o navegador baixa com esse nome. */
export async function signedDocumentUrl(
  doc: FinanceDocument,
  downloadAs?: string,
): Promise<ApiResult<string>> {
  try {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(
        doc.path,
        SIGNED_URL_SECONDS,
        downloadAs ? { download: downloadAs } : undefined,
      )
    if (error || !data)
      return { ok: false, message: 'Não foi possível abrir o arquivo. Tente novamente.' }
    return { ok: true, data: data.signedUrl }
  } catch {
    return { ok: false, message: 'Não foi possível abrir o arquivo. Tente novamente.' }
  }
}

/** Descrição das movimentações ligadas, para mostrar na lista de documentos. */
export async function listTransactionLabels(
  transactionIds: readonly string[],
): Promise<ApiResult<Map<string, { description: string; occurredOn: string }>>> {
  const labels = new Map<string, { description: string; occurredOn: string }>()
  if (transactionIds.length === 0) return { ok: true, data: labels }
  try {
    for (let i = 0; i < transactionIds.length; i += 150) {
      const { data, error } = await supabase
        .from('transactions')
        .select('id, description, occurred_on')
        .in('id', transactionIds.slice(i, i + 150))
      if (error) return { ok: false, message: LOAD_ERROR }
      for (const t of data)
        labels.set(t.id, { description: t.description, occurredOn: t.occurred_on })
    }
    return { ok: true, data: labels }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}
