import { useCallback, useEffect, useState } from 'react'
import { listClients } from '@/features/mei/api'
import type { Client } from '@/features/mei/types'

/** Clientes do ambiente MEI (vazio e sem consulta quando `enabled` é falso). */
export function useClients(workspaceId: string, enabled = true) {
  const [clients, setClients] = useState<Client[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)

  const reload = useCallback(async () => {
    if (!enabled) return
    const result = await listClients(workspaceId)
    if (result.ok) {
      setClients(result.data)
      setError(null)
    } else setError(result.message)
  }, [workspaceId, enabled])

  useEffect(() => {
    let active = true
    if (!enabled) return
    void listClients(workspaceId).then((result) => {
      if (!active) return
      if (result.ok) setClients(result.data)
      else setError(result.message)
      setLoaded(true)
    })
    return () => {
      active = false
    }
  }, [workspaceId, enabled])

  return { clients, error, loaded, reload }
}
