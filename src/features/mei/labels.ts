import type { PaymentMethod, RevenueKind } from '@/features/transactions/types'
import type { ClientKind, FiscalNoteKind } from '@/features/mei/types'

/** Naturezas que contam como faturamento (receita bruta) do MEI. */
export const REVENUE_KINDS: readonly RevenueKind[] = ['commerce', 'industry', 'services']
export const NON_REVENUE_KINDS: readonly RevenueKind[] = [
  'own_funds',
  'loan',
  'refund',
  'other_non_revenue',
]

export const isRevenue = (kind: RevenueKind | null | undefined) =>
  !!kind && REVENUE_KINDS.includes(kind)

export const revenueKindLabels: Record<RevenueKind, string> = {
  commerce: 'Revenda de mercadorias (comércio)',
  industry: 'Venda de produtos industrializados (indústria)',
  services: 'Prestação de serviços',
  own_funds: 'Dinheiro próprio / transferência minha',
  loan: 'Empréstimo',
  refund: 'Estorno ou devolução recebida',
  other_non_revenue: 'Outra origem (não é venda nem serviço)',
}

export const revenueKindShort: Record<RevenueKind, string> = {
  commerce: 'Comércio',
  industry: 'Indústria',
  services: 'Serviços',
  own_funds: 'Dinheiro próprio',
  loan: 'Empréstimo',
  refund: 'Estorno recebido',
  other_non_revenue: 'Outra origem',
}

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  'pix',
  'cash',
  'bank_transfer',
  'card',
  'boleto',
  'other',
]
export const paymentMethodLabels: Record<PaymentMethod, string> = {
  pix: 'PIX',
  cash: 'Dinheiro',
  bank_transfer: 'Transferência / TED',
  card: 'Cartão (maquininha)',
  boleto: 'Boleto',
  other: 'Outro',
}

export const clientKindLabels: Record<ClientKind, string> = {
  person: 'Pessoa física',
  company: 'Empresa',
}

export const FISCAL_NOTE_KINDS: readonly FiscalNoteKind[] = ['nfse', 'nfe', 'nfce', 'other']
export const fiscalNoteKindLabels: Record<FiscalNoteKind, string> = {
  nfse: 'NFS-e (serviço)',
  nfe: 'NF-e (produto)',
  nfce: 'NFC-e (consumidor)',
  other: 'Outro documento',
}
