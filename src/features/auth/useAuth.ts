import { useContext } from 'react'
import { AuthContext, type AuthState } from '@/features/auth/authContext'

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth precisa estar dentro de <AuthProvider>.')
  return value
}
