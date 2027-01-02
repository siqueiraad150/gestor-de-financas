import { toCents } from '@/lib/finance/money'
import { toIsoDate, type IsoDate } from '@/lib/finance/dates'
import { supabase } from '@/lib/supabase/client'
import type { ApiResult } from '@/features/workspaces/api'
import type {
  BusinessProfile,
  BusinessProfileRow,
  Client,
  ClientInput,
  ClientRow,
  FiscalNote,
  FiscalNoteInput,
  FiscalNoteRow,
  FiscalParameter,
  Obligation,
  ObligationKind,
  ObligationRow,
  RevenueTotalRow,
} from '@/features/mei/types'

const LOAD_ERROR =
  'Não foi possível carregar os dados do MEI. Verifique sua conexão e tente novamente.'
const SAVE_ERROR = 'Não foi possível salvar. Tente novamente.'

/** 22023/55000 são mensagens nossas, em pt-BR, e podem ser exibidas como estão. */
function saveError(error: { code?: string; message?: string }, duplicate?: string): string {
  switch (error.code) {
    case '22023':
    case '55000':
      return error.message ?? SAVE_ERROR
    case '23505':
      return duplicate ?? 'Já existe um registro igual.'
    case '23514':
      return 'Algum campo está fora do permitido (confira CPF/CNPJ e e-mail).'
    case '42501':
      return 'Você não tem permissão para alterar os dados deste ambiente.'
    default:
      return SAVE_ERROR
  }
}

async function run<T>(
  fn: () => Promise<ApiResult<T>>,
  fallback = SAVE_ERROR,
): Promise<ApiResult<T>> {
  try {
    return await fn()
  } catch {
    return { ok: false, message: fallback }
  }
}

const date = (v: string | null) => (v ? toIsoDate(v) : null)

// ---------------------------------------------------------------- clientes
export const toClient = (r: ClientRow): Client => ({
  id: r.id,
  kind: r.kind,
  name: r.name,
  document: r.document,
  email: r.email,
  phone: r.phone,
  notes: r.notes,
  archived: r.archived_at !== null,
})

export function listClients(workspaceId: string): Promise<ApiResult<Client[]>> {
  return run(async () => {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('name')
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data.map(toClient) }
  }, LOAD_ERROR)
}

const clientRow = (c: ClientInput) => ({
  kind: c.kind,
  name: c.name,
  document: c.document,
  email: c.email,
  phone: c.phone,
  notes: c.notes,
})
const DUP_CLIENT = 'Já existe um cliente ativo com esse CPF/CNPJ.'

export function createClient(workspaceId: string, input: ClientInput): Promise<ApiResult<null>> {
  return run(async () => {
    const { error } = await supabase
      .from('clients')
      .insert({ workspace_id: workspaceId, ...clientRow(input) })
    if (error) return { ok: false, message: saveError(error, DUP_CLIENT) }
    return { ok: true, data: null }
  })
}

async function updateById(
  table: 'clients' | 'fiscal_notes' | 'mei_obligations',
  id: string,
  changes: Record<string, unknown>,
  duplicate?: string,
): Promise<ApiResult<null>> {
  return run(async () => {
    const { data, error } = await supabase
      .from(table)
      .update(changes as never)
      .eq('id', id)
      .select('id')
    if (error) return { ok: false, message: saveError(error, duplicate) }
    if (data.length === 0) return { ok: false, message: saveError({ code: '42501' }) }
    return { ok: true, data: null }
  })
}

export const updateClient = (id: string, input: ClientInput) =>
  updateById('clients', id, clientRow(input), DUP_CLIENT)
export const setClientArchived = (id: string, archived: boolean) =>
  updateById('clients', id, { archived_at: archived ? new Date().toISOString() : null }, DUP_CLIENT)

// ---------------------------------------------------------------- perfil do negócio
const toProfile = (r: BusinessProfileRow): BusinessProfile => ({
  legalName: r.legal_name,
  tradeName: r.trade_name,
  cnpj: r.cnpj,
  openedOn: date(r.opened_on),
  activity: r.activity,
  doesCommerce: r.does_commerce,
  doesIndustry: r.does_industry,
  doesServices: r.does_services,
  city: r.city,
  state: r.state,
  hasEmployee: r.has_employee,
})

