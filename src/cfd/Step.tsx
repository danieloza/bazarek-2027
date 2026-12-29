import type { ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { tr } from '../lang'

// Wartość z minusem i plusem. children wstawia w jej miejsce pole do wpisywania.
export function Step({
  name,
  text,
  less,
  more,
  children,
}: {
  name: string
  text?: string
  less?: () => void
  more?: () => void
  children?: ReactNode
}) {
  return (
    <div className="desk-step" role="group" aria-label={name}>
      <button type="button" aria-label={tr`${name}: mniej`} disabled={!less} onClick={less}>
        <Minus />
      </button>
      {children ?? <output>{text}</output>}
      <button type="button" aria-label={tr`${name}: więcej`} disabled={!more} onClick={more}>
        <Plus />
      </button>
    </div>
  )
}
