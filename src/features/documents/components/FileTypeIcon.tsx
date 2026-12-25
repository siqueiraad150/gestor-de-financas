import { FileImage, FileText } from 'lucide-react'

/** Imagem ou PDF, pelo tipo do arquivo. */
export function FileTypeIcon({ mimeType, className }: { mimeType: string; className?: string }) {
  return mimeType.startsWith('image/') ? (
    <FileImage className={className} aria-hidden="true" />
  ) : (
    <FileText className={className} aria-hidden="true" />
  )
}
