import { generateRecurringTransactions } from '@/features/recurrences/api'

/**
 * Geração das ocorrências ao abrir o sistema (regra aprovada: sem servidor agendado).
 * Uma vez por ambiente e por dia nesta aba; as telas esperam por ela antes de carregar,
 * para que as novas pendências já apareçam. Falha não bloqueia a tela (ex.: leitor sem
 * permissão de lançar): a próxima abertura tenta de novo. O banco evita duplicação.
 */
const runs = new Map<string, Promise<void>>()

const dayKey = (workspaceId: string) => `${workspaceId}:${new Date().toDateString()}`

export function ensureRecurrencesGenerated(workspaceId: string): Promise<void> {
  const key = dayKey(workspaceId)
  let run = runs.get(key)
  if (!run) {
    run = generateRecurringTransactions(workspaceId).then((result) => {
      if (!result.ok) runs.delete(key)
    })
    runs.set(key, run)
  }
  return run
}

/** Depois de criar, editar ou retomar uma recorrência: gera de novo na hora. */
export function regenerateRecurrences(workspaceId: string): Promise<void> {
  runs.delete(dayKey(workspaceId))
  return ensureRecurrencesGenerated(workspaceId)
}

/** Só para testes. */
export function resetRecurrenceSync() {
  runs.clear()
}
