import { describe, expect, it } from 'vitest'
import { toCents } from '@/lib/finance/money'
import { toIsoDate, toYearMonth } from '@/lib/finance/dates'
import type { Account } from '@/features/accounts/types'
import type { Category, Transaction } from '@/features/transactions/types'
import { transactionsCsv } from '@/features/exports/transactionsCsv'
import { reportCsv } from '@/features/exports/reportCsv'
import { buildYearReport } from '@/features/reports/yearReport'

const account = (id: string, name: string) => ({ id, name }) as Account
const accounts = [
  account('bank', 'Corrente'),
  account('card', 'Nubank'),
  account('save', 'Poupança'),
]
const categories: Category[] = [
  { id: 'food', kind: 'expense', name: 'Alimentação', archived: false },
  { id: 'salary', kind: 'income', name: 'Salário', archived: false },
]
let seq = 0
function tx(overrides: Partial<Transaction>): Transaction {
  seq += 1
  return {
    id: `t${seq}`,
    workspaceId: 'ws',
    type: 'expense',
    status: 'paid',
    description: `T${seq}`,
    amount: toCents(1000),
    accountId: 'bank',
    destinationAccountId: null,
    categoryId: 'food',
    occurredOn: toIsoDate('2026-12-20'),
    dueOn: null,
    paidOn: toIsoDate('2026-12-20'),
    referenceOn: toIsoDate('2026-12-20'),
    notes: null,
    recurrenceId: null,
    invoiceOn: null,
    installment: null,
    clientId: null,
    paymentMethod: null,
    revenueKind: null,
    reversalOf: null,
    crossTransfer: null,
    importRef: null,
    createdAt: `2026-12-01T00:00:${String(seq).padStart(2, '0')}Z`,
    ...overrides,
  }
}

describe('transactionsCsv', () => {
  it('uma linha por movimentação, em ordem de data, com sinais e situação', () => {
    const csv = transactionsCsv(
      [
        tx({ description: 'Mercado', amount: toCents(65000) }),
        tx({
          type: 'income',
          categoryId: 'salary',
          description: 'Salário',
          amount: toCents(500000),
          occurredOn: toIsoDate('2026-12-05'),
          paidOn: toIsoDate('2026-12-05'),
        }),
        tx({
          type: 'transfer',
          categoryId: null,
          description: 'Guardar',
          accountId: 'bank',
          destinationAccountId: 'save',
          amount: toCents(50000),
          occurredOn: toIsoDate('2026-12-21'),
          paidOn: toIsoDate('2026-12-21'),
        }),
        tx({
          description: 'Feira',
          status: 'pending',
          paidOn: null,
          dueOn: toIsoDate('2026-12-28'),
          occurredOn: toIsoDate('2026-12-22'),
        }),
        tx({ description: 'Duplicado', status: 'canceled', occurredOn: toIsoDate('2026-12-23') }),
        tx({
          description: 'Notebook',
          accountId: 'card',
          amount: toCents(33334),
          occurredOn: toIsoDate('2026-12-24'),
          paidOn: toIsoDate('2026-12-24'),
          invoiceOn: toIsoDate('2027-01-10'),
          installment: { group: 'g', number: 1, count: 3 },
          notes: '=SOMA(A1)',
        }),
      ],
      accounts,
      categories,
    )
    const lines = csv.replace('\uFEFF', '').trimEnd().split('\r\n')
    expect(lines[0]).toBe(
      'Data;Descrição;Tipo;Situação;Categoria;Conta;Conta de destino;Valor;Vencimento;Pagamento;Parcela;Fatura;Observações',
    )
    expect(lines.slice(1)).toEqual([
      '05/12/2026;Salário;Receita;Recebido;Salário;Corrente;;5000,00;;05/12/2026;;;',
      '20/12/2026;Mercado;Despesa;Pago;Alimentação;Corrente;;-650,00;;20/12/2026;;;',
      '21/12/2026;Guardar;Transferência;Transferido;;Corrente;Poupança;500,00;;21/12/2026;;;',
      '22/12/2026;Feira;Despesa;Pendente;Alimentação;Corrente;;-10,00;28/12/2026;;;;',
      '23/12/2026;Duplicado;Despesa;Cancelado;Alimentação;Corrente;;-10,00;;20/12/2026;;;',
      "24/12/2026;Notebook;Despesa;Pago;Alimentação;Nubank;;-333,34;;24/12/2026;1/3;10/01/2027;'=SOMA(A1)",
    ])
  })
})

describe('reportCsv', () => {
  it('meses, total do ano e categorias', () => {
    const report = buildYearReport(
      [
        {
          month: '2026-12-01',
          type: 'income',
          categoryId: 'salary',
          total: toCents(500000),
          count: 1,
        },
        {
          month: '2026-12-01',
          type: 'expense',
          categoryId: 'food',
          total: toCents(65000),
          count: 2,
        },
      ],
      2026,
      categories,
      toYearMonth('2026-12'),
    )
    const lines = reportCsv(report).replace('\uFEFF', '').trimEnd().split('\r\n')
    expect(lines[0]).toBe('Mês;Recebido;Pago;Resultado;Acumulado no ano')
    expect(lines[1]).toBe('janeiro de 2026;0,00;0,00;0,00;0,00')
    expect(lines[12]).toBe('dezembro de 2026;5000,00;-650,00;4350,00;4350,00')
    expect(lines[13]).toBe('Total 2026;5000,00;-650,00;4350,00;')
    expect(lines.slice(15)).toEqual([
      'Categoria;Tipo;Total;Lançamentos;',
      'Salário;Receita;5000,00;1;',
      'Alimentação;Despesa;-650,00;2;',
    ])
  })
})
