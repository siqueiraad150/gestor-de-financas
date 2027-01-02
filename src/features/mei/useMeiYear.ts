import { useCallback, useEffect, useState } from 'react'
import { getBusinessProfile, listFiscalParameters, listRevenueTotals } from '@/features/mei/api'
import { buildYearRevenue, yearRange, type YearRevenue } from '@/features/mei/revenue'
import type { BusinessProfile, FiscalParameter } from '@/features/mei/types'

export interface MeiYearData {
  revenue: YearRevenue
  params: FiscalParameter[]
  profile: BusinessProfile | null
}

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: MeiYearData }

async function load(workspaceId: string, year: number): Promise<State> {
  const [totals, params, profile] = await Promise.all([
    listRevenueTotals(workspaceId, yearRange(year)),
    listFiscalParameters(),
    getBusinessProfile(workspaceId),
  ])
  if (!totals.ok) return { status: 'error', message: totals.message }
  if (!params.ok) return { status: 'error', message: params.message }
  if (!profile.ok) return { status: 'error', message: profile.message }
  return {
    status: 'ready',
    data: {
      revenue: buildYearRevenue(totals.data, year),
      params: params.data,
      profile: profile.data,
    },
  }
}

/** Faturamento do ano, parâmetros legais (com fonte) e perfil do negócio. */
export function useMeiYear(workspaceId: string, year: number) {
  const key = `${workspaceId}:${year}`
  const [state, setState] = useState<State>({ status: 'loading' })
  const [loadedKey, setLoadedKey] = useState(key)

  useEffect(() => {
    let active = true
    void load(workspaceId, year).then((s) => {
      if (!active) return
      setLoadedKey(`${workspaceId}:${year}`)
      setState(s)
    })
    return () => {
      active = false
    }
  }, [workspaceId, year])

  const reload = useCallback(
    async () => setState(await load(workspaceId, year)),
    [workspaceId, year],
  )
  return { state: loadedKey === key ? state : ({ status: 'loading' } as State), reload }
}
