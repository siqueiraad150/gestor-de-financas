import type { IsoDate } from '@/lib/finance/dates'
import type { Enums, Tables } from '@/lib/supabase/database.types'

export type DocumentRow = Tables<'documents'>
export type DocumentKind = Enums<'document_kind'>

export interface FinanceDocument {
  id: string
  name: string
  kind: DocumentKind
  documentOn: IsoDate
  transactionId: string | null
  /** Caminho no bucket privado "documents". */
  path: string
  mimeType: string
  /** Bytes, gravado pelo banco a partir do Storage. */
  size: number
  createdAt: string
}

export interface DocumentInput {
  name: string
  kind: DocumentKind
  documentOn: IsoDate
  transactionId: string | null
}
