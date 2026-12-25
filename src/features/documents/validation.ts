import { isIsoDate, type IsoDate } from '@/lib/finance/dates'
import { ACCEPTED_FILE_TYPES, MAX_FILE_BYTES } from '@/features/documents/documentKinds'
import type { DocumentKind } from '@/features/documents/types'

export const DOCUMENT_NAME_MAX = 120

/** Confere tipo e tamanho antes de enviar (o bucket confere de novo no servidor). */
export function fileError(file: { type: string; size: number }): string | null {
  if (!(file.type in ACCEPTED_FILE_TYPES)) {
    return 'Envie um PDF ou uma imagem JPG, PNG ou WEBP. Fotos HEIC do iPhone ainda não são aceitas.'
  }
  if (file.size > MAX_FILE_BYTES)
    return 'O arquivo passa de 10 MB. Reduza o tamanho e tente de novo.'
  if (file.size === 0) return 'O arquivo está vazio.'
  return null
}

/** "Nota fiscal dezembro.pdf" → "Nota fiscal dezembro". */
export const nameFromFile = (filename: string) =>
  filename
    .replace(/\.[^.]+$/, '')
    .trim()
    .slice(0, DOCUMENT_NAME_MAX)

export interface DocumentFormValues {
  name: string
  kind: DocumentKind
  documentOn: string
}
export type DocumentFormErrors = Partial<Record<keyof DocumentFormValues | 'file', string>>

export function validateDocumentForm(
  values: DocumentFormValues,
):
  | { ok: true; data: { name: string; kind: DocumentKind; documentOn: IsoDate } }
  | { ok: false; errors: DocumentFormErrors } {
  const errors: DocumentFormErrors = {}
  const name = values.name.trim().replace(/\s+/g, ' ')
  if (name === '') errors.name = 'Dê um nome para o documento.'
  else if (name.length > DOCUMENT_NAME_MAX)
    errors.name = `Use no máximo ${DOCUMENT_NAME_MAX} caracteres.`
  if (!isIsoDate(values.documentOn)) errors.documentOn = 'Informe a data do documento.'
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, data: { name, kind: values.kind, documentOn: values.documentOn as IsoDate } }
}
