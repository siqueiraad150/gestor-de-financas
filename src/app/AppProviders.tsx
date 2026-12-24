import type { ReactNode } from 'react'
import { MotionConfig } from 'motion/react'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/features/auth/AuthProvider'

/** Provedores globais compartilhados entre a aplicação e os testes. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    // reducedMotion="user": desliga animações de posição/layout para quem pede menos movimento.
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <TooltipProvider delayDuration={300}>
          {children}
          <Toaster position="bottom-right" closeButton />
        </TooltipProvider>
      </AuthProvider>
    </MotionConfig>
  )
}
