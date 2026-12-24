import { sumCents, type Cents } from '@/lib/finance/money'
import type { Account } from '@/features/accounts/types'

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
 */
export function summarizeAccounts(accounts: readonly Account[]): AccountsSummary {
  const active = accounts.filter((a) => a.archivedAt === null).sort(byName)
  const archived = accounts.filter((a) => a.archivedAt !== null).sort(byName)
  return {
    active,
    archived,
    currentTotal: sumCents(active.map((a) => a.currentBalance)),
    projectedTotal: sumCents(active.map((a) => a.projectedBalance)),
  }
}
