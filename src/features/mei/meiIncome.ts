import type { PaymentMethod, RevenueKind } from '@/features/transactions/types'

export interface MeiIncomeValues {
  /** '' = não escolhido; 'later' = classificar depois (fica fora do faturamento). */
  revenueKind: RevenueKind | 'later' | ''
  clientId: string
  paymentMethod: PaymentMethod | ''
}

export const meiValuesFrom = (t?: {
  revenueKind: RevenueKind | null
  clientId: string | null
  paymentMethod: PaymentMethod | null
}): MeiIncomeValues => ({
  revenueKind: t ? (t.revenueKind ?? 'later') : '',
  clientId: t?.clientId ?? '',
  paymentMethod: t?.paymentMethod ?? '',
})

/** Converte para o que vai ao banco; erro se a natureza não foi escolhida. */
export function meiValuesToInput(v: MeiIncomeValues) {
  if (v.revenueKind === '')
    return { ok: false as const, error: 'Escolha a natureza do recebimento.' }
  return {
    ok: true as const,
    data: {
      revenueKind: v.revenueKind === 'later' ? null : v.revenueKind,
      clientId: v.clientId || null,
      paymentMethod: v.paymentMethod || null,
    },
  }
}
