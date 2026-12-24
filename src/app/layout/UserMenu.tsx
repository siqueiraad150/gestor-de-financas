import { LogOut } from 'lucide-react'
import { toast } from 'sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { signOut } from '@/features/auth/api'
import { useAuth } from '@/features/auth/useAuth'

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function UserMenu() {
  const auth = useAuth()
  if (auth.status !== 'signedIn') return null

  const email = auth.user.email ?? ''
  const fullName = (auth.user.user_metadata?.full_name as string | undefined)?.trim() || email

  async function handleSignOut() {
    const result = await signOut()
    if (!result.ok) toast.error('Não foi possível sair', { description: result.message })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="hover:bg-muted focus-visible:ring-ring/40 flex items-center gap-2 rounded-lg p-1 text-sm transition-colors duration-(--duration-fast) focus-visible:ring-3 focus-visible:outline-none sm:pr-2.5"
        aria-label={`Conta de ${fullName}`}
      >
        <span
          aria-hidden="true"
          className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-md text-xs font-semibold"
        >
          {initials(fullName)}
        </span>
        <span className="hidden max-w-40 truncate font-medium sm:inline">{fullName}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <p className="text-foreground truncate font-medium">{fullName}</p>
          {fullName !== email && <p className="text-muted-foreground truncate">{email}</p>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleSignOut}>
          <LogOut aria-hidden="true" />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
