import type { Session } from '@supabase/supabase-js'
import { vi } from 'vitest'
import type { AccountRow } from '@/features/accounts/types'
import type { CategoryRow, TransactionRow } from '@/features/transactions/types'
import type { RecurrenceRow } from '@/features/recurrences/types'
import type { BudgetRow, ContributionRow, GoalRow } from '@/features/planning/types'
import { addMonths, addDays, todayInTimeZone, toIsoDate } from '@/lib/finance/dates'
import { GENERATION_WINDOW_DAYS, recurrenceDates } from '@/features/recurrences/schedule'
import { invoiceForPayment, invoiceForPurchase } from '@/features/cards/invoice'
import type { Workspace, WorkspaceKind } from '@/features/workspaces/types'
import type { DocumentRow } from '@/features/documents/types'

/**
 * Supabase falso para testes de interface. Estado controlável por teste; nenhuma chamada de rede.
 */
type AuthListener = (event: string, session: Session | null) => void

export const fakeState = {
  session: null as Session | null,
  workspaces: [] as Workspace[],
  listError: false,
  signInError: null as { code: string } | null,
  signUpReturnsSession: true,
  validTokenHash: 'token-valido',
  updateUserError: null as { code: string } | null,
  accounts: [] as AccountRow[],
  /** Saldos calculados pelo banco (view account_balances); sem entrada = saldo inicial. */
  balances: {} as Record<string, { current: number; projected: number }>,
  accountsLoadError: false,
  accountWriteError: null as { code: string } | null,
  /** Simula o RLS filtrando o update (0 linhas afetadas, sem erro). */
  updateMatchesNothing: false,
  categories: [] as CategoryRow[],
  transactions: [] as TransactionRow[],
  transactionsLoadError: false,
  transactionWriteError: null as { code: string; message?: string } | null,
  reportLoadError: false,
  recurrences: [] as RecurrenceRow[],
  recurrenceWriteError: null as { code: string; message?: string } | null,
  /** Chamadas a generate_recurring_transactions (por ambiente). */
  generateCalls: 0,
  budgets: [] as BudgetRow[],
  goals: [] as GoalRow[],
  contributions: [] as ContributionRow[],
  documents: [] as DocumentRow[],
  /** Bucket privado "documents": caminho → tipo e tamanho. */
  storage: {} as Record<string, { contentType: string; size: number }>,
  storageUploadError: false,
  /** Tabelas do MEI (mesmas colunas do banco). */
  mei: {
    clients: [] as Row[],
    business_profiles: [] as Row[],
    fiscal_notes: [] as Row[],
    mei_obligations: [] as Row[],
  } as Record<MeiTable, Row[]>,
  fiscalParameters: [] as Row[],
  accountDeleted: false,
}

type MeiTable = 'clients' | 'business_profiles' | 'fiscal_notes' | 'mei_obligations'
let meiSeq = 0

/** Parâmetros legais como estão na migration (fonte e data de verificação). */
export function defaultFiscalParameters(): Row[] {
  const base = {
    unit: 'cents',
    verified_on: '2027-01-01',
    notes: null,
  }
  return [
    {
      ...base,
      key: 'mei_annual_revenue_limit',
      valid_from: '2018-01-01',
      value: 8100000,
      legal_basis: 'LC 123/2006, art. 18-A, § 1º',
      source_url: 'https://www.gov.br/memp/pt-br/prospera-mei/teto-do-mei',
    },
    {
      ...base,
      key: 'mei_annual_revenue_limit',
      valid_from: '2027-01-01',
      value: 11000000,
      legal_basis: 'LC nº 238/2026',
      source_url: 'https://www.gov.br/memp/pt-br/prospera-mei/teto-do-mei',
    },
    {
      ...base,
      key: 'das_due_day',
      valid_from: '2018-01-01',
      value: 20,
      unit: 'day',
      legal_basis: 'Resolução CGSN nº 140/2018',
      source_url: 'https://www.gov.br/receitafederal',
    },
    {
      ...base,
      key: 'dasn_simei_due_month_day',
      valid_from: '2018-01-01',
      value: 531,
      unit: 'month_day',
      legal_basis: 'Resolução CGSN nº 140/2018',
      source_url: 'https://www.gov.br/empresas-e-negocios',
    },
  ]
}

/** Mesmo cálculo do gatilho do banco para o vencimento das obrigações. */
function obligationDue(row: Row): string {
  const ref = String(row.reference_on)
  if (row.kind === 'das') {
    const next = addMonths(toIsoDate(`${ref.slice(0, 7)}-01`), 1)
    return `${next.slice(0, 7)}-20`
  }
  if (row.kind === 'dasn_simei') return `${Number(ref.slice(0, 4)) + 1}-05-31`
  return ref
}

function meiDefaults(table: MeiTable, row: Row): Row {
  meiSeq += 1
  const common = {
    id: `${table}-${meiSeq}`,
    created_at: '2027-01-01T00:00:00Z',
    updated_at: '2027-01-01T00:00:00Z',
    created_by: 'user-1',
  }
  if (table === 'clients')
    return {
      ...common,
      document: null,
      email: null,
      phone: null,
      notes: null,
      archived_at: null,
      ...row,
    }
  if (table === 'business_profiles')
    return {
      ...common,
      legal_name: null,
      trade_name: null,
      cnpj: null,
      opened_on: null,
      activity: null,
      does_commerce: false,
      does_industry: false,
      does_services: false,
      city: null,
      state: null,
      has_employee: false,
      ...row,
    }
  if (table === 'fiscal_notes')
    return {
      ...common,
      series: null,
      client_id: null,
      revenue_kind: null,
      description: null,
      verification_code: null,
      status: 'issued',
      canceled_at: null,
      cancel_reason: null,
      transaction_id: null,
      document_id: null,
      notes: null,
      ...row,
    }
  const ob: Row = {
    ...common,
    title: null,
    done_on: null,
    amount_cents: null,
    transaction_id: null,
    notes: null,
    canceled_at: null,
    ...row,
  }
  if (ob.kind === 'das') ob.reference_on = `${String(ob.reference_on).slice(0, 7)}-01`
  return { ...ob, due_on: obligationDue(ob) }
}

