import { useCallback, useEffect, useState } from 'react'
import { toIsoDate, type YearMonth } from '@/lib/finance/dates'
import { listCategories } from '@/features/transactions/api'
import { listPaidTotals } from '@/features/reports/api'
import { buildYearReport, type YearReport } from '@/features/reports/yearReport'

export type YearReportState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; report: YearReport }

async function load(
  workspaceId: string,
  year: number,
  currentMonth: YearMonth,
): Promise<YearReportState> {
  const [totals, categories] = await Promise.all([
    listPaidTotals(workspaceId, {
      start: toIsoDate(`${year}-01-01`),
      end: toIsoDate(`${year}-12-31`),
    }),
    listCategories(workspaceId),
  ])
  if (!totals.ok) return { status: 'error', message: totals.message }
  if (!categories.ok) return { status: 'error', message: categories.message }
  return {
    status: 'ready',
    report: buildYearReport(totals.data, year, categories.data, currentMonth),
  }
}

export function useYearReport(workspaceId: string, year: number, currentMonth: YearMonth) {
  const key = `${workspaceId}:${year}`
  const [state, setState] = useState<YearReportState>({ status: 'loading' })
  const [loadedKey, setLoadedKey] = useState(key)

  useEffect(() => {
    let active = true
    load(workspaceId, year, currentMonth).then((result) => {
      if (!active) return
      setLoadedKey(`${workspaceId}:${year}`)
      setState(result)
    })
    return () => {
      active = false
    }
  }, [workspaceId, year, currentMonth])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    void load(workspaceId, year, currentMonth).then(setState)
  }, [workspaceId, year, currentMonth])

  return { state: loadedKey === key ? state : ({ status: 'loading' } as const), retry }
}
