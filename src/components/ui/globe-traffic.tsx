import { useEffect, useRef } from 'react'
import { aboutCompany } from '../../about'
import { isCash, stockId, type Stock } from '../../model'
import { quoteFor } from '../../tradingview'
import { LAND } from './globe-land'
import { MarketQuote } from './MarketQuote'
import './globe.css'

// Visual anchors denote listing markets in the catalogue, never the issuer's headquarters.
type Place = [city: string, country: string, lat: number, lon: number]
const locations: Record<string, Place> = {
  PL: ['Warszawa', 'Polska', 52.23, 21.01],
  US: ['Nowy Jork', 'USA', 40.71, -74.01],
  Cboe: ['Chicago', 'USA', 41.88, -87.63],
  NL: ['Amsterdam', 'Holandia', 52.37, 4.9],
  DE: ['Frankfurt', 'Niemcy', 50.11, 8.68],
  JP: ['Tokio', 'Japonia', 35.68, 139.69],
  Nagoya: ['Nagoja', 'Japonia', 35.18, 136.91],
  Fukuoka: ['Fukuoka', 'Japonia', 33.59, 130.4],
  Sapporo: ['Sapporo', 'Japonia', 43.06, 141.35],
  KR: ['Pusan', 'Korea Południowa', 35.18, 129.08],
  FR: ['Paryż', 'Francja', 48.86, 2.35],
  CA: ['Toronto', 'Kanada', 43.65, -79.38],
  DK: ['Kopenhaga', 'Dania', 55.68, 12.57],
  CN: ['Szanghaj', 'Chiny', 31.23, 121.47],
  GB: ['Londyn', 'Wielka Brytania', 51.51, -0.13],
  HK: ['Hongkong', 'Hongkong', 22.32, 114.17],
  IT: ['Mediolan', 'Włochy', 45.46, 9.19],
  SE: ['Sztokholm', 'Szwecja', 59.33, 18.07],
  CH: ['Zurych', 'Szwajcaria', 47.38, 8.54],
  ZA: ['Johannesburg', 'RPA', -26.2, 28.05],
  ES: ['Madryt', 'Hiszpania', 40.42, -3.7],
  TW: ['Tajpej', 'Tajwan', 25.03, 121.57],
  BE: ['Bruksela', 'Belgia', 50.85, 4.35],
  IN: ['Mumbaj', 'Indie', 19.08, 72.88],
  SG: ['Singapur', 'Singapur', 1.29, 103.82],
  NO: ['Oslo', 'Norwegia', 59.91, 10.75],
  AU: ['Sydney', 'Australia', -33.87, 151.21],
  GR: ['Ateny', 'Grecja', 37.98, 23.73],
  BR: ['São Paulo', 'Brazylia', -23.55, -46.63],
  AT: ['Wiedeń', 'Austria', 48.21, 16.37],
  PT: ['Lizbona', 'Portugalia', 38.72, -9.14],
  CZ: ['Praga', 'Czechy', 50.08, 14.44],
  FI: ['Helsinki', 'Finlandia', 60.17, 24.94],
  HU: ['Budapeszt', 'Węgry', 47.5, 19.04],
  MX: ['Meksyk', 'Meksyk', 19.43, -99.13],
  TR: ['Stambuł', 'Turcja', 41.01, 28.98],
  ID: ['Dżakarta', 'Indonezja', -6.21, 106.85],
  TH: ['Bangkok', 'Tajlandia', 13.76, 100.5],
  MY: ['Kuala Lumpur', 'Malezja', 3.14, 101.69],
  IL: ['Tel Awiw', 'Izrael', 32.09, 34.78],
  NZ: ['Wellington', 'Nowa Zelandia', -41.29, 174.78],
  IE: ['Dublin', 'Irlandia', 53.35, -6.26],
  SA: ['Rijad', 'Arabia Saudyjska', 24.71, 46.68],
  IS: ['Reykjavík', 'Islandia', 64.15, -21.94],
  EE: ['Tallinn', 'Estonia', 59.44, 24.75],
  LV: ['Ryga', 'Łotwa', 56.95, 24.11],
  LT: ['Wilno', 'Litwa', 54.69, 25.28],
  SZSE: ['Shenzhen', 'Chiny', 22.54, 114.06],
}

// Orthographic projection and packed dot map adapted from 21st.dev Globe Traffic.
type V3 = [number, number, number]
const RAD = Math.PI / 180
const TAU = Math.PI * 2
function toV(lat: number, lon: number): V3 {
  const c = Math.cos(lat * RAD)
  return [c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD)]
}
function decodeLand() {
  const bin = atob(LAND)
  const points: V3[] = []
  for (let i = 0; i + 2 < bin.length; i += 3) {
    const v = (bin.charCodeAt(i) << 16) | (bin.charCodeAt(i + 1) << 8) | bin.charCodeAt(i + 2)
    points.push(toV((v >> 12) / 4 - 90, (v & 4095) / 4 - 180))
  }
  return points
}
const land = decodeLand()
const positions = Object.fromEntries(Object.entries(locations).map(([id, p]) => [id, toV(p[2], p[3])]))
function route(a: V3, b: V3) {
  const angle = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])))
  const lift = Math.min(0.23, angle * 0.19)
  return Array.from({ length: 57 }, (_, i): V3 => {
    const t = i / 56
    const k = (1 + lift * Math.sin(t * Math.PI)) / Math.sin(angle)
    const p = k * Math.sin((1 - t) * angle),
      q = k * Math.sin(t * angle)
    return [p * a[0] + q * b[0], p * a[1] + q * b[1], p * a[2] + q * b[2]]
  })
}

