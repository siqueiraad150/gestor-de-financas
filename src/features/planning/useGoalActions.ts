import { toast } from 'sonner'
import { setGoalArchived, setGoalCompleted } from '@/features/planning/api'
import type { Goal } from '@/features/planning/types'

export type GoalAction = 'complete' | 'archive' | 'reactivate'

const messages: Record<GoalAction, string> = {
  complete: 'Meta concluída',
  archive: 'Meta arquivada',
  reactivate: 'Meta reativada',
}

/** Concluir, arquivar e reativar (desfaz o que estiver marcado). */
export function useGoalActions(reload: () => Promise<void>) {
  return async function change(goal: Goal, action: GoalAction) {
    const result =
      action === 'complete'
        ? await setGoalCompleted(goal.id, true)
        : action === 'archive'
          ? await setGoalArchived(goal.id, true)
          : goal.archivedAt
            ? await setGoalArchived(goal.id, false)
            : await setGoalCompleted(goal.id, false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await reload()
    toast.success(messages[action])
  }
}
