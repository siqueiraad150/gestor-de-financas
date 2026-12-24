import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { summarizeAccounts } from '@/features/accounts/summary'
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
  }
}

describe('summarizeAccounts', () => {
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
