import * as React from 'react'
import './liquid-glass.css'

type Variant = 'clear' | 'frosted'

// Szklana tafla: rozmywa to, co pod spodem, i ma jasną krawędź. Kolory są w liquid-glass.css.
export function LiquidGlass({
  className = '',
  variant = 'clear',
  ...props
}: React.ComponentProps<'div'> & { variant?: Variant }) {
  return <div data-slot="liquid-glass" className={`liquid-glass ${variant} ${className}`} {...props} />
}
