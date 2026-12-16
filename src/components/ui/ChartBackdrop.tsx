import { useMemo } from 'react'
import { curve } from './plot'
import './chart-backdrop.css'

// Tło z wykresami: świece i dwie linie notowań suną powoli w lewo, jak kurs na żywo.
// Każdy przebieg kończy się tam, gdzie zaczął, więc dwie kopie obok siebie zapętlają się bez szwu.
const W = 1200
const H = 400

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function loop(next: () => number, count: number, low: number, high: number) {
  const walk = [0]
  for (let i = 1; i <= count; i++) walk.push(walk[i - 1] + (next() - 0.47) * 2)
  const drift = walk[count] / count
  const flat = walk.map((v, i) => v - drift * i)
  const min = Math.min(...flat),
    max = Math.max(...flat)
  return flat.map((v) => high - ((v - min) / (max - min || 1)) * (high - low))
}
function line(next: () => number, low: number, high: number) {
  const ys = loop(next, 24, low, high)
  const points = [0, W].flatMap((shift) =>
    ys.slice(shift ? 1 : 0).map((y, i) => [shift + ((i + (shift ? 1 : 0)) * W) / 24, y] as [number, number]),
  )
  const d = curve(points)
  return { d, area: `${d}L${2 * W} ${H}L0 ${H}Z` }
}

export function ChartBackdrop({ seed = 7, className = '' }: { seed?: number; className?: string }) {
  const { lines, candles } = useMemo(() => {
    const next = random(seed)
    const closes = loop(next, 24, 150, 330)
    const candles = closes.slice(1).map((close, i) => {
      const open = closes[i]
      const wick = 8 + next() * 26
      return {
        x: 25 + i * 50,
        top: Math.min(open, close),
        bottom: Math.max(open, close),
        wick,
        up: close < open,
      }
    })
    return { lines: [line(next, 60, 250), line(next, 120, 300)], candles }
  }, [seed])
  return (
    <svg
      className={'chart-backdrop ' + className}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <g className="cb-grid">
        {[80, 160, 240, 320].map((y) => (
          <line key={y} x1="0" x2={W} y1={y} y2={y} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
      <g className="cb-slide cb-candles">
        {[0, W].map((shift) =>
          candles.map(({ x, top, bottom, wick, up }, i) => (
            <g key={shift + '-' + i} className={up ? 'up' : 'down'} transform={`translate(${shift + x} 0)`}>
              <line y1={top - wick} y2={bottom + wick * 0.6} vectorEffect="non-scaling-stroke" />
              <rect x="-8" y={top} width="16" height={Math.max(4, bottom - top)} rx="3" />
            </g>
          )),
        )}
      </g>
      {lines.map(({ d, area }, i) => (
        <g key={i} className={'cb-slide cb-line cb-line-' + i}>
          <path className="cb-area" d={area} />
          <path className="cb-glow" d={d} vectorEffect="non-scaling-stroke" pathLength={1} />
          <path className="cb-stroke" d={d} vectorEffect="non-scaling-stroke" pathLength={1} />
        </g>
      ))}
    </svg>
  )
}
