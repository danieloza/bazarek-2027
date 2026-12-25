import { Minus, Plus } from 'lucide-react'

// Wartość z minusem i plusem.
export function Step({
  name,
  text,
  less,
  more,
}: {
  name: string
  text: string
  less?: () => void
  more?: () => void
}) {
  return (
    <div className="desk-step" role="group" aria-label={name}>
      <button type="button" aria-label={name + ': mniej'} disabled={!less} onClick={less}>
        <Minus />
      </button>
      <output>{text}</output>
      <button type="button" aria-label={name + ': więcej'} disabled={!more} onClick={more}>
        <Plus />
      </button>
    </div>
  )
}
