import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { geoDistance, geoEqualEarth, geoGraticule, geoOrthographic, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import world from 'world-atlas/countries-110m.json'
import { LocateFixed, Minus, Plus } from 'lucide-react'
import type { atlasCountries } from '../../atlas'
import { locations } from '../../marketLocations'
import { countryName, Flag } from '../../countries'
import { useReducedMotion } from './motion'
import { percent } from '../../model'
import { locale, tr } from '../../lang'

type Countries = ReturnType<typeof atlasCountries>
type Point = [number, number]
const data = world as unknown as Topology<{ countries: GeometryCollection }>
const countries = feature(data, data.objects.countries).features
const grid = geoGraticule().step([15, 15])()
// Natural Earth uses ISO numeric, while the exchange directory uses ISO alpha-2.
// Small islands missing from the 110m geometry still have independent exchange pins.
const ids: Record<number, string> = {
  616: 'PL',
  840: 'US',
  528: 'NL',
  276: 'DE',
  250: 'FR',
  380: 'IT',
  756: 'CH',
  208: 'DK',
  752: 'SE',
  578: 'NO',
  826: 'GB',
  724: 'ES',
  392: 'JP',
  410: 'KR',
  344: 'HK',
  158: 'TW',
  156: 'CN',
  124: 'CA',
  36: 'AU',
  356: 'IN',
  76: 'BR',
  682: 'SA',
  203: 'CZ',
  348: 'HU',
  40: 'AT',
  702: 'SG',
  246: 'FI',
  710: 'ZA',
  764: 'TH',
  56: 'BE',
  300: 'GR',
  360: 'ID',
  484: 'MX',
  792: 'TR',
  620: 'PT',
  376: 'IL',
  372: 'IE',
  458: 'MY',
  554: 'NZ',
  440: 'LT',
  352: 'IS',
  233: 'EE',
  428: 'LV',
}
const coords = (code: string): Point => [locations[code][3], locations[code][2]]
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(x, hi))
const home = { x: -25, y: 40, zoom: 1 }
type Camera = typeof home
const value = (item: Countries[number], results: boolean) =>
  results ? (item.result === null ? '—' : percent(item.result)) : item.count.toLocaleString(locale())
const tone = (item: Countries[number], results: boolean) =>
  !item.count
    ? '#c1bbdd'
    : !results || (item.result ?? 0) > 0
      ? '#d0ff63'
      : (item.result ?? 0) < 0
        ? '#ffa1d6'
        : '#a8dcff'

