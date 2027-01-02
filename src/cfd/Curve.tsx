import { dollars } from './format'
import { START } from './ledger'
import type { Point } from './summary'
import './journal.css'
import { tr } from '../lang'

const [W, H] = [320, 120]
// Stan rachunku po każdym zamknięciu. Linia przerywana to pieniądze na start.
export function Curve({ curve }: { curve: Point[] }) {
  const values = curve.map(({ value }) => value),
    high = Math.max(START, ...values),
    low = Math.min(START, ...values),
    gap = Math.max(high - low, START * 0.004)
  // Kolejne zamknięcia stoją w równych odstępach. Według czasu seria szybkich ruchów zlałaby się w jedną kreskę.
  const x = (i: number) => (i / Math.max(1, curve.length - 1)) * W,
    y = (value: number) => 6 + (1 - (value - low) / gap) * (H - 12)
  const line = curve
    .map(({ value }, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(value).toFixed(1)}`)
    .join('')
  return (
    <figure className="desk-curve">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <path className="area" d={`${line}V${H}H0Z`} />
        <path className="start" d={`M0 ${y(START)}H${W}`} />
        <path className="line" d={line} />
      </svg>
      <figcaption>
        <span>{tr`najwyżej ${dollars(high)}`}</span>
        <span>{tr`najniżej ${dollars(low)}`}</span>
      </figcaption>
    </figure>
  )
}
