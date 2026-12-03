import * as React from 'react'
import { cn } from 'cn'
import { Check, Minus } from 'lucide-react'
import { Checkbox as CheckboxPrimitive } from 'radix-ui'

// Checkbox do app (AGENTS.md: sem controle nativo). Marcado = borda e traço claros, sem preenchimento.
function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>): React.JSX.Element {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        'peer flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-border text-foreground outline-none transition-colors',
        'hover:border-foreground/60 focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=checked]:border-foreground data-[state=indeterminate]:border-foreground',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="animate-in zoom-in-75 fade-in-0 duration-100">
        {props.checked === 'indeterminate' ? <Minus className="size-3" strokeWidth={2.5} /> : <Check className="size-3" strokeWidth={2.5} />}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
