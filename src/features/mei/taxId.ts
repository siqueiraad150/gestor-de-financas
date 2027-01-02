/** CPF/CNPJ: mesma regra de dígitos verificadores do banco (private.valid_cpf / valid_cnpj). */
export const digitsOnly = (v: string) => v.replace(/\D/g, '')

export function isValidCpf(value: string): boolean {
  const d = digitsOnly(value)
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false
  const n = [...d].map(Number)
  const check = (len: number) => {
    let s = 0
    for (let i = 0; i < len; i++) s += n[i] * (len + 1 - i)
    const r = (s * 10) % 11
    return r === 10 ? 0 : r
  }
  return check(9) === n[9] && check(10) === n[10]
}

export function isValidCnpj(value: string): boolean {
  const d = digitsOnly(value)
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false
  const n = [...d].map(Number)
  const check = (weights: number[]) => {
    const s = weights.reduce((acc, w, i) => acc + n[i] * w, 0)
    const r = s % 11
    return r < 2 ? 0 : 11 - r
  }
  return (
    check([5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === n[12] &&
    check([6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === n[13]
  )
}

/** 52998224725 → 529.982.247-25; 11222333000181 → 11.222.333/0001-81. */
export function formatTaxId(value: string | null): string {
  if (!value) return ''
  const d = digitsOnly(value)
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return value
}
