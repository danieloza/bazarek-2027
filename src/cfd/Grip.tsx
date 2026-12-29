import { useRef } from 'react'
import { fitLow, usual } from './look'
import { tr } from '../lang'

// Uchwyt między wykresem a dolnymi panelami. Przeciąganie i strzałki zmieniają wysokość wykresu.
export function Grip({ low, change }: { low: number; change: (low: number) => void }) {
  const held = useRef<{ y: number; low: number; unit: number }>(null)
  return (
    <div
      className="desk-grip"
      role="separator"
      aria-orientation="horizontal"
      aria-label={tr('Wysokość wykresu')}
      aria-valuemin={fitLow(0)}
      aria-valuemax={fitLow(Infinity)}
      aria-valuenow={Math.round(low)}
      tabIndex={0}
      onPointerDown={(e) => {
        const below = e.currentTarget.nextElementSibling as HTMLElement,
          unit = parseFloat(getComputedStyle(below).fontSize) / 13
        e.currentTarget.setPointerCapture(e.pointerId)
        held.current = { y: e.clientY, low: below.offsetHeight / unit, unit }
      }}
      onPointerMove={(e) => {
        const from = held.current
        if (from) change(fitLow(from.low + (from.y - e.clientY) / from.unit))
      }}
      onLostPointerCapture={() => {
        held.current = null
      }}
      onDoubleClick={() => change(usual.low)}
      onKeyDown={(e) => {
        const by = { ArrowUp: 20, ArrowDown: -20 }[e.key]
        if (!by) return
        e.preventDefault()
        change(fitLow(low + by))
      }}
    />
  )
}
