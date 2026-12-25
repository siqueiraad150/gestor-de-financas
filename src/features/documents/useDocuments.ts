import { useCallback, useEffect, useState } from 'react'
import { listDocuments, listTransactionLabels } from '@/features/documents/api'
import type { FinanceDocument } from '@/features/documents/types'

export interface DocumentsData {
  documents: FinanceDocument[]
  transactions: Map<string, { description: string; occurredOn: string }>
}

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: DocumentsData }

async function load(workspaceId: string): Promise<State> {
  const docs = await listDocuments(workspaceId)
  if (!docs.ok) return { status: 'error', message: docs.message }
  const ids = [...new Set(docs.data.flatMap((d) => (d.transactionId ? [d.transactionId] : [])))]
  const labels = await listTransactionLabels(ids)
  if (!labels.ok) return { status: 'error', message: labels.message }
  return { status: 'ready', data: { documents: docs.data, transactions: labels.data } }
}

export function useDocuments(workspaceId: string) {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    let active = true
    void load(workspaceId).then((next) => active && setState(next))
    return () => {
      active = false
    }
  }, [workspaceId])

  const reload = useCallback(async () => setState(await load(workspaceId)), [workspaceId])
  const retry = useCallback(() => {
    setState({ status: 'loading' })
    void reload()
  }, [reload])

  return { state, reload, retry }
}
