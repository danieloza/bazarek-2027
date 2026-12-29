import { useId, useState, type ReactNode } from 'react'
import { percent } from '../../model'
import { checkpoints, months } from '../../simulation'
import './plot.css'
import { tr } from '../../lang'

type Point = readonly [x: number, y: number]
// Krzywa przechodzi przez każdy punkt i nie wystaje ponad szczyty (monotoniczna, Fritsch–Carlson).
export function curve(points: readonly Point[]) {
  const n = points.length - 1
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]))
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0]
    if (i === n) return slope[n - 1]
    return slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])
  })
  return points
    .map(([x, y], i) => {
      if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`
      const [px, py] = points[i - 1]
      const third = (x - px) / 3
      const a = [px + third, py + tangent[i - 1] * third]
      const b = [x - third, y - tangent[i] * third]
      return `C${[...a, ...b, x, y].map((v) => v.toFixed(1)).join(' ')}`
    })
    .join('')
}

export const tone = (value: number) => (value < 0 ? 'var(--pink)' : 'var(--acid)')
// Podziałka co 5, 10, 20 lub 50 punktów, zawsze z linią zera.
export function scale(values: number[], lines = 5) {
  const low = Math.min(0, ...values),
    high = Math.max(0, ...values)
  const step = [2, 5, 10, 20, 50, 100].find((s) => (high - low) / s <= lines) ?? 200
  const min = Math.floor(low / step) * step,
    max = Math.max(min + step, Math.ceil(high / step) * step)
  return { min, max, ticks: Array.from({ length: 1 + (max - min) / step }, (_, i) => max - i * step) }
}

const W = 1200,
  H = 400
const end = checkpoints.length - 1
export type Line = { series: number[]; name: string; color?: string; dashed?: boolean }

// Pierwsza linia jest główna: ma wypełnienie, poświatę i kolor zmieniany na poziomie zera.
// Wyznacza też ostatni miesiąc z wynikami. W trakcie sezonu oś i tak obejmuje cały rok.
export function Plot({
  lines: all,
  label,
  cursor,
  seek,
  children,
}: {
  lines: Line[]
  label: string
  cursor: number
  seek: (month: number) => void
  children?: ReactNode
}) {
  const id = useId()
  const [inspecting, inspect] = useState(false)
  const now = all[0].series.length - 1
  const lines = all.map((l) => ({ ...l, series: l.series.slice(0, now + 1) }))
  // Na starcie wszystkie linie są jednym punktem, więc zero stoi pośrodku z miejscem w obie strony.
  const { min, max, ticks } = scale(now ? lines.flatMap((l) => l.series) : [-10, 10])
  const y = (v: number) => ((max - v) / (max - min)) * 100
  const path = (series: number[]) => curve(series.map((v, i) => [(i * W) / end, (y(v) * H) / 100]))
  const zero = y(0) / 100
  const [main] = lines
  const left = (cursor / end) * 100
  return (
    <div className="plot">
      <div className="plot-area">
        {ticks.map((v) => (
          <div key={v} className={'plot-grid' + (v ? '' : ' zero')} style={{ top: y(v) + '%' }}>
            <span>{v}%</span>
          </div>
        ))}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={id + 'line'} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
              <stop offset={zero} stopColor="var(--acid)" />
              <stop offset={zero} stopColor="var(--pink)" />
            </linearGradient>
            <linearGradient id={id + 'area'} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
              <stop stopColor="var(--acid)" stopOpacity=".34" />
              <stop offset={zero} stopColor="var(--acid)" stopOpacity=".02" />
              <stop offset={zero} stopColor="var(--pink)" stopOpacity=".02" />
              <stop offset="1" stopColor="var(--pink)" stopOpacity=".34" />
            </linearGradient>
          </defs>
          <path
            d={`${path(main.series)}L${(now * W) / end} ${zero * H}H0Z`}
            fill={`url(#${id}area)`}
            className="plot-fill"
          />
          {lines.slice(1).map((l) => (
            <path
              key={l.name}
              d={path(l.series)}
              stroke={l.color}
              strokeWidth="2"
              strokeDasharray={l.dashed ? '2 7' : undefined}
            />
          ))}
          {[9, 2.6].map((width) => (
            <path
              key={width}
              d={path(main.series)}
              stroke={`url(#${id}line)`}
              strokeWidth={width}
              opacity={width > 5 ? 0.16 : 1}
            />
          ))}
        </svg>
        <div className={'plot-cursor' + (inspecting ? ' on' : '')} style={{ left: left + '%' }}>
          {lines.map((l, i) => (
            <i
              key={l.name}
              className={i ? '' : 'main'}
              style={{ top: y(l.series[cursor]) + '%', color: l.color ?? tone(l.series[cursor]) }}
            />
          ))}
          <div className={'plot-tip' + (cursor > end / 2 ? ' flip' : '')} aria-hidden="true">
            <small>{cursor ? checkpoints[cursor] : tr('Start')}</small>
            {lines.map((l) => (
              <span key={l.name}>
                <i style={{ background: l.color ?? tone(l.series[cursor]) }} />
                <em>{l.name}</em> <b>{percent(l.series[cursor])}</b>
              </span>
            ))}
          </div>
        </div>
        <input
          type="range"
          min="0"
          max={end}
          value={cursor}
          aria-label={label}
          aria-valuetext={checkpoints[cursor]}
          onChange={(e) => seek(Math.min(now, +e.target.value))}
          onFocus={() => inspect(true)}
          onBlur={() => inspect(false)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect()
            inspect(true)
            seek(Math.max(0, Math.min(now, Math.round(((e.clientX - box.left) * end) / box.width))))
          }}
          onPointerLeave={() => {
            inspect(false)
            seek(now)
          }}
        />
      </div>
      {children}
      <div className="plot-months" aria-hidden="true">
        {[tr('Start'), ...months].map((m, i) => (
          <span
            key={m}
            className={i === cursor ? 'on' : i > now ? 'later' : ''}
            style={{ left: (i / end) * 100 + '%' }}
          >
            {i ? m.slice(0, 3) : m}
          </span>
        ))}
      </div>
    </div>
  )
}

export function Spark({ series }: { series: number[] }) {
  const id = useId()
  const low = Math.min(...series),
    high = Math.max(...series)
  const d = curve(
    series.map((v, i) => [(i * 100) / (series.length - 1), 3 + ((high - v) * 26) / (high - low || 1)]),
  )
  return (
    <svg
      className="spark"
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ color: tone(series[series.length - 1]) }}
    >
      <linearGradient id={id} x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".3" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient>
      <path d={d + 'V32H0Z'} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