export function getBusinessProfile(
  workspaceId: string,
): Promise<ApiResult<BusinessProfile | null>> {
  return run(async () => {
    const { data, error } = await supabase
      .from('business_profiles')
      .select('*')
      .eq('workspace_id', workspaceId)
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data[0] ? toProfile(data[0]) : null }
  }, LOAD_ERROR)
}

export function saveBusinessProfile(
  workspaceId: string,
  profile: BusinessProfile,
  exists: boolean,
): Promise<ApiResult<null>> {
  const row = {
    legal_name: profile.legalName,
    trade_name: profile.tradeName,
    cnpj: profile.cnpj,
    opened_on: profile.openedOn,
    activity: profile.activity,
    does_commerce: profile.doesCommerce,
    does_industry: profile.doesIndustry,
    does_services: profile.doesServices,
    city: profile.city,
    state: profile.state,
    has_employee: profile.hasEmployee,
  }
  return run(async () => {
    if (!exists) {
      const { error } = await supabase
        .from('business_profiles')
        .insert({ workspace_id: workspaceId, ...row })
      if (error) return { ok: false, message: saveError(error) }
      return { ok: true, data: null }
    }
    const { data, error } = await supabase
      .from('business_profiles')
      .update(row)
      .eq('workspace_id', workspaceId)
      .select('workspace_id')
    if (error) return { ok: false, message: saveError(error) }
    if (data.length === 0) return { ok: false, message: saveError({ code: '42501' }) }
    return { ok: true, data: null }
  })
}

// ---------------------------------------------------------------- notas fiscais
export const toFiscalNote = (r: FiscalNoteRow): FiscalNote => ({
  id: r.id,
  kind: r.kind,
  number: r.number,
  series: r.series,
  issuedOn: toIsoDate(r.issued_on),
  clientId: r.client_id,
  amount: toCents(r.amount_cents),
  revenueKind: r.revenue_kind,
  description: r.description,
  verificationCode: r.verification_code,
  canceled: r.status === 'canceled',
  cancelReason: r.cancel_reason,
  transactionId: r.transaction_id,
  documentId: r.document_id,
  notes: r.notes,
})

export function listFiscalNotes(
  workspaceId: string,
  range?: { start: IsoDate; end: IsoDate },
): Promise<ApiResult<FiscalNote[]>> {
  return run(async () => {
    let q = supabase.from('fiscal_notes').select('*').eq('workspace_id', workspaceId)
    if (range) q = q.gte('issued_on', range.start).lte('issued_on', range.end)
    const { data, error } = await q.order('issued_on', { ascending: false })
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data.map(toFiscalNote) }
  }, LOAD_ERROR)
}

const noteRow = (n: FiscalNoteInput) => ({
  kind: n.kind,
  number: n.number,
  series: n.series,
  issued_on: n.issuedOn,
  client_id: n.clientId,
  amount_cents: n.amount,
  revenue_kind: n.revenueKind,
  description: n.description,
  verification_code: n.verificationCode,
  transaction_id: n.transactionId,
  document_id: n.documentId,
  notes: n.notes,
})
const DUP_NOTE = 'Já existe uma nota com esse tipo, série e número.'

export function createFiscalNote(
  workspaceId: string,
  input: FiscalNoteInput,
): Promise<ApiResult<null>> {
  return run(async () => {
    const { error } = await supabase
      .from('fiscal_notes')
      .insert({ workspace_id: workspaceId, ...noteRow(input) })
    if (error) return { ok: false, message: saveError(error, DUP_NOTE) }
    return { ok: true, data: null }
  })
}
export const updateFiscalNote = (id: string, input: FiscalNoteInput) =>
  updateById('fiscal_notes', id, noteRow(input), DUP_NOTE)
export const cancelFiscalNote = (id: string, reason: string | null) =>
  updateById('fiscal_notes', id, { status: 'canceled', cancel_reason: reason })
export const setFiscalNoteDocument = (id: string, documentId: string | null) =>
  updateById('fiscal_notes', id, { document_id: documentId })

