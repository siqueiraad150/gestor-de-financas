import { toCents } from '@/lib/finance/money'
import type { IsoDate } from '@/lib/finance/dates'
import { supabase } from '@/lib/supabase/client'
import type { ApiResult } from '@/features/workspaces/api'
import type { PaidTotalRow } from '@/features/reports/yearReport'

const LOAD_ERROR = 'Não foi possível carregar o relatório. Verifique sua conexão e tente novamente.'

/** Totais pagos agregados no banco (função report_paid_totals, respeita RLS). */
export async function listPaidTotals(
  workspaceId: string,
  range: { start: IsoDate; end: IsoDate },
): Promise<ApiResult<PaidTotalRow[]>> {
  try {
    const { data, error } = await supabase.rpc('report_paid_totals', {
      p_workspace_id: workspaceId,
      p_from: range.start,
      p_to: range.end,
    })
    if (error) return { ok: false, message: LOAD_ERROR }
    return {
      ok: true,
      data: data
        .filter((r) => r.type === 'income' || r.type === 'expense')
        .map((r) => ({
          month: r.month,
          type: r.type as 'income' | 'expense',
          categoryId: r.category_id,
          total: toCents(r.total_cents),
          count: r.transaction_count,
        })),
    }
  } catch {
    return { ok: false, message: LOAD_ERROR }
  }
}
