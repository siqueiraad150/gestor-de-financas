import { sumCents, type Cents } from '@/lib/finance/money'
import { isCreditCard, type Account } from '@/features/accounts/types'

export interface AccountsSummary {
  active: Account[]
  archived: Account[]
  /** Soma dos saldos atuais das contas ativas (só pagos/recebidos). */
  currentTotal: Cents
  /** Soma dos saldos previstos das contas ativas (inclui pendentes). */
  projectedTotal: Cents
}

const byName = (a: Account, b: Account) => a.name.localeCompare(b.name, 'pt-BR')

/**
 * Separa ativas de arquivadas e soma os saldos das ativas.
 * Contas arquivadas ficam fora dos totais; por isso o arquivamento avisa quando ainda há saldo.
 * Transferências entre contas não alteram os totais (o banco tira de uma e põe na outra).
 * Cartões de crédito ficam de fora: o saldo deles é dívida de fatura, mostrada em Cartões.
 */
export function summarizeAccounts(accounts: readonly Account[]): AccountsSummary {
  const money = accounts.filter((a) => !isCreditCard(a))
  const active = money.filter((a) => a.archivedAt === null).sort(byName)
  const archived = money.filter((a) => a.archivedAt !== null).sort(byName)
  return {
    active,
    archived,
    currentTotal: sumCents(active.map((a) => a.currentBalance)),
    projectedTotal: sumCents(active.map((a) => a.projectedBalance)),
  }
}

export interface DistributionItem {
  id: string
  name: string
  balance: Cents
  /** Participação no total positivo, de 0 a 1 (apenas para exibição; o dinheiro segue em centavos). */
  share: number
}

export interface Distribution {
  items: DistributionItem[]
  /** Contas com saldo negativo ficam fora da barra (não "ocupam" parte do dinheiro disponível). */
  negativeCount: number
}

/**
 * Como o saldo atual positivo se divide entre as contas ativas, da maior para a menor.
 * Acima de `maxItems`, as menores são somadas em "Outras".
 */
export function accountDistribution(active: readonly Account[], maxItems = 4): Distribution {
  const positive = active
    .filter((a) => a.currentBalance > 0)
    .sort((a, b) => b.currentBalance - a.currentBalance || byName(a, b))
  const total = sumCents(positive.map((a) => a.currentBalance))
  const negativeCount = active.filter((a) => a.currentBalance < 0).length
  if (total === 0) return { items: [], negativeCount }

  const shown = positive.slice(0, positive.length > maxItems ? maxItems - 1 : maxItems)
  const rest = positive.slice(shown.length)
  const items: DistributionItem[] = shown.map((a) => ({
    id: a.id,
    name: a.name,
    balance: a.currentBalance,
    share: a.currentBalance / total,
  }))
  if (rest.length > 0) {
    const restTotal = sumCents(rest.map((a) => a.currentBalance))
    items.push({
      id: 'outras',
      name: `Outras (${rest.length})`,
      balance: restTotal,
      share: restTotal / total,
    })
  }
  return { items, negativeCount }
}
