import * as React from 'react'
import { cn } from 'cn'
import { Tooltip as TooltipPrimitive } from 'radix-ui'

// Tooltip do app (AGENTS.md: nada de `title=` nativo). Vidro escuro, entra com fade + leve zoom.
function TooltipProvider({ delayDuration = 450, ...props }: React.ComponentProps<typeof TooltipPrimitive.Provider>): React.JSX.Element {
  return <TooltipPrimitive.Provider delayDuration={delayDuration} skipDelayDuration={250} {...props} />
}

function TooltipContent({
  className,
  sideOffset = 6,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>): React.JSX.Element {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn(
          'z-50 flex max-w-80 items-center gap-2 rounded-md border border-white/10 bg-zinc-900/85 px-2 py-1 text-xs leading-snug text-zinc-100 shadow-lg shadow-black/40 backdrop-blur-md',
          'origin-(--radix-tooltip-content-transform-origin) animate-in fade-in-0 zoom-in-95 duration-150',
          'data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1',
          'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95',
          className
        )}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

// Uso: <Tip label="Trancar cofre" kbd="⌘L"><button …/></Tip>. O filho recebe aria-label se não tiver.
function Tip({
  label,
  kbd,
  side = 'bottom',
  mono,
  children
}: {
  label: React.ReactNode
  kbd?: string
  side?: React.ComponentProps<typeof TooltipPrimitive.Content>['side']
  mono?: boolean
  children: React.ReactElement
}): React.JSX.Element {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipContent side={side}>
        <span className={cn('break-all', mono && 'font-mono text-[11px]')}>{label}</span>
        {kbd && <kbd className="font-mono text-[10px] text-zinc-400">{kbd}</kbd>}
      </TooltipContent>
    </TooltipPrimitive.Root>
  )
}

export { Tip, TooltipContent, TooltipProvider }
