import * as React from 'react'
import { cn } from 'cn'
import { Switch as SwitchPrimitive } from 'radix-ui'

/** Interruptor acessível (Radix): role="switch", Espaço alterna, foco visível. Usa a cor do ambiente. */
function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'peer group/switch focus-visible:ring-ring/40 data-checked:bg-workspace data-unchecked:bg-navy-200 relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border border-transparent transition-[background-color,box-shadow] duration-(--duration-fast) outline-none after:absolute after:-inset-x-2 after:-inset-y-2 focus-visible:ring-3 data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-5 rounded-full bg-white shadow-sm transition-transform duration-(--duration-fast) ease-(--ease-out-quick) data-checked:translate-x-4 data-unchecked:translate-x-0.5"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
