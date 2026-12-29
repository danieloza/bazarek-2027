import { useEffect, useState } from 'react'
import type { Look } from './look'
import { boardOf, type Shape } from './shapes'
import { tr } from '../lang'

type Gone = { shapes: Shape[] } & Pick<Look, 'studies' | 'strategy'>

// Reset wykresu niczego nie kasuje. Pasek mówi, co na nim zostało, i pozwala to usunąć, a potem cofnąć.
export function Leftovers({
  asset,
  look,
  change,
  close,
}: {
  asset: string
  look: Look
  change: (part: Partial<Look>) => void
  close: () => void
}) {
  const board = boardOf(asset),
    { studies, strategy } = look
  const [gone, setGone] = useState<Gone>()
  // Pasek znika sam, a po każdym kliknięciu liczy od nowa.
  useEffect(() => {
    const timer = setTimeout(close, 8000)
    return () => clearTimeout(timer)
  }, [gone])
  const shapes = board.view(),
    names = [shapes.length && tr('rysunki'), (studies.length || strategy) && tr('wskaźniki')].filter(Boolean)
  if (!gone && !names.length) return
  return (
    <div className="desk-guide desk-left">
      <p role="status">
        {gone ? tr('Rysunki i wskaźniki usunięte.') : tr`Na wykresie zostały ${names.join(tr(' i '))}.`}
      </p>
      <button
        type="button"
        onClick={() => {
          if (gone) {
            board.set([...gone.shapes, ...shapes])
            change({ studies: gone.studies, strategy: gone.strategy })
            close()
          } else {
            setGone({ shapes, studies, strategy })
            board.set([])
            change({ studies: [], strategy: '' })
          }
        }}
      >
        {gone ? tr('Cofnij') : tr('Usuń je')}
      </button>
    </div>
  )
}
