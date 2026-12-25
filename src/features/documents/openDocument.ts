import { toast } from 'sonner'
import { ACCEPTED_FILE_TYPES } from '@/features/documents/documentKinds'
import { signedDocumentUrl } from '@/features/documents/api'
import type { FinanceDocument } from '@/features/documents/types'

/**
 * Abre numa nova aba. A aba é aberta já no clique (antes de esperar o link), senão o
 * navegador bloqueia como pop-up; depois recebe o endereço temporário.
 */
export async function openDocument(doc: FinanceDocument) {
  const tab = window.open('', '_blank')
  const result = await signedDocumentUrl(doc)
  if (!result.ok) {
    tab?.close()
    toast.error(result.message)
    return
  }
  if (tab) {
    tab.opener = null
    tab.location.href = result.data
  } else {
    window.location.assign(result.data)
  }
}

/** Baixa com o nome do documento e a extensão do arquivo. */
export async function downloadDocument(doc: FinanceDocument) {
  const ext = ACCEPTED_FILE_TYPES[doc.mimeType] ?? doc.path.split('.').pop() ?? ''
  const result = await signedDocumentUrl(doc, ext ? `${doc.name}.${ext}` : doc.name)
  if (!result.ok) {
    toast.error(result.message)
    return
  }
  const link = document.createElement('a')
  link.href = result.data
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
}
