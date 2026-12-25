import { isCreditCard, type Account } from '@/features/accounts/types'
import type { TransactionType } from '@/features/transactions/types'

/**
 * Contas que podem aparecer em cada campo, conforme o tipo (mesmas regras do banco):
 * - só ativas, exceto as que já estão no registro em edição (o banco aceita manter);
 * - cartão de crédito só como origem de DESPESA (compra) ou destino de transferência
 *   (pagamento da fatura). Cartão não recebe receita nem é origem de transferência.
 */
export function entryAccountOptions(
  accounts: readonly Account[],
  type: TransactionType,
  keepIds: ReadonlyArray<string | null | undefined> = [],
) {
  const usable = accounts.filter((a) => a.archivedAt === null || keepIds.includes(a.id))
  return {
    origin: type === 'expense' ? usable : usable.filter((a) => !isCreditCard(a)),
    destination: usable,
  }
}