// ---------------------------------------------------------------- obrigações
const toObligation = (r: ObligationRow): Obligation => ({
  id: r.id,
  kind: r.kind,
  referenceOn: toIsoDate(r.reference_on),
  title: r.title,
  dueOn: toIsoDate(r.due_on),
  doneOn: date(r.done_on),
  amount: r.amount_cents === null ? null : toCents(r.amount_cents),
  transactionId: r.transaction_id,
  notes: r.notes,
  canceled: r.canceled_at !== null,
})

export function listObligations(workspaceId: string): Promise<ApiResult<Obligation[]>> {
  return run(async () => {
    const { data, error } = await supabase
      .from('mei_obligations')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('due_on')
    if (error) return { ok: false, message: LOAD_ERROR }
    return { ok: true, data: data.map(toObligation) }
  }, LOAD_ERROR)
}

export interface ObligationDoneInput {
  doneOn: IsoDate
  amount: number | null
  transactionId: string | null
  notes: string | null
}

/** DAS/DASN: grava (ou atualiza) a marcação de "feito" da competência. */
export function markObligationDone(
  workspaceId: string,
  kind: Exclude<ObligationKind, 'custom'>,
  referenceOn: IsoDate,
  existingId: string | null,
  input: ObligationDoneInput,
): Promise<ApiResult<null>> {
  const row = {
    done_on: input.doneOn,
    amount_cents: input.amount,
    transaction_id: input.transactionId,
    notes: input.notes,
  }
  if (existingId) return updateById('mei_obligations', existingId, row)
  return run(async () => {
    const { error } = await supabase
      .from('mei_obligations')
      .insert({ workspace_id: workspaceId, kind, reference_on: referenceOn, ...row })
    if (error) return { ok: false, message: saveError(error) }
    return { ok: true, data: null }
  })
}

export const unmarkObligation = (id: string) =>
  updateById('mei_obligations', id, { done_on: null, amount_cents: null, transaction_id: null })

export function createReminder(
  workspaceId: string,
  input: { title: string; dueOn: IsoDate; notes: string | null },
): Promise<ApiResult<null>> {
  return run(async () => {
    const { error } = await supabase.from('mei_obligations').insert({
      workspace_id: workspaceId,
      kind: 'custom',
      title: input.title,
      reference_on: input.dueOn,
      notes: input.notes,
    })
    if (error) return { ok: false, message: saveError(error) }
    return { ok: true, data: null }
  })
}
export const setReminderDone = (id: string, doneOn: IsoDate | null) =>
  updateById('mei_obligations', id, { done_on: doneOn })
export const cancelReminder = (id: string) =>
  updateById('mei_obligations', id, { canceled_at: new Date().toISOString() })

// ---------------------------------------------------------------- parâmetros e faturamento
export function listFiscalParameters(): Promise<ApiResult<FiscalParameter[]>> {
  return run(async () => {
    const { data, error } = await supabase.from('fiscal_parameters').select('*').order('valid_from')
    if (error) return { ok: false, message: LOAD_ERROR }
    return {
      ok: true,
      data: data.map((r) => ({
        key: r.key,
        validFrom: toIsoDate(r.valid_from),
        value: r.value,
        legalBasis: r.legal_basis,
        sourceUrl: r.source_url,
        verifiedOn: toIsoDate(r.verified_on),
        notes: r.notes,
      })),
    }
  }, LOAD_ERROR)
}

export function listRevenueTotals(
  workspaceId: string,
  range: { start: IsoDate; end: IsoDate },
): Promise<ApiResult<RevenueTotalRow[]>> {
  return run(async () => {
    const { data, error } = await supabase.rpc('mei_revenue_totals', {
      p_workspace_id: workspaceId,
      p_from: range.start,
      p_to: range.end,
    })
    if (error) return { ok: false, message: LOAD_ERROR }
    return {
      ok: true,
      data: data.map((r) => ({
        month: toIsoDate(r.month),
        revenueKind: r.revenue_kind,
        withDocument: r.with_document,
        total: toCents(r.total_cents),
        count: r.transaction_count,
      })),
    }
  }, LOAD_ERROR)
}
