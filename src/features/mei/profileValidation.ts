import { toIsoDate } from '@/lib/finance/dates'
import { digitsOnly, isValidCnpj } from '@/features/mei/taxId'
import type { BusinessProfile } from '@/features/mei/types'

export interface Values {
  legalName: string
  tradeName: string
  cnpj: string
  openedOn: string
  activity: string
  doesCommerce: boolean
  doesIndustry: boolean
  doesServices: boolean
  city: string
  state: string
  hasEmployee: boolean
}
export type Errors = Partial<Record<'cnpj' | 'openedOn' | 'state', string>>

/** Regras do formulário do perfil (campos opcionais; o que vier precisa ser válido). */
export function validateProfile(
  v: Values,
): { ok: true; data: BusinessProfile } | { ok: false; errors: Errors } {
  const errors: Errors = {}
  const cnpj = digitsOnly(v.cnpj)
  if (cnpj && !isValidCnpj(cnpj)) errors.cnpj = 'CNPJ inválido. Confira os números.'
  if (v.openedOn && !/^\d{4}-\d{2}-\d{2}$/.test(v.openedOn)) errors.openedOn = 'Data inválida.'
  const uf = v.state.trim().toUpperCase()
  if (uf && !/^[A-Z]{2}$/.test(uf)) errors.state = 'Use a sigla com 2 letras (ex.: SP).'
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  const opt = (s: string) => s.trim() || null
  return {
    ok: true,
    data: {
      legalName: opt(v.legalName),
      tradeName: opt(v.tradeName),
      cnpj: cnpj || null,
      openedOn: v.openedOn ? toIsoDate(v.openedOn) : null,
      activity: opt(v.activity),
      doesCommerce: v.doesCommerce,
      doesIndustry: v.doesIndustry,
      doesServices: v.doesServices,
      city: opt(v.city),
      state: uf || null,
      hasEmployee: v.hasEmployee,
    },
  }
}
