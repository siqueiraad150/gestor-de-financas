import type { Cents } from '@/lib/finance/money'
import type { IsoDate } from '@/lib/finance/dates'
import type { Enums, Tables } from '@/lib/supabase/database.types'
import type { RevenueKind } from '@/features/transactions/types'

export type ClientKind = Enums<'client_kind'>
export type FiscalNoteKind = Enums<'fiscal_note_kind'>
export type ObligationKind = Enums<'obligation_kind'>
export type ClientRow = Tables<'clients'>
export type BusinessProfileRow = Tables<'business_profiles'>
export type FiscalNoteRow = Tables<'fiscal_notes'>
export type ObligationRow = Tables<'mei_obligations'>
export type FiscalParameterRow = Tables<'fiscal_parameters'>

export interface Client {
  id: string
  kind: ClientKind
  name: string
  /** Só dígitos (CPF 11 ou CNPJ 14). */
  document: string | null
  email: string | null
  phone: string | null
  notes: string | null
  archived: boolean
}
export type ClientInput = Omit<Client, 'id' | 'archived'>

export interface BusinessProfile {
  legalName: string | null
  tradeName: string | null
  cnpj: string | null
  openedOn: IsoDate | null
  activity: string | null
  doesCommerce: boolean
  doesIndustry: boolean
  doesServices: boolean
  city: string | null
  state: string | null
  hasEmployee: boolean
}

export interface FiscalNote {
  id: string
  kind: FiscalNoteKind
  number: string
  series: string | null
  issuedOn: IsoDate
  clientId: string | null
  amount: Cents
  revenueKind: RevenueKind | null
  description: string | null
  verificationCode: string | null
  canceled: boolean
  cancelReason: string | null
  transactionId: string | null
  documentId: string | null
  notes: string | null
}
export type FiscalNoteInput = Omit<FiscalNote, 'id' | 'canceled' | 'cancelReason'>

export interface Obligation {
  id: string
  kind: ObligationKind
  referenceOn: IsoDate
  title: string | null
  dueOn: IsoDate
  doneOn: IsoDate | null
  amount: Cents | null
  transactionId: string | null
  notes: string | null
  canceled: boolean
}

/** Parâmetro legal vigente (com fonte). */
export interface FiscalParameter {
  key: string
  validFrom: IsoDate
  value: number
  legalBasis: string
  sourceUrl: string
  verifiedOn: IsoDate
  notes: string | null
}

export interface RevenueTotalRow {
  month: IsoDate
  revenueKind: RevenueKind | null
  withDocument: boolean
  total: Cents
  count: number
}
