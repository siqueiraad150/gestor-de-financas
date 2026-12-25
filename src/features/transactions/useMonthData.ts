import { useCallback, useEffect, useState } from 'react'
import { monthRange, type YearMonth } from '@/lib/finance/dates'
import { listAccounts } from '@/features/accounts/api'
import type { Account } from '@/features/accounts/types'
import { listCategories, listTransactions } from '@/features/transactions/api'
import type { Category, Transaction } from '@/features/transactions/types'
import { ensureRecurrencesGenerated } from '@/features/recurrences/sync'
import { listDocumentsForTransactions } from '@/features/documents/api'
import type { FinanceDocument } from '@/features/documents/types'

export interface MonthData {
  transactions: Transaction[]
  accounts: Account[]
  categories: Category[]
  /** Documentos ligados a cada movimentação do mês (vazio se não deu para carregar). */
  documentsByTransaction: Map<string, FinanceDocument[]>
}

export type MonthDataState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: MonthData }

async function load(workspaceId: string, month: YearMonth): Promise<MonthDataState> {
  // Primeiro as ocorrências recorrentes do período, para já aparecerem na lista.
  await ensureRecurrencesGenerated(workspaceId)
  const [transactions, accounts, categories] = await Promise.all([
    listTransactions(workspaceId, monthRange(month)),
    listAccounts(workspaceId),
    listCategories(workspaceId),
  ])
  if (!transactions.ok) return { status: 'error', message: transactions.message }
  if (!accounts.ok) return { status: 'error', message: accounts.message }
  if (!categories.ok) return { status: 'error', message: categories.message }
  // Anexos não impedem a tela: se falharem, a lista aparece sem o clipe.
  const documents = await listDocumentsForTransactions(
    workspaceId,
    transactions.data.map((t) => t.id),
  )
  const documentsByTransaction = new Map<string, FinanceDocument[]>()
  for (const doc of documents.ok ? documents.data : []) {
    if (!doc.transactionId) continue
    const list = documentsByTransaction.get(doc.transactionId) ?? []
    list.push(doc)
    documentsByTransaction.set(doc.transactionId, list)
  }
  return {
    status: 'ready',
    data: {
      transactions: transactions.data,
      accounts: accounts.data,
      categories: categories.data,
      documentsByTransaction,
    },
  }
}

/** Movimentações do mês + contas (com saldos) + categorias do ambiente. */
export function useMonthData(workspaceId: string, month: YearMonth) {
  const key = `${workspaceId}:${month}`
  const [state, setState] = useState<MonthDataState>({ status: 'loading' })
  // Chave da última carga: ao trocar mês/ambiente, volta a "carregando" sem setState no efeito.
  const [loadedKey, setLoadedKey] = useState(key)

  useEffect(() => {
    let active = true
    load(workspaceId, month).then((result) => {
      if (!active) return
      setLoadedKey(`${workspaceId}:${month}`)
      setState(result)
    })
    return () => {
      active = false
    }
  }, [workspaceId, month])

  const reload = useCallback(async () => {
    const result = await load(workspaceId, month)
    setState(result)
  }, [workspaceId, month])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    void reload()
  }, [reload])

  const current: MonthDataState = loadedKey === key ? state : { status: 'loading' }
  return { state: current, reload, retry }
}
