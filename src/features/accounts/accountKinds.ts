import {
  Banknote,
  CreditCard,
  Landmark,
  PiggyBank,
  Smartphone,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'
import type { AccountKind } from '@/features/accounts/types'

export const ACCOUNT_KINDS: readonly AccountKind[] = [
  'checking',
  'savings',
  'cash',
  'digital_wallet',
  'other',
]

export const accountKindInfo: Record<AccountKind, { label: string; icon: LucideIcon }> = {
  checking: { label: 'Conta corrente', icon: Landmark },
  savings: { label: 'Poupança', icon: PiggyBank },
  cash: { label: 'Dinheiro', icon: Banknote },
  digital_wallet: { label: 'Carteira digital', icon: Smartphone },
  other: { label: 'Outra', icon: WalletCards },
  // Criado e editado em Cartões, não na lista de contas (fora de ACCOUNT_KINDS).
  credit_card: { label: 'Cartão de crédito', icon: CreditCard },
}
