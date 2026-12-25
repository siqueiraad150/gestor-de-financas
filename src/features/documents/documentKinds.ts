import type { DocumentKind } from '@/features/documents/types'

export const DOCUMENT_KINDS: readonly DocumentKind[] = ['receipt', 'invoice', 'contract', 'other']

export const documentKindLabels: Record<DocumentKind, string> = {
  receipt: 'Comprovante',
  invoice: 'Nota fiscal',
  contract: 'Contrato',
  other: 'Outro',
}

/** Tipos aceitos (o bucket recusa os demais) e a extensão usada no caminho. */
export const ACCEPTED_FILE_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
export const ACCEPT_ATTRIBUTE = Object.keys(ACCEPTED_FILE_TYPES).join(',')
export const MAX_FILE_BYTES = 10 * 1024 * 1024

const sizeFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

/** 1536 → "1,5 KB"; 2_500_000 → "2,4 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${sizeFormat.format(bytes / 1024)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${sizeFormat.format(bytes / (1024 * 1024))} MB`
  return `${sizeFormat.format(bytes / (1024 * 1024 * 1024))} GB`
}