export function AtlasMap({
  markets,
  selected,
  pick,
  results,
}: {
  markets: Countries
  selected: string
  pick: (code: string) => void
  results: boolean
}) {
  const area = useRef<HTMLDivElement>(null)
  const [size, resize] = useState({ w: 800, h: 540 })
  const [flat, flatten] = useState(false)
  const [cam, move] = useState(home)
  const reduced = useReducedMotion()
  const camera = useRef(cam)
  camera.current = cam
  const flight = useRef(0)
  const [hover, hoverOn] = useState('')
  const drag = useRef<{ start: Camera; x: number; y: number; id: number; moved: boolean } | null>(null)
  const pending = useRef(0)
  const pressed = useRef('')
  const { w, h } = size
  const small = w < 620
  useLayoutEffect(() => {
    const el = area.current!
    const observer = new ResizeObserver(() => {
      if (el.clientWidth && el.clientHeight) resize({ w: el.clientWidth, h: el.clientHeight })
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(pending.current)
    }
  }, [])
  useLayoutEffect(() => {
    const from = camera.current
    const [x, y] = selected && locations[selected] ? coords(selected) : [home.x, home.y]
    const to = selected ? { x, y, zoom: flat ? 2.3 : 1.55 } : home
    hoverOn('')
    if (reduced || flat || from === to) return move(to)
    const dx = x - from.x - 360 * Math.round((x - from.x) / 360)
    const start = performance.now()
    const frame = (now: number) => {
      const t = clamp((now - start) / 650, 0, 1)
      const k = t * t * (3 - 2 * t)
      if (t >= 1) {
        move(to)
        return
      }
      move({ x: from.x + dx * k, y: from.y + (y - from.y) * k, zoom: from.zoom + (to.zoom - from.zoom) * k })
      flight.current = requestAnimationFrame(frame)
    }
    flight.current = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(flight.current)
  }, [selected, flat, reduced])

  const { project, land, sphere, lines, radius } = useMemo(() => {
    const radius = Math.min(w * 0.465, h * 0.455) * cam.zoom
    const project = flat
      ? geoEqualEarth().fitExtent(
          [
            [10, 10],
            [w - 10, h - 10],
          ],
          { type: 'Sphere' },
        )
      : geoOrthographic()
          .scale(radius)
          .translate([w / 2, h / 2])
          .rotate([-cam.x, -cam.y])
    if (flat) {
      project.scale(project.scale() * cam.zoom)
      if (cam.zoom > 1) project.center([cam.x, cam.y])
    }
    const path = geoPath(project)
    const land = countries.map((f, i) => ({ id: i, code: ids[Number(f.id)], d: path(f) })).filter((f) => f.d)
    return { project, land, sphere: path({ type: 'Sphere' })!, lines: path(grid)!, radius }
  }, [w, h, flat, cam])
  const index = new Map(markets.map((item) => [item.code, item]))
  const pins = markets.flatMap((item) => {
    if (!locations[item.code]) return []
    const ll = coords(item.code)
    if (!flat && geoDistance(ll, [cam.x, cam.y]) > 1.55) return []
    const [x, y] = project(ll)!
    return x < 0 || y < 0 || x > w || y > h ? [] : [{ ...item, x, y }]
  })
  // Separate labels around the dense group of European exchanges, even on a phone.
  const labelW = small ? (results ? 114 : 98) : results ? 166 : 144,
    labelH = small ? 31 : 38
  const labels: { x: number; y: number; pin: (typeof pins)[number] }[] = []
  const highlight = hover || selected
  for (const pin of [...pins].sort((a, b) => Number(b.code === highlight) - Number(a.code === highlight))) {
    if (pin.code !== highlight && (!pin.count || labels.length >= 4 || selected)) continue
    const right = pin.x > w / 2
    const dx = right ? 1 : -1
    const dy = pin.code === 'DE' ? 1 : -1
    const gap = small ? 14 : 38
    const choices = [
      [dx, dy],
      [dx, -dy],
      [0, -dy],
      [0, dy],
      [-dx, dy],
      [-dx, -dy],
      [dx, 2 * dy],
      [dx, -2 * dy],
      [0, 2],
      [0, -2],
      [-dx, -2],
      [-dx, 2],
      [dx, 3],
      [dx, -3],
      [0, -3],
      [-dx, 3],
    ]
    for (const [a, b] of choices) {
      const x = clamp(pin.x - labelW / 2 + a * (gap + labelW / 2), 8, w - labelW - 8)
      const y = clamp(pin.y - labelH / 2 + b * (gap + labelH / 2), 8, h - labelH - 8)
      if (x < 115 && y < 55) continue
      if (w > 820 && x < 165 && y + labelH > h - 110 && !results) continue
      if (y + labelH > h - (h < 280 ? 50 : 142) && x + labelW > w - (h < 280 ? 135 : 70)) continue
      if (labels.some((l) => Math.abs(l.x - x) < labelW + 5 && Math.abs(l.y - y) < labelH + 5)) continue
      if (
        pins.some(
          (p) =>
            (p.count || (flat && h > 350)) &&
            p.x > x - 6 &&
            p.x < x + labelW + 6 &&
            p.y > y - 8 &&
            p.y < y + labelH + 8,
        )
      )
        continue
      labels.push({ pin, x, y })
      break
    }
  }

  function pan(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    d.moved = true
    const k = flat ? 360 / (w * cam.zoom) : 58 / radius
    const limit = flat ? 180 * (1 - 1 / cam.zoom) : Infinity
    const next = {
      x: clamp(d.start.x - dx * k, -limit, limit),
      y: clamp(d.start.y + dy * k, -85, 85),
      zoom: d.start.zoom,
    }
    cancelAnimationFrame(pending.current)
    pending.current = requestAnimationFrame(() => move(next))
  }
  function zoom(factor: number) {
    cancelAnimationFrame(flight.current)
    move((old) => {
      const zoom = clamp(old.zoom * factor, 1, 6)
      return flat && old.zoom === 1 ? { x: 0, y: 0, zoom } : { ...old, zoom }
    })
  }
  const hub = pins.find((p) => p.code === 'PL' && p.count)
  return (
    <div ref={area} className="atlas-map">
      <svg
        className="atlas-world"
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={tr('Mapa krajów notowania. Wybierz kraj na mapie lub z listy.')}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return
          cancelAnimationFrame(flight.current)
          pressed.current = (e.target as Element).getAttribute('data-code') || ''
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: cam, moved: false }
          hoverOn('')
        }}
        onPointerMove={pan}
        onPointerUp={(e) => {
          const d = drag.current
          if (!d || d.id !== e.pointerId) return
          drag.current = null
          if (d.moved) pressed.current = ''
        }}
        // Otwieramy listę dopiero przy kliknięciu. Na telefonie po pointerup przychodzi
        // jeszcze click, który mógłby trafić w spółkę na właśnie wysuniętej liście.
        onClick={() => {
          const code = pressed.current
          pressed.current = ''
          if (index.has(code)) pick(code)
        }}
        onPointerCancel={() => (drag.current = null)}
        onPointerLeave={(e) => {
          if (!(e.relatedTarget instanceof Element && e.relatedTarget.closest('.atlas-tag'))) hoverOn('')
        }}
        onPointerOver={(e) => {
          if (!drag.current && e.pointerType === 'mouse')
            hoverOn((e.target as Element).getAttribute('data-code') || '')
        }}
      >
        <defs>
          <radialGradient id="ocean" cx=".35" cy=".35" r=".7">
            <stop stopColor="#383566" />
            <stop offset=".65" stopColor="#171632" />
            <stop offset=".89" stopColor="#222046" />
            <stop offset="1" stopColor="#776dd3" />
          </radialGradient>
          <radialGradient id="haze">
            <stop stopColor="#9b7aff" stopOpacity=".1" />
            <stop offset=".78" stopColor="#8d7aff" stopOpacity=".38" />
            <stop offset="1" stopColor="#735aff" stopOpacity="0" />
          </radialGradient>
          <pattern id="landdots" width="4" height="4" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r=".85" fill="#efe9ff" opacity=".56" />
          </pattern>
        </defs>
        {!flat && <circle cx={w / 2} cy={h / 2} r={radius * 1.25} fill="url(#haze)" />}
        <path
          d={sphere}
          fill={flat ? '#19182c' : 'url(#ocean)'}
          stroke="#b4a9ff"
          strokeOpacity={flat ? 0.15 : 0.85}
          strokeWidth="1.5"
        />
        <path d={lines} fill="none" stroke="#cbc4ff" strokeOpacity=".17" strokeWidth=".7" />
        {land.map(({ id, code, d }) => {
          const item = index.get(code)
          return (
            <path
              key={id}
              d={d!}
              data-code={item?.code}
              fill={
                item
                  ? code === highlight
                    ? '#f8f6ff'
                    : item.count
                      ? tone(item, results)
                      : '#ab9aff'
                  : '#8076b9'
              }
              fillOpacity={item ? (code === highlight ? 0.9 : item.count ? 0.77 : 0.58) : 0.35}
              stroke="#dfdaff"
              strokeOpacity=".46"
              strokeWidth=".6"
            />
          )
        })}
        <path
          d={land.map((f) => f.d).join('')}
          pointerEvents="none"
          fill="url(#landdots)"
          fillRule="nonzero"
        />
        {hub &&
          !selected &&
          pins
            .filter((p) => p.count && Math.abs(hub.x - p.x) > 65)
            .map((p) => {
              const d = `M${hub.x},${hub.y} Q${(hub.x + p.x) / 2},${Math.min(h * 0.89, Math.max(p.y, hub.y) + Math.abs(hub.x - p.x) * 0.5)} ${p.x},${p.y}`
              return (
                <g key={p.code} fill="none" stroke="#e2ff9f" pointerEvents="none">
                  <path d={d} strokeOpacity=".78" strokeDasharray="3 3" />
                  <path
                    className="atlas-trail"
                    pathLength="100"
                    d={d}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray="6 94"
                  />
                </g>
              )
            })}
        {labels.map(({ pin, x, y }) => (
          <path
            key={pin.code}
            d={`M${pin.x},${pin.y} L${x + labelW / 2},${y + labelH / 2}`}
            stroke="white"
            opacity=".65"
            pointerEvents="none"
          />
        ))}
        {[...pins].reverse().map((p) => {
          const hot = p.code === highlight || p.count > 0
          const r = hot ? (small ? 4 : 5) : 2.5
          return (
            <g key={p.code} transform={`translate(${p.x},${p.y})`}>
              {hot && (
                <circle
                  className="atlas-pulse"
                  r={r + 2}
                  fill="none"
                  stroke={tone(p, results)}
                  pointerEvents="none"
                />
              )}
              <circle
                r={r}
                fill={tone(p, results)}
                stroke="#18162c"
                strokeWidth={hot ? 2 : 1}
                pointerEvents="none"
              />
              <circle data-code={p.code} r={flat || small ? 4 : 6} fill="transparent">
                <title>{countryName(p.code)}</title>
              </circle>
            </g>
          )
        })}
      </svg>
      {labels.map(({ pin, x, y }) => (
        <button
          type="button"
          aria-label={countryName(pin.code) + ' · ' + value(pin, results)}
          className="atlas-tag"
          key={pin.code}
          style={{ left: x, top: y, width: labelW, height: labelH }}
          onPointerLeave={() => hoverOn('')}
          onClick={() => pick(pin.code)}
        >
          <Flag code={pin.code} />
          <span>{small ? pin.code : pin.code === 'US' ? 'USA' : countryName(pin.code)}</span>{' '}
          <b style={{ color: tone(pin, results) }}>{value(pin, results)}</b>
        </button>
      ))}
      <div className="atlas-projection">
        {[false, true].map((f) => (
          <button type="button" key={String(f)} aria-pressed={flat === f} onClick={() => flatten(f)}>
            {f ? '2D' : '3D'}
          </button>
        ))}
      </div>
      <div className="atlas-zoom">
        <button type="button" aria-label={tr('Przybliż')} disabled={cam.zoom >= 6} onClick={() => zoom(1.45)}>
          <Plus size={18} />
        </button>
        <button
          type="button"
          aria-label={tr('Oddal')}
          disabled={cam.zoom <= 1}
          onClick={() => zoom(1 / 1.45)}
        >
          <Minus size={18} />
        </button>
        <button
          type="button"
          aria-label={tr('Pokaż cały świat')}
          onClick={() => {
            cancelAnimationFrame(flight.current)
            move(home)
            pick('')
          }}
        >
          <LocateFixed size={18} />
        </button>
      </div>
    </div>
  )
}
