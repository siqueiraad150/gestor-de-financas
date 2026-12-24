/**
 * Lembra o último ambiente aberto por usuário (apenas preferência de navegação, não autorização:
 * o acesso real é sempre validado pelo RLS).
 */
const key = (userId: string) => `gf:last-workspace:${userId}`

export function getLastWorkspaceId(userId: string): string | null {
  try {
    return localStorage.getItem(key(userId))
  } catch {
    return null
  }
}

export function setLastWorkspaceId(userId: string, workspaceId: string): void {
  try {
    localStorage.setItem(key(userId), workspaceId)
  } catch {
    // Armazenamento indisponível (modo privado, cota): ignorar.
  }
}
