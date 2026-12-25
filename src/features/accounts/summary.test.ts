import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { accountDistribution, summarizeAccounts } from '@/features/accounts/summary'
import type { Account } from '@/features/accounts/types'

function account(name: string, current: number, projected: number, archived = false): Account {
  return {
    id: name,
    workspaceId: 'ws',
    name,
    kind: 'checking',
    initialBalance: toCents(0),
    archivedAt: archived ? '2026-12-20T00:00:00Z' : null,
    currentBalance: toCents(current),
    projectedBalance: toCents(projected),
    card: null,
  }
}

describe('summarizeAccounts', () => {
  it('cartões de crédito ficam fora: a dívida da fatura não é dinheiro disponível', () => {
    const card: Account = {
      ...account('Nubank', -30000, -30000),
      kind: 'credit_card',
      card: { closingDay: 3, dueDay: 10, limit: null },
    }
    const summary = summarizeAccounts([account('Corrente', 100000, 100000), card])
    expect(summary.active.map((a) => a.name)).toEqual(['Corrente'])
    expect(summary.currentTotal).toBe(100000)
  })

  it('soma saldos atual e previsto só das contas ativas, em ordem alfabética', () => {
    const summary = summarizeAccounts([
      account('Poupança', 50000, 50000),
      account('Antiga', 999, 999, true),
      account('Corrente', 150000, 130000),
    ])
    expect(summary.active.map((a) => a.name)).toEqual(['Corrente', 'Poupança'])
    expect(summary.archived.map((a) => a.name)).toEqual(['Antiga'])
    // Exemplo da regra aprovada: corrente R$ 1.500,00 + poupança R$ 500,00 = R$ 2.000,00
    expect(summary.currentTotal).toBe(200000)
    // Pendente de R$ 200,00 a pagar entra só no previsto.
    expect(summary.projectedTotal).toBe(180000)
  })

  it('totais exatos em centavos, inclusive com negativos', () => {
    const summary = summarizeAccounts([
      account('A', 10, 10),
      account('B', 20, 20),
      account('C', -35, -35),
    ])
    expect(summary.currentTotal).toBe(-5)
  })

  it('lista vazia soma zero', () => {
    expect(summarizeAccounts([])).toEqual({
      active: [],
      archived: [],
      currentTotal: 0,
      projectedTotal: 0,
    })
  })
})

describe('accountDistribution', () => {
  it('divide o saldo positivo entre as contas, da maior para a menor', () => {
    const result = accountDistribution([
      account('Poupança', 50000, 50000),
      account('Corrente', 150000, 150000),
      account('Cartão', -2000, -2000),
    ])
    expect(result.items.map((i) => [i.name, i.share])).toEqual([
      ['Corrente', 0.75],
      ['Poupança', 0.25],
    ])
    expect(result.negativeCount).toBe(1)
  })

  it('agrupa as menores em "Outras" acima do limite', () => {
    const result = accountDistribution(
      [
        account('A', 400, 400),
        account('B', 300, 300),
        account('C', 200, 200),
        account('D', 60, 60),
        account('E', 40, 40),
      ],
      4,
    )
    expect(result.items.map((i) => i.name)).toEqual(['A', 'B', 'C', 'Outras (2)'])
    expect(result.items[3].balance).toBe(100)
    expect(result.items.reduce((sum, i) => sum + i.share, 0)).toBeCloseTo(1)
  })

  it('sem saldo positivo não há distribuição', () => {
    expect(accountDistribution([account('A', 0, 0), account('B', -10, -10)])).toEqual({
      items: [],
      negativeCount: 1,
    })
  })
})
