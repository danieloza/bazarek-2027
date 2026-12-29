import { ChevronDown } from 'lucide-react'
import './fold.css'
import { tr } from './lang'

// Na telefonie długie listy zaczynają się zwinięte (klasa fold), a ten przycisk je rozwija. Na większym ekranie
// przycisku nie ma i wszystko widać od razu.
export const fold = (open: boolean) => `fold${open ? ' open' : ''}`
export function FoldButton({
  open,
  toggle,
  children,
}: {
  open: boolean
  toggle: (open: boolean) => void
  children: string
}) {
  return (
    <button type="button" className="fold-more" aria-expanded={open} onClick={() => toggle(!open)}>
      {open ? tr('Zwiń') : children} <ChevronDown size={16} />
    </button>
  )
}