const listeners = new Set<AuthListener>()

export function makeSession(fullName = 'Ana Souza', id = 'user-1'): Session {
  return {
    access_token: 't',
    refresh_token: 'r',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id,
      email: 'ana@exemplo.com',
      app_metadata: {},
      user_metadata: { full_name: fullName },
      aud: 'authenticated',
      created_at: '2026-12-24T00:00:00Z',
    },
  } as Session
}

export function makeWorkspace(kind: WorkspaceKind, id = `ws-${kind}`): Workspace {
  return {
    id,
    kind,
    name: kind === 'personal' ? 'Pessoal' : 'MEI',
    owner_id: 'user-1',
    time_zone: 'America/Sao_Paulo',
    archived_at: null,
    created_at: '2026-12-24T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
  }
}

function setSession(session: Session | null) {
  fakeState.session = session
  for (const listener of listeners) listener(session ? 'SIGNED_IN' : 'SIGNED_OUT', session)
}

type Row = Record<string, unknown>
type Result = { data: unknown; error: { code?: string; message?: string } | null }

let accountSeq = 0

export function makeAccount(overrides: Partial<AccountRow> = {}): AccountRow {
  accountSeq += 1
  return {
    id: `acc-${accountSeq}`,
    workspace_id: 'ws-personal',
    name: `Conta ${accountSeq}`,
    kind: 'checking',
    initial_balance_cents: 0,
    card_closing_day: null,
    card_due_day: null,
    card_limit_cents: null,
    archived_at: null,
    created_at: '2026-12-24T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  }
}

let categorySeq = 0
let transactionSeq = 0

export function makeCategory(overrides: Partial<CategoryRow> = {}): CategoryRow {
  categorySeq += 1
  return {
    id: `cat-${categorySeq}`,
    workspace_id: 'ws-personal',
    name: `Categoria ${categorySeq}`,
    kind: 'expense',
    archived_at: null,
    created_at: '2026-12-24T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  }
}

/** Mesma regra da coluna gerada reference_on (migration 20261224150000). */
function withReference(row: TransactionRow): TransactionRow {
  const reference_on =
    row.status === 'paid'
      ? row.paid_on
      : row.status === 'pending'
        ? (row.due_on ?? row.occurred_on)
        : (row.paid_on ?? row.due_on ?? row.occurred_on)
  return { ...row, reference_on }
}

export function makeTransaction(overrides: Partial<TransactionRow> = {}): TransactionRow {
  transactionSeq += 1
  return withReference({
    id: `tx-${transactionSeq}`,
    workspace_id: 'ws-personal',
    type: 'expense',
    status: 'paid',
    description: `Movimentação ${transactionSeq}`,
    amount_cents: 1000,
    account_id: 'acc-1',
    destination_account_id: null,
    category_id: null,
    occurred_on: '2026-12-10',
    due_on: null,
    paid_on: '2026-12-10',
    canceled_at: null,
    notes: null,
    created_by: 'user-1',
    reference_on: null,
    recurrence_id: null,
    recurrence_on: null,
    invoice_on: null,
    installment_group: null,
    installment_number: null,
    installment_count: null,
    client_id: null,
    payment_method: null,
    revenue_kind: null,
    reversal_of_id: null,
    transfer_group: null,
    transfer_direction: null,
    import_ref: null,
    created_at: `2026-12-24T00:00:${String(transactionSeq).padStart(2, '0')}Z`,
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  })
}

let recurrenceSeq = 0

const fakeToday = () => todayInTimeZone('America/Sao_Paulo')

export function makeRecurrence(overrides: Partial<RecurrenceRow> = {}): RecurrenceRow {
  recurrenceSeq += 1
  const start = overrides.start_on ?? fakeToday()
  return {
    id: `rec-${recurrenceSeq}`,
    workspace_id: 'ws-personal',
    type: 'expense',
    description: `Recorrência ${recurrenceSeq}`,
    amount_cents: 1000,
    account_id: 'acc-1',
    destination_account_id: null,
    category_id: null,
    frequency: 'monthly',
    day_of_month: 10,
    month_of_year: null,
    start_on: start,
    end_on: null,
    notes: null,
    // Mesma regra do trigger: não gera datas passadas.
    generate_from: start > fakeToday() ? start : fakeToday(),
    paused_at: null,
    ended_at: null,
    created_by: 'user-1',
    created_at: `2026-12-24T00:00:${String(recurrenceSeq).padStart(2, '0')}Z`,
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  }
}

/** Mesmo algoritmo de generate_recurring_transactions (o banco é testado no pgTAP). */
function generateRecurring(workspaceId: string): number {
  fakeState.generateCalls += 1
  const until = addDays(fakeToday(), GENERATION_WINDOW_DAYS)
  let count = 0
  for (const r of fakeState.recurrences) {
    if (r.workspace_id !== workspaceId || r.paused_at || r.ended_at) continue
    const generated = fakeState.transactions
      .filter((t) => t.recurrence_id === r.id)
      .map((t) => t.recurrence_on!)
      .sort()
    const last = generated.at(-1)
    let from = toIsoDate(r.generate_from)
    if (last) {
      const nextPeriod = toIsoDate(
        r.frequency === 'monthly'
          ? `${addMonths(toIsoDate(`${last.slice(0, 7)}-01`), 1)}`
          : `${Number(last.slice(0, 4)) + 1}-01-01`,
      )
      if (nextPeriod > from) from = nextPeriod
    }
    const dates = recurrenceDates(
      { frequency: r.frequency, dayOfMonth: r.day_of_month, monthOfYear: r.month_of_year },
      from,
      until,
      r.end_on ? toIsoDate(r.end_on) : null,
    )
    for (const date of dates) {
      if (generated.includes(date)) continue
      const generatedRow = makeTransaction({
        workspace_id: r.workspace_id,
        type: r.type,
        status: 'pending',
        description: r.description,
        amount_cents: r.amount_cents,
        account_id: r.account_id,
        destination_account_id: r.destination_account_id,
        category_id: r.category_id,
        occurred_on: date,
        due_on: date,
        paid_on: null,
        notes: r.notes,
        recurrence_id: r.id,
        recurrence_on: date,
      })
      applyCardRules(generatedRow)
      fakeState.transactions.push(withReference(generatedRow))
      count += 1
    }
  }
  return count
}

/** Mesmas regras do trigger private.apply_card_rules (o banco é testado no pgTAP). */
function applyCardRules(row: TransactionRow): { error: { code: string; message: string } } | null {
  if (row.status === 'canceled') return null
  const origin = fakeState.accounts.find((a) => a.id === row.account_id)
  const dest = fakeState.accounts.find((a) => a.id === row.destination_account_id)
  const settings = (a: AccountRow) => ({ closingDay: a.card_closing_day!, dueDay: a.card_due_day! })
  if (origin?.kind === 'credit_card') {
    if (row.type !== 'expense') {
      return { error: { code: '22023', message: 'Cartão de crédito não recebe receitas.' } }
    }
    row.status = 'paid'
    row.paid_on = row.occurred_on
    row.due_on = null
    row.invoice_on = invoiceForPurchase(toIsoDate(row.occurred_on), settings(origin))
  } else if (dest?.kind === 'credit_card') {
    row.invoice_on ??= invoiceForPayment(
      toIsoDate(row.paid_on ?? row.due_on ?? row.occurred_on),
      settings(dest),
    )
  } else {
    row.invoice_on = null
  }
  return null
}

let planningSeq = 0

export function makeGoal(overrides: Partial<GoalRow> = {}): GoalRow {
  planningSeq += 1
  return {
    id: `goal-${planningSeq}`,
    workspace_id: 'ws-personal',
    name: `Meta ${planningSeq}`,
    target_cents: 100000,
    target_month: '2027-12-01',
    initial_cents: 0,
    plan_start_month: '2026-12-01',
    plan_total_cents: (overrides.target_cents ?? 100000) - (overrides.initial_cents ?? 0),
    completed_at: null,
    archived_at: null,
    created_by: 'user-1',
    created_at: `2026-12-24T00:00:${String(planningSeq).padStart(2, '0')}Z`,
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  }
}

export function makeBudget(overrides: Partial<BudgetRow> = {}): BudgetRow {
  planningSeq += 1
  return {
    id: `budget-${planningSeq}`,
    workspace_id: 'ws-personal',
    category_id: 'cat-1',
    effective_from: '2026-12-01',
    limit_cents: 10000,
    created_by: 'user-1',
    created_at: '2026-12-24T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  }
}

export function makeContribution(overrides: Partial<ContributionRow> = {}): ContributionRow {
  planningSeq += 1
  return {
    id: `contrib-${planningSeq}`,
    workspace_id: 'ws-personal',
    goal_id: 'goal-1',
    amount_cents: 10000,
    contributed_on: '2026-12-10',
    transfer_id: null,
    canceled_at: null,
    created_by: 'user-1',
    created_at: '2026-12-24T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  }
}

const fakeMonthStart = () => `${fakeToday().slice(0, 7)}-01`

/**
 * Mesmas regras do trigger private.validate_goal: valor inicial ≤ alvo, prazo não passado e
 * plano refeito (início = mês atual; total = alvo − inicial − depósitos anteriores) ao criar
 * ou ao mudar valor, valor inicial ou prazo.
 */
function applyGoalRules(
  row: GoalRow,
  previous?: GoalRow,
): { code: string; message?: string } | null {
  if (row.initial_cents > row.target_cents) {
    return {
      code: '22023',
      message: 'O valor que você já tem não pode ser maior que o valor da meta.',
    }
  }
  const replan =
    !previous ||
    row.target_cents !== previous.target_cents ||
    row.initial_cents !== previous.initial_cents ||
    row.target_month !== previous.target_month
  if (!replan) return null
  if (row.target_month < fakeMonthStart()) {
    return { code: '22023', message: 'O prazo não pode ser um mês que já passou.' }
  }
  const before = fakeState.contributions
    .filter((c) => c.goal_id === row.id && !c.canceled_at && c.contributed_on < fakeMonthStart())
    .reduce((sum, c) => sum + c.amount_cents, 0)
  row.plan_start_month = fakeMonthStart()
  row.plan_total_cents = Math.max(row.target_cents - row.initial_cents - before, 0)
  return null
}

function balanceRows(): Row[] {
  return fakeState.accounts.map((a) => ({
    account_id: a.id,
    workspace_id: a.workspace_id,
    current_balance_cents: fakeState.balances[a.id]?.current ?? a.initial_balance_cents,
    projected_balance_cents: fakeState.balances[a.id]?.projected ?? a.initial_balance_cents,
  }))
}

function hasActiveNameConflict(workspaceId: string, name: string, exceptId?: string) {
  return fakeState.accounts.some(
    (a) =>
      a.id !== exceptId &&
      a.workspace_id === workspaceId &&
      a.archived_at === null &&
      a.name.toLowerCase() === name.toLowerCase(),
  )
}

/**
 * Construtor de consultas em memória (subconjunto do PostgREST usado pelo app):
 * select/eq/is/order, insert e update(...).eq(...).select().
 */
function query(table: string) {
  const filters: Array<(row: Row) => boolean> = []
  let operation: 'select' | 'insert' | 'update' | 'delete' = 'select'
  let payload: Row = {}
  let orderBy: string | null = null

  function execute(): Result {
    if (table === 'workspaces') {
      return fakeState.listError
        ? { data: null, error: { message: 'falha' } }
        : { data: [...fakeState.workspaces], error: null }
    }

    if (table === 'account_balances') {
      if (fakeState.accountsLoadError) return { data: null, error: { message: 'falha' } }
      return { data: balanceRows().filter((r) => filters.every((f) => f(r))), error: null }
    }

    if (table === 'accounts') {
      if (operation === 'select') {
        if (fakeState.accountsLoadError) return { data: null, error: { message: 'falha' } }
        const rows = (fakeState.accounts as unknown as Row[]).filter((r) =>
          filters.every((f) => f(r)),
        )
        if (orderBy) rows.sort((a, b) => String(a[orderBy!]).localeCompare(String(b[orderBy!])))
        return { data: rows.map((r) => ({ ...r })), error: null }
      }
      if (fakeState.accountWriteError) return { data: null, error: fakeState.accountWriteError }

      if (operation === 'insert') {
        const row = makeAccount(payload as Partial<AccountRow>)
        if (hasActiveNameConflict(row.workspace_id, row.name)) {
          return { data: null, error: { code: '23505' } }
        }
        fakeState.accounts.push(row)
        return { data: null, error: null }
      }

      // update
      if (fakeState.updateMatchesNothing) return { data: [], error: null }
      const targets = fakeState.accounts.filter((r) => filters.every((f) => f(r as unknown as Row)))
      for (const target of targets) {
        const next = { ...target, ...payload } as AccountRow
        if (
          next.archived_at === null &&
          hasActiveNameConflict(next.workspace_id, next.name, next.id)
        ) {
          return { data: null, error: { code: '23505' } }
        }
        Object.assign(target, payload)
      }
      return { data: targets.map((t) => ({ id: t.id })), error: null }
    }

    if (table === 'categories') {
      const conflict = (row: CategoryRow) =>
        row.archived_at === null &&
        fakeState.categories.some(
          (c) =>
            c.id !== row.id &&
            c.workspace_id === row.workspace_id &&
            c.kind === row.kind &&
            c.archived_at === null &&
            c.name.toLowerCase() === row.name.toLowerCase(),
        )
      if (operation === 'insert') {
        const row = makeCategory(payload as Partial<CategoryRow>)
        if (conflict(row)) return { data: null, error: { code: '23505' } }
        fakeState.categories.push(row)
        return { data: null, error: null }
      }
      if (operation === 'update') {
        if (fakeState.updateMatchesNothing) return { data: [], error: null }
        const targets = fakeState.categories.filter((r) =>
          filters.every((f) => f(r as unknown as Row)),
        )
        for (const target of targets) {
          if (conflict({ ...target, ...(payload as Partial<CategoryRow>) })) {
            return { data: null, error: { code: '23505' } }
          }
          Object.assign(target, payload)
        }
        return { data: targets.map((t) => ({ id: t.id })), error: null }
      }
      const rows = (fakeState.categories as unknown as Row[]).filter((r) =>
        filters.every((f) => f(r)),
      )
      return { data: rows.map((r) => ({ ...r })), error: null }
    }

    if (table === 'transactions') {
      if (operation === 'select') {
        if (fakeState.transactionsLoadError) return { data: null, error: { message: 'falha' } }
        const rows = (fakeState.transactions as unknown as Row[]).filter((r) =>
          filters.every((f) => f(r)),
        )
        return { data: rows.map((r) => ({ ...r })), error: null }
      }
      if (fakeState.transactionWriteError) {
        return { data: null, error: fakeState.transactionWriteError }
      }
      if (operation === 'insert') {
        const row = makeTransaction(payload as Partial<TransactionRow>)
        const rule = applyCardRules(row)
        if (rule) return { data: null, error: rule.error }
        fakeState.transactions.push(withReference(row))
        return { data: null, error: null }
      }
      if (fakeState.updateMatchesNothing) return { data: [], error: null }
      const targets = fakeState.transactions.filter((r) =>
        filters.every((f) => f(r as unknown as Row)),
      )
      for (const target of targets) {
        // Trigger do banco: cancelada é imutável.
        if (target.status === 'canceled') {
          return {
            data: null,
            error: { code: '55000', message: 'Movimentação cancelada não pode ser alterada.' },
          }
        }
        const next = { ...target, ...(payload as Partial<TransactionRow>) }
        const rule = applyCardRules(next)
        if (rule) return { data: null, error: rule.error }
        Object.assign(next, withReference(next))
        if (next.status === 'canceled') next.canceled_at = '2026-12-24T12:00:00Z'
        Object.assign(target, next)
      }
      return { data: targets.map((t) => ({ id: t.id })), error: null }
    }

    if (table === 'recurrences') {
      if (operation === 'select') {
        const rows = (fakeState.recurrences as unknown as Row[]).filter((r) =>
          filters.every((f) => f(r)),
        )
        return { data: rows.map((r) => ({ ...r })), error: null }
      }
      if (fakeState.recurrenceWriteError)
        return { data: null, error: fakeState.recurrenceWriteError }
      if (operation === 'insert') {
        fakeState.recurrences.push(makeRecurrence(payload as Partial<RecurrenceRow>))
        return { data: null, error: null }
      }
      if (fakeState.updateMatchesNothing) return { data: [], error: null }
      const targets = fakeState.recurrences.filter((r) =>
        filters.every((f) => f(r as unknown as Row)),
      )
      for (const target of targets) {
        if (target.ended_at) {
          return {
            data: null,
            error: { code: '55000', message: 'Recorrência encerrada não pode ser alterada.' },
          }
        }
        const changes = payload as Partial<RecurrenceRow>
        const resumed = target.paused_at !== null && changes.paused_at === null
        const rescheduled = ['start_on', 'frequency', 'day_of_month', 'month_of_year'].some(
          (k) =>
            k in changes && changes[k as keyof RecurrenceRow] !== target[k as keyof RecurrenceRow],
        )
        Object.assign(target, changes)
        if (resumed || rescheduled) {
          target.generate_from = target.start_on > fakeToday() ? target.start_on : fakeToday()
        }
      }
      return { data: targets.map((t) => ({ id: t.id })), error: null }
    }

    if (table === 'category_budgets') {
      const rows = (fakeState.budgets as unknown as Row[]).filter((r) => filters.every((f) => f(r)))
      return { data: rows.map((r) => ({ ...r })), error: null }
    }

    if (table === 'goal_contributions') {
      const rows = (fakeState.contributions as unknown as Row[]).filter((r) =>
        filters.every((f) => f(r)),
      )
      return { data: rows.map((r) => ({ ...r })), error: null }
    }

    if (table === 'documents') {
      const matching = () =>
        fakeState.documents.filter((r) => filters.every((f) => f(r as unknown as Row)))
      if (operation === 'select') return { data: matching().map((r) => ({ ...r })), error: null }
      if (operation === 'insert') {
        const input = payload as Partial<DocumentRow> & { storage_path: string }
        // Como o gatilho do banco: o arquivo precisa existir e estar na pasta do ambiente.
        const object = fakeState.storage[input.storage_path]
        if (!object || !input.storage_path.startsWith(`${input.workspace_id}/`)) {
          return { data: null, error: { code: '22023', message: 'Arquivo não encontrado.' } }
        }
        fakeState.documents.push({
          id: input.id ?? `doc-${fakeState.documents.length + 1}`,
          workspace_id: input.workspace_id!,
          name: input.name!.trim(),
          kind: input.kind ?? 'other',
          document_on: input.document_on!,
          transaction_id: input.transaction_id ?? null,
          storage_path: input.storage_path,
          mime_type: object.contentType,
          size_bytes: object.size,
          created_by: 'user-1',
          created_at: `2026-12-25T12:00:${String(fakeState.documents.length).padStart(2, '0')}Z`,
          updated_at: '2026-12-25T12:00:00Z',
        })
        return { data: null, error: null }
      }
      const targets = matching()
      if (operation === 'delete') {
        fakeState.documents = fakeState.documents.filter((d) => !targets.includes(d))
      } else {
        for (const t of targets) Object.assign(t, payload)
      }
      return { data: targets.map((t) => ({ id: t.id })), error: null }
    }

    if (table === 'goals') {
      if (operation === 'select') {
        const rows = (fakeState.goals as unknown as Row[]).filter((r) => filters.every((f) => f(r)))
        return { data: rows.map((r) => ({ ...r })), error: null }
      }
      if (operation === 'insert') {
        const row = makeGoal(payload as Partial<GoalRow>)
        const rule = applyGoalRules(row)
        if (rule) return { data: null, error: rule }
        fakeState.goals.push(row)
        return { data: null, error: null }
      }
      const targets = fakeState.goals.filter((r) => filters.every((f) => f(r as unknown as Row)))
      for (const target of targets) {
        const next = { ...target, ...(payload as Partial<GoalRow>) }
        const rule = applyGoalRules(next, target)
        if (rule) return { data: null, error: rule }
        Object.assign(target, next)
      }
      return { data: targets.map((t) => ({ id: t.id })), error: null }
    }

    if (table === 'fiscal_parameters') {
      return { data: fakeState.fiscalParameters.map((r) => ({ ...r })), error: null }
    }

    if (table in fakeState.mei) {
      const t = table as MeiTable
      const rows = fakeState.mei[t]
      const matching = () => rows.filter((r) => filters.every((f) => f(r)))
      if (operation === 'select') {
        const out = matching().map((r) => ({ ...r }))
        if (orderBy) out.sort((a, b) => String(a[orderBy!]).localeCompare(String(b[orderBy!])))
        return { data: out, error: null }
      }
      if (operation === 'insert') {
        if (t === 'clients' && payload.document) {
          const dup = rows.some(
            (r) =>
              r.workspace_id === payload.workspace_id &&
              r.document === payload.document &&
              r.archived_at === null,
          )
          if (dup) return { data: null, error: { code: '23505' } }
        }
        if (t === 'fiscal_notes') {
          const dup = rows.some(
            (r) =>
              r.workspace_id === payload.workspace_id &&
              r.kind === payload.kind &&
              (r.series ?? '') === (payload.series ?? '') &&
              r.number === payload.number,
          )
          if (dup) return { data: null, error: { code: '23505' } }
        }
        rows.push(meiDefaults(t, payload))
        return { data: null, error: null }
      }
      if (fakeState.updateMatchesNothing) return { data: [], error: null }
      const targets = matching()
      for (const target of targets) {
        if (t === 'fiscal_notes' && target.status === 'canceled')
          return { data: null, error: { code: '55000' } }
        Object.assign(target, payload)
        if (t === 'mei_obligations') target.due_on = obligationDue(target)
      }
      return {
        data: targets.map((r) => ({ id: r.id, workspace_id: r.workspace_id })),
        error: null,
      }
    }

    return { data: null, error: { message: `tabela não simulada: ${table}` } }
  }

  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      filters.push((row) => row[column] === value)
      return builder
    },
    neq: (column: string, value: unknown) => {
      filters.push((row) => row[column] !== value)
      return builder
    },
    is: (column: string, value: unknown) => {
      filters.push((row) => row[column] === value)
      return builder
    },
    gte: (column: string, value: string) => {
      filters.push((row) => String(row[column]) >= value)
      return builder
    },
    lte: (column: string, value: string) => {
      filters.push((row) => String(row[column]) <= value)
      return builder
    },
    in: (column: string, values: readonly unknown[]) => {
      filters.push((row) => values.includes(row[column]))
      return builder
    },
    limit: () => builder,
    order: (column: string) => {
      orderBy = column
      return builder
    },
    insert: (row: Row) => {
      operation = 'insert'
      payload = row
      return builder
    },
    update: (changes: Row) => {
      operation = 'update'
      payload = changes
      return builder
    },
    delete: () => {
      operation = 'delete'
      return builder
    },
    then: <T>(resolve: (value: Result) => T, reject?: (reason: unknown) => T) =>
      Promise.resolve().then(execute).then(resolve, reject),
  }
  return builder
}

export const fakeSupabase = {
  auth: {
    getSession: vi.fn(async () => ({ data: { session: fakeState.session }, error: null })),
    onAuthStateChange: vi.fn((callback: AuthListener) => {
      listeners.add(callback)
      return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } }
    }),
    signInWithPassword: vi.fn(async () => {
      if (fakeState.signInError) return { data: { session: null }, error: fakeState.signInError }
      const session = makeSession()
      setSession(session)
      return { data: { session }, error: null }
    }),
    signUp: vi.fn(async ({ options }: { options?: { data?: { full_name?: string } } }) => {
      if (!fakeState.signUpReturnsSession) return { data: { session: null, user: {} }, error: null }
      const session = makeSession(options?.data?.full_name)
      setSession(session)
      return { data: { session }, error: null }
    }),
    resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
    verifyOtp: vi.fn(async ({ token_hash }: { token_hash: string }) => {
      if (token_hash !== fakeState.validTokenHash) {
        return { data: { session: null }, error: { code: 'otp_expired', status: 403 } }
      }
      const session = makeSession()
      setSession(session)
      return { data: { session }, error: null }
    }),
    updateUser: vi.fn(async () =>
      fakeState.updateUserError
        ? { data: { user: null }, error: fakeState.updateUserError }
        : { data: { user: fakeState.session?.user ?? null }, error: null },
    ),
    signOut: vi.fn(async () => {
      setSession(null)
      return { error: null }
    }),
  },
  from: vi.fn((table: string) => query(table)),
  storage: {
    from: vi.fn(() => ({
      upload: vi.fn(async (path: string, file: File, opts: { contentType: string }) => {
        if (fakeState.storageUploadError || path in fakeState.storage) {
          return { data: null, error: { message: 'falha', statusCode: '400' } }
        }
        fakeState.storage[path] = { contentType: opts.contentType, size: file.size }
        return { data: { path }, error: null }
      }),
      remove: vi.fn(async (paths: string[]) => {
        for (const path of paths) delete fakeState.storage[path]
        return { data: paths.map((name) => ({ name })), error: null }
      }),
      createSignedUrl: vi.fn(
        async (path: string, expiresIn: number, opts?: { download?: string }) => ({
          data: {
            signedUrl: `https://storage.test/${path}?expires=${expiresIn}${opts?.download ? `&download=${encodeURIComponent(opts.download)}` : ''}`,
          },
          error: null,
        }),
      ),
    })),
  },
  rpc: vi.fn(async (fn: string, rawArgs: Record<string, unknown>) => {
    if (fn === 'mei_revenue_totals') {
      // Recebimentos pagos por mês e natureza; estorno entra com sinal invertido.
      const a = rawArgs as { p_workspace_id: string; p_from: string; p_to: string }
      const groups = new Map<string, Row>()
      for (const t of fakeState.transactions) {
        if (t.workspace_id !== a.p_workspace_id || t.type !== 'income' || t.status !== 'paid')
          continue
        if (!t.paid_on || t.paid_on < a.p_from || t.paid_on > a.p_to) continue
        const originId = t.reversal_of_id ?? t.id
        const withDoc = fakeState.mei.fiscal_notes.some(
          (n) => n.transaction_id === originId && n.status === 'issued',
        )
        const month = `${t.paid_on.slice(0, 7)}-01`
        const key = `${month}|${t.revenue_kind}|${withDoc}`
        const g = groups.get(key) ?? {
          month,
          revenue_kind: t.revenue_kind,
          with_document: withDoc,
          total_cents: 0,
          transaction_count: 0,
        }
        g.total_cents = Number(g.total_cents) + (t.reversal_of_id ? -1 : 1) * t.amount_cents
        g.transaction_count = Number(g.transaction_count) + 1
        groups.set(key, g)
      }
      return { data: [...groups.values()], error: null }
    }
    if (fn === 'create_reversal') {
      const a = rawArgs as {
        p_transaction_id: string
        p_amount_cents: number
        p_on: string
        p_description?: string | null
      }
      const original = fakeState.transactions.find((t) => t.id === a.p_transaction_id)
      if (!original || original.status !== 'paid') return { data: null, error: { code: '22023' } }
      const already = fakeState.transactions
        .filter((t) => t.reversal_of_id === original.id && t.status !== 'canceled')
        .reduce((n, t) => n + t.amount_cents, 0)
      if (already + a.p_amount_cents > original.amount_cents)
        return { data: null, error: { code: '22023' } }
      const row = makeTransaction({
        workspace_id: original.workspace_id,
        type: original.type,
        status: 'paid',
        description: a.p_description ?? `Estorno: ${original.description}`,
        amount_cents: a.p_amount_cents,
        account_id: original.account_id,
        category_id: original.category_id,
        occurred_on: a.p_on,
        paid_on: a.p_on,
        reversal_of_id: original.id,
        client_id: original.client_id,
        revenue_kind: original.revenue_kind,
        payment_method: original.payment_method,
      })
      fakeState.transactions.push(row)
      return { data: row.id, error: null }
    }
    if (fn === 'create_workspace_transfer') {
      const a = rawArgs as {
        p_from_account_id: string
        p_to_account_id: string
        p_amount_cents: number
        p_on: string
        p_description: string
      }
      const from = fakeState.accounts.find((x) => x.id === a.p_from_account_id)
      const to = fakeState.accounts.find((x) => x.id === a.p_to_account_id)
      if (!from || !to) return { data: null, error: { code: '42501' } }
      const group = `xfer-${transactionSeq + 1}`
      for (const [acc, direction] of [
        [from, 'out'],
        [to, 'in'],
      ] as const) {
        fakeState.transactions.push(
          makeTransaction({
            workspace_id: acc.workspace_id,
            type: 'transfer',
            status: 'paid',
            description: a.p_description,
            amount_cents: a.p_amount_cents,
            account_id: acc.id,
            occurred_on: a.p_on,
            paid_on: a.p_on,
            transfer_group: group,
            transfer_direction: direction,
          }),
        )
      }
      return { data: group, error: null }
    }
    if (fn === 'delete_my_account') {
      const { p_confirmation } = rawArgs as { p_confirmation: string }
      if (p_confirmation !== 'EXCLUIR') return { data: null, error: { code: '22023' } }
      if (Object.keys(fakeState.storage).length > 0) return { data: null, error: { code: '55000' } }
      fakeState.accountDeleted = true
      fakeState.workspaces = []
      return { data: null, error: null }
    }
    if (fn === 'generate_recurring_transactions') {
      const { p_workspace_id } = rawArgs as { p_workspace_id: string }
      return { data: generateRecurring(p_workspace_id), error: null }
    }
    if (fn === 'create_installment_purchase') {
      // Mesma regra da função do banco: N parcelas, resto na 1ª, uma por mês da data original.
      const a = rawArgs as {
        p_workspace_id: string
        p_account_id: string
        p_category_id: string
        p_description: string
        p_total_cents: number
        p_installments: number
        p_purchase_on: string
        p_notes?: string
      }
      const base = Math.floor(a.p_total_cents / a.p_installments)
      const rest = a.p_total_cents - base * a.p_installments
      const group = `grp-${transactionSeq + 1}`
      for (let n = 1; n <= a.p_installments; n += 1) {
        const row = makeTransaction({
          workspace_id: a.p_workspace_id,
          type: 'expense',
          description: a.p_description,
          amount_cents: base + (n === 1 ? rest : 0),
          account_id: a.p_account_id,
          category_id: a.p_category_id,
          occurred_on: addMonths(toIsoDate(a.p_purchase_on), n - 1),
          notes: a.p_notes ?? null,
          installment_group: group,
          installment_number: n,
          installment_count: a.p_installments,
        })
        const rule = applyCardRules(row)
        if (rule) return { data: null, error: rule.error }
        fakeState.transactions.push(withReference(row))
      }
      return { data: group, error: null }
    }
    if (fn === 'add_goal_contribution') {
      // Mesma regra da função do banco: depósito e, com as duas contas, transferência paga.
      const a = rawArgs as {
        p_goal_id: string
        p_amount_cents: number
        p_contributed_on: string
        p_from_account_id?: string
        p_to_account_id?: string
      }
      const goal = fakeState.goals.find((g) => g.id === a.p_goal_id)
      if (!goal)
        return {
          data: null,
          error: { code: '22023', message: 'Meta não encontrada neste ambiente.' },
        }
      if (goal.completed_at || goal.archived_at) {
        return {
          data: null,
          error: { code: '55000', message: 'Reative a meta para registrar depósitos.' },
        }
      }
      let transferId: string | null = null
      if (a.p_from_account_id && a.p_to_account_id) {
        const transfer = makeTransaction({
          workspace_id: goal.workspace_id,
          type: 'transfer',
          description: `Meta: ${goal.name}`,
          amount_cents: a.p_amount_cents,
          account_id: a.p_from_account_id,
          destination_account_id: a.p_to_account_id,
          occurred_on: a.p_contributed_on,
          paid_on: a.p_contributed_on,
        })
        fakeState.transactions.push(transfer)
        transferId = transfer.id
      }
      const row = makeContribution({
        workspace_id: goal.workspace_id,
        goal_id: goal.id,
        amount_cents: a.p_amount_cents,
        contributed_on: a.p_contributed_on,
        transfer_id: transferId,
      })
      fakeState.contributions.push(row)
      return { data: row.id, error: null }
    }
    if (fn === 'cancel_goal_contribution') {
      const { p_contribution_id } = rawArgs as { p_contribution_id: string }
      const row = fakeState.contributions.find((c) => c.id === p_contribution_id && !c.canceled_at)
      if (!row) {
        return {
          data: null,
          error: { code: '22023', message: 'Depósito não encontrado ou já desfeito.' },
        }
      }
      row.canceled_at = '2026-12-24T12:00:00Z'
      const transfer = fakeState.transactions.find((t) => t.id === row.transfer_id)
      if (transfer && transfer.status !== 'canceled') transfer.status = 'canceled'
      return { data: null, error: null }
    }
    if (fn === 'set_category_budget') {
      // Mesma regra da função do banco: 1º dia do mês, uma linha por (categoria, mês).
      const a = rawArgs as {
        p_workspace_id: string
        p_category_id: string
        p_month: string
        p_limit_cents: number | null
      }
      const category = fakeState.categories.find((c) => c.id === a.p_category_id)
      if (category?.kind !== 'expense') {
        return {
          data: null,
          error: { code: '22023', message: 'Orçamento só vale para categorias de despesa.' },
        }
      }
      const from = `${a.p_month.slice(0, 7)}-01`
      const existing = fakeState.budgets.find(
        (b) => b.category_id === a.p_category_id && b.effective_from === from,
      )
      if (existing) existing.limit_cents = a.p_limit_cents
      else
        fakeState.budgets.push(
          makeBudget({
            workspace_id: a.p_workspace_id,
            category_id: a.p_category_id,
            effective_from: from,
            limit_cents: a.p_limit_cents,
          }),
        )
      return { data: null, error: null }
    }
    if (fn === 'report_paid_totals') {
      // Mesma regra da função do banco: pagos, sem transferências, mês do pagamento.
      if (fakeState.reportLoadError) return { data: null, error: { message: 'falha' } }
      const { p_workspace_id, p_from, p_to } = rawArgs as Record<string, string>
      const groups = new Map<
        string,
        {
          month: string
          type: string
          category_id: string | null
          total_cents: number
          transaction_count: number
        }
      >()
      for (const t of fakeState.transactions) {
        if (t.workspace_id !== p_workspace_id || t.status !== 'paid' || t.type === 'transfer')
          continue
        if (!t.paid_on || t.paid_on < p_from || t.paid_on > p_to) continue
        const month = `${t.paid_on.slice(0, 7)}-01`
        const key = `${month}|${t.type}|${t.category_id}`
        const g = groups.get(key) ?? {
          month,
          type: t.type,
          category_id: t.category_id,
          total_cents: 0,
          transaction_count: 0,
        }
        g.total_cents += t.amount_cents
        g.transaction_count += 1
        groups.set(key, g)
      }
      return { data: [...groups.values()], error: null }
    }
    const args = rawArgs as { p_kind: WorkspaceKind; p_name: string }
    if (fakeState.workspaces.some((w) => w.kind === args.p_kind)) {
      return { data: null, error: { code: '23505' } }
    }
    const workspace = { ...makeWorkspace(args.p_kind), name: args.p_name }
    fakeState.workspaces.push(workspace)
    return { data: workspace, error: null }
  }),
}

