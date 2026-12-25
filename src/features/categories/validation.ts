import type { Category, CategoryKind } from '@/features/transactions/types'

export const CATEGORY_NAME_MAX = 60

/**
 * Nome de categoria: obrigatório, até 60 caracteres, sem repetir uma ativa do mesmo tipo
 * (maiúsculas/minúsculas não importam — o banco aplica a mesma regra).
 */
export function validateCategoryName(
  raw: string,
  kind: CategoryKind,
  existing: readonly Category[],
  exceptId?: string,
): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.trim().replace(/\s+/g, ' ')
  if (!name) return { ok: false, error: 'Informe o nome da categoria.' }
  if (name.length > CATEGORY_NAME_MAX) {
    return { ok: false, error: `Use no máximo ${CATEGORY_NAME_MAX} caracteres.` }
  }
  const duplicate = existing.some(
    (c) =>
      c.id !== exceptId &&
      c.kind === kind &&
      !c.archived &&
      c.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'),
  )
  if (duplicate) return { ok: false, error: 'Já existe uma categoria ativa com esse nome.' }
  return { ok: true, name }
}