// stock: wybrana spółka albo puste pole. Opis zastępuje wtedy samą nazwę miasta.
type Props = { country: string; market: string; label: string; stock?: Stock }

function About({ stock, market }: { stock: Stock; market: string }) {
  if (isCash(stock))
    return (
      <div className="globe-about">
        <strong>{stock.name}</strong>
        <p>Nie zarobi i nie straci: 0% przez cały rok.</p>
      </div>
    )
  const id = stockId(stock)
  const quote = quoteFor(stock)
  return (
    <div className="globe-about" key={id}>
      <strong className={stock.name.length > 16 ? 'long' : undefined}>{stock.name}</strong>
      <p>{aboutCompany(id, stock)}</p>
      <div className="globe-meta">
        <span>
          {[stock.symbol, market].filter(Boolean).join(' · ')}
          {!quote.embed && ' · kurs tylko w TradingView'}
        </span>
        {/* Ten sam kurs co w panelu notowań i w dymku. Z widżetu widać tylko cenę, zmianę dnia i znak TradingView. */}
        {quote.embed && (
          <div className="globe-price">
            <MarketQuote quote={quote} name={stock.name} compact bare short />
          </div>
        )}
      </div>
    </div>
  )
}

export function GlobeTraffic({ country, market, label, stock }: Props) {
  const focus = Object.hasOwn(locations, market) ? market : country
  const location = locations[focus]
  const cv = useRef<HTMLCanvasElement>(null)
  const camera = useRef({ yaw: 0, pitch: 0.4 })

  useEffect(() => {
    const canvas = cv.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const target = positions[focus]
    const map = camera.current
    const routes = (target && focus !== 'PL' ? [focus] : ['US', 'BR', 'IN', 'JP', 'ZA']).map((id) =>
      route(positions.PL, positions[id]),
    )
    const goalYaw = location ? (location[3] - 9) * RAD : 0
    const goalPitch = location ? (location[2] - 7) * RAD : 0.4
    let pointer: number | null = null,
      lastX = 0,
      lastY = 0,
      velocity = 0,
      returnAt = 0
    let frame = 0,
      last = 0,
      time = 0,
      visible = true
    let width = 0,
      height = 0
    const request = () => {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(paint)
    }

    function paint(now: number) {
      frame = 0
      if (!visible || document.hidden || !width || !height) return
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      const still = reduced.matches
      if (!still) time += dt
      if (pointer === null && now >= returnAt) {
        const yaw = goalYaw + (location ? 0.12 * Math.sin(time * 0.6) : time * 0.1)
        const delta = yaw - map.yaw
        const k = still ? 1 : 1 - Math.exp(-5 * dt)
        map.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * k
        map.pitch += (goalPitch - map.pitch) * k
      } else if (pointer === null && !still) {
        map.yaw += velocity * dt
        velocity *= Math.exp(-5 * dt)
      }

      const c = ctx!
      const wide = width > height * 1.5
      const cx = width * (wide ? 0.74 : 0.5)
      const cy = height * (wide ? 0.54 : 0.418)
      const radius = wide ? Math.min(width * 0.265, height * 0.68) : Math.min(width * 0.43, height * 0.37)
      const sy = Math.sin(map.yaw),
        co = Math.cos(map.yaw)
      const sp = Math.sin(map.pitch),
        cp = Math.cos(map.pitch)
      const project = ([x, y, z]: V3): V3 => {
        const d = x * sy + z * co
        return [cx + (x * co - z * sy) * radius, cy - (y * cp - d * sp) * radius, y * sp + d * cp]
      }
      function dot(x: number, y: number, r: number, color: string, outline = false) {
        c.beginPath()
        c.arc(x, y, r, 0, TAU)
        if (outline) {
          c.strokeStyle = color
          c.stroke()
        } else {
          c.fillStyle = color
          c.fill()
        }
      }
      c.clearRect(0, 0, width, height)
      const body = c.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.26)
      body.addColorStop(0, '#2c2351')
      body.addColorStop(0.64, '#211d3c')
      body.addColorStop(0.77, '#453776')
      body.addColorStop(0.792, '#8879d6')
      body.addColorStop(0.8, '#a894ff77')
      body.addColorStop(0.86, '#9073ff2a')
      body.addColorStop(1, '#986dff00')
      c.fillStyle = body
      c.fillRect(0, 0, width, height)

      c.fillStyle = '#e0d7ff'
      for (const point of land) {
        const [x, y, z] = project(point)
        if (z <= 0.04) continue
        c.globalAlpha = 0.32 + z * 0.63
        const r = Math.max(0.64, radius / 126) * (0.6 + z * 0.4)
        c.fillRect(x - r, y - r, 2 * r, 2 * r)
      }
      c.globalAlpha = 1
      c.lineCap = 'round'
      routes.forEach((path, i) => {
        const color = i % 2 ? '#fcaee3' : '#d0ff63'
        const head = ((time / 2.6 + i * 0.33 + 0.74) % 1) * path.length
        let lastPoint: V3 | null = null
        path.forEach((point, index) => {
          const p = project(point)
          if (p[2] <= 0 && Math.hypot(p[0] - cx, p[1] - cy) < radius) {
            lastPoint = null
            return
          }
          if (lastPoint) {
            const light = index <= head ? Math.max(0, 1 - (head - index) / 19) : 0
            c.lineWidth = 0.9 + light * 1.4
            c.globalAlpha = 0.32 + light * 0.68
            c.strokeStyle = color
            c.beginPath()
            c.moveTo(lastPoint[0], lastPoint[1])
            c.lineTo(p[0], p[1])
            c.stroke()
            c.globalAlpha = 1
            if (light > 0.94) dot(p[0], p[1], 2, '#fff')
          }
          lastPoint = p
        })
      })
      c.lineWidth = 1
      for (const id of ['PL', 'US', 'BR', 'JP', 'ZA', 'IN', 'AU', 'GB', 'HK']) {
        if (id === focus) continue
        const [x, y, z] = project(positions[id])
        if (z > 0.05) {
          dot(x, y, 5, '#ff98db44')
          dot(x, y, 2, '#ffafe0')
        }
      }
      if (target) {
        const [x, y, z] = project(target)
        if (z > 0) {
          const wave = (time * 0.67) % 1
          dot(x, y, 7 + 11 * wave, 'rgba(208,255,99,' + (1 - wave) + ')', true)
          dot(x, y, 7, '#cfff6355')
          dot(x, y, 4.6, '#101015')
          dot(x, y, 3, '#d0ff63')
          const tag = label || market || country
          c.font = 'bold 11px ui-monospace, monospace'
          const w = c.measureText(tag).width + 13
          const px = Math.min(width - w - 7, Math.max(7, x + 7))
          const py = y > 40 ? y - 33 : y + 11
          c.beginPath()
          c.roundRect(px, py, w, 19, 5)
          c.fillStyle = '#d0ff63'
          c.fill()
          c.fillStyle = '#11131a'
          c.fillText(tag, px + 6.5, py + 13)
        }
      }
      if (!still) request()
    }

    function resize() {
      width = canvas!.clientWidth
      height = canvas!.clientHeight
      const scale = Math.min(devicePixelRatio, 2)
      canvas!.width = Math.round(width * scale)
      canvas!.height = Math.round(height * scale)
      ctx!.setTransform(scale, 0, 0, scale, 0, 0)
      request()
    }
    const down = (e: PointerEvent) => {
      if (pointer !== null || e.button !== 0) return
      pointer = e.pointerId
      canvas.setPointerCapture(pointer)
      lastX = e.clientX
      lastY = e.clientY
      velocity = 0
    }
    const drag = (e: PointerEvent) => {
      if (pointer !== e.pointerId) return
      const dx = (e.clientX - lastX) * 0.011
      map.yaw -= dx
      map.pitch = Math.max(-1.35, Math.min(1.35, map.pitch + (e.clientY - lastY) * 0.011))
      velocity = Math.min(3, Math.max(-3, -dx * 35))
      lastX = e.clientX
      lastY = e.clientY
      request()
    }
    const release = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return
      pointer = null
      returnAt = performance.now() + 1800
    }
    const ro = new ResizeObserver(resize)
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      request()
    })
    ro.observe(canvas)
    io.observe(canvas)
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', drag)
    canvas.addEventListener('lostpointercapture', release)
    document.addEventListener('visibilitychange', request)
    reduced.addEventListener('change', request)
    resize()
    return () => {
      ro.disconnect()
      io.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', drag)
      canvas.removeEventListener('lostpointercapture', release)
      document.removeEventListener('visibilitychange', request)
      reduced.removeEventListener('change', request)
      cancelAnimationFrame(frame)
    }
  }, [country, focus, market, label, location])

  return (
    // Miasto, na które celuje globus. Pod wybraną spółką zamiast niego stoi kurs.
    <figure className="listing-globe" data-place={location?.[0]}>
      <canvas ref={cv} aria-hidden="true" />
      <figcaption aria-live="polite">
        {stock ? (
          <About stock={stock} market={market} />
        ) : (
          <>
            <small>Rynek notowań</small>
            <strong>{location?.[0] ?? 'Świat'}</strong>
            <span>
              {location ? [market, location[1]].filter(Boolean).join(' · ') : 'Giełdy zagraniczne'}
              {label && <span className="sr-only"> · {label}</span>}
            </span>
          </>
        )}
      </figcaption>
    </figure>
  )
}