export function resetFakeSupabase() {
  fakeState.session = null
  fakeState.workspaces = []
  fakeState.listError = false
  fakeState.signInError = null
  fakeState.signUpReturnsSession = true
  fakeState.validTokenHash = 'token-valido'
  fakeState.updateUserError = null
  fakeState.accounts = []
  fakeState.balances = {}
  fakeState.accountsLoadError = false
  fakeState.accountWriteError = null
  fakeState.updateMatchesNothing = false
  fakeState.categories = []
  fakeState.transactions = []
  fakeState.transactionsLoadError = false
  fakeState.transactionWriteError = null
  fakeState.reportLoadError = false
  fakeState.recurrences = []
  fakeState.recurrenceWriteError = null
  fakeState.generateCalls = 0
  fakeState.budgets = []
  fakeState.goals = []
  fakeState.contributions = []
  fakeState.documents = []
  fakeState.storage = {}
  fakeState.storageUploadError = false
  fakeState.mei = { clients: [], business_profiles: [], fiscal_notes: [], mei_obligations: [] }
  fakeState.fiscalParameters = defaultFiscalParameters()
  fakeState.accountDeleted = false
  meiSeq = 0
  planningSeq = 0
  recurrenceSeq = 0
  accountSeq = 0
  categorySeq = 0
  transactionSeq = 0
  listeners.clear()
  vi.clearAllMocks()
}
