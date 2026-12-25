import './fireworks.css'

// Fajerwerki z wykresów. Rakieta wznosi się poszarpaną linią jak notowanie,
// a na górze wybucha świecami, małymi wykresami i iskrami.
// Płótno jest w górnej warstwie strony (popover), więc leży nad otwartym oknem i nie łapie kliknięć.
type Point = [x: number, y: number]
type Rocket = {
  from: Point
  to: Point
  start: number
  time: number
  trail: Point[]
  color: string
  boom: boolean
}
type Bit = {
  kind: 'candle' | 'line' | 'dot'
  x: number
  y: number
  vx: number
  vy: number
  turn: number
  spin: number
  born: number
  life: number
  color: string
  size: number
  up: boolean
  shape: number[]
}
type Ring = { x: number; y: number; born: number; color: string; size: number }

const lime = '#d0ff63',
  pink = '#ffa1d6',
  tones = [lime, pink, '#d3c8ff', '#a8dcff', '#ffffff']
const rand = (min: number, max: number) => min + Math.random() * (max - min)
const any = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]

// trial: próba na małym płótnie, którego nie widać. Pierwszy wybuch zatrzymuje kartę graficzną na ćwierć
// sekundy, bo dopiero wtedy powstają programy do tych kształtów. Lepiej, żeby stało się to przed pokazem.
export function fireworks({
  from,
  trial,
  rockets = trial ? 1 : 5,
}: { from?: DOMRect | null; trial?: boolean; rockets?: number } = {}) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.className = 'fireworks'
  canvas.setAttribute('aria-hidden', 'true')
  const layer = !trial && typeof canvas.showPopover === 'function'
  if (layer) canvas.popover = 'manual'
  if (!trial)
    (layer ? document.body : (document.querySelector('dialog[open]') ?? document.body)).append(canvas)
  if (layer) canvas.showPopover()

  const W = trial ? 400 : innerWidth,
    H = trial ? 400 : innerHeight,
    dpr = Math.min(devicePixelRatio || 1, 2)
  canvas.width = W * dpr
  canvas.height = H * dpr
  ctx.scale(dpr, dpr)

  const origin: Point = from ? [from.left + from.width / 2, from.top] : [W / 2, H]
  const order = Array.from({ length: rockets }, (_, i) => i).sort(() => Math.random() - 0.5)
  const flights: Rocket[] = order.map((slot, i) => ({
    from: [origin[0] + rand(-14, 14), origin[1]],
    to: [W * (0.12 + (0.76 * (slot + 0.5)) / rockets) + rand(-0.03, 0.03) * W, H * rand(0.12, 0.36)],
    start: i * 110,
    time: rand(760, 930),
    trail: [],
    color: any(tones),
    boom: false,
  }))
  // Po rakietach jeszcze kilka mniejszych wybuchów, które domykają pokaz.
  const echoes = Array.from({ length: Math.max(1, rockets - 2) }, (_, i) => ({
    at: 1250 + i * 300,
    point: [W * rand(0.15, 0.85), H * rand(0.1, 0.45)] as Point,
    done: false,
  }))
  const bits: Bit[] = []
  const rings: Ring[] = []

  const burst = ([x, y]: Point, now: number, power: number, color: string) => {
    rings.push({ x, y, born: now, color, size: 80 * power })
    const add = (kind: Bit['kind'], count: number, speed: [number, number]) => {
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + rand(-0.25, 0.25)
        const v = rand(...speed) * power
        const up = Math.random() < 0.62
        bits.push({
          kind,
          x,
          y,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v - 0.05,
          turn: rand(-0.6, 0.6),
          spin: rand(-0.004, 0.004),
          born: now,
          life: rand(1100, 1750),
          color: kind === 'candle' ? (up ? lime : pink) : kind === 'line' ? any(tones) : color,
          size: kind === 'candle' ? rand(12, 26) : kind === 'line' ? rand(20, 30) : rand(1.4, 2.6),
          up,
          shape: Array.from({ length: 6 }, (_, k) => (up ? -k * 1.4 : k * 1.4) + rand(-4, 4)),
        })
      }
    }
    add('candle', Math.round(16 * power), [0.24, 0.55])
    add('line', Math.round(10 * power), [0.2, 0.46])
    add('dot', Math.round(26 * power), [0.14, 0.62])
  }

  const t0 = performance.now()
  let last = t0
  const stop = setTimeout(() => finish(), 7000)
  function finish() {
    clearTimeout(stop)
    if (layer && canvas.matches(':popover-open')) canvas.hidePopover()
    canvas.remove()
  }

  function frame(stamp: number) {
    const now = stamp - t0,
      dt = Math.min(48, stamp - last)
    last = stamp
    ctx!.clearRect(0, 0, W, H)
    ctx!.lineCap = 'round'
    ctx!.lineJoin = 'round'

    // Rakiety: co 28 ms nowy punkt notowania, coraz mniej rozchwiany pod szczytem.
    for (const r of flights) {
      const age = now - r.start
      if (age < 0 || r.boom) continue
      const p = Math.min(1, age / r.time)
      const ease = 1 - (1 - p) * (1 - p)
      const ticks = Math.floor(age / 28)
      while (r.trail.length <= ticks && r.trail.length * 28 <= r.time) {
        const q = 1 - (1 - (r.trail.length * 28) / r.time) ** 2
        const shake = (1 - q) * 13
        r.trail.push([
          r.from[0] + (r.to[0] - r.from[0]) * q + rand(-2, 2),
          r.from[1] + (r.to[1] - r.from[1]) * q + rand(-shake, shake * 0.6),
        ])
      }
      const head: Point = [r.from[0] + (r.to[0] - r.from[0]) * ease, r.from[1] + (r.to[1] - r.from[1]) * ease]
      const path = [...r.trail.slice(-16), head]
      for (let i = 1; i < path.length; i++) {
        ctx!.globalAlpha = (i / path.length) * 0.95
        ctx!.strokeStyle = r.color
        ctx!.lineWidth = 2.6
        ctx!.beginPath()
        ctx!.moveTo(...path[i - 1])
        ctx!.lineTo(...path[i])
        ctx!.stroke()
      }
      ctx!.globalAlpha = 1
      ctx!.shadowColor = r.color
      ctx!.shadowBlur = 14
      ctx!.fillStyle = '#fff'
      ctx!.beginPath()
      ctx!.arc(head[0], head[1], 3.4, 0, Math.PI * 2)
      ctx!.fill()
      ctx!.shadowBlur = 0
      if (p >= 1) {
        r.boom = true
        burst(r.to, now, rand(0.9, 1.15), r.color)
      }
    }
    for (const echo of echoes)
      if (!echo.done && now >= echo.at) {
        echo.done = true
        burst(echo.point, now, rand(0.55, 0.75), any(tones))
      }

    for (const ring of rings) {
      const k = (now - ring.born) / 520
      if (k > 1) continue
      ctx!.globalAlpha = (1 - k) * 0.7
      ctx!.strokeStyle = ring.color
      ctx!.lineWidth = 2.5 * (1 - k) + 0.5
      ctx!.beginPath()
      ctx!.arc(ring.x, ring.y, ring.size * (1 - (1 - k) ** 3), 0, Math.PI * 2)
      ctx!.stroke()
      if (k < 0.35) {
        const glow = ctx!.createRadialGradient(ring.x, ring.y, 0, ring.x, ring.y, ring.size * 0.8)
        glow.addColorStop(0, '#ffffffcc')
        glow.addColorStop(1, '#ffffff00')
        ctx!.globalAlpha = 1 - k / 0.35
        ctx!.fillStyle = glow
        ctx!.fillRect(ring.x - ring.size, ring.y - ring.size, ring.size * 2, ring.size * 2)
      }
    }

    const drag = 0.9985 ** dt
    let alive = 0
    for (const b of bits) {
      const age = now - b.born
      if (age > b.life) continue
      alive++
      b.vx *= drag
      b.vy = b.vy * drag + 0.00042 * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.turn += b.spin * dt
      const fade = 1 - (age / b.life) ** 2
      ctx!.globalAlpha = b.kind === 'dot' ? fade * (0.55 + 0.45 * Math.sin(age / 40 + b.size * 9)) : fade
      ctx!.fillStyle = ctx!.strokeStyle = b.color
      ctx!.save()
      ctx!.translate(b.x, b.y)
      ctx!.rotate(b.turn)
      if (b.kind === 'candle') {
        const h = b.size,
          w = h * 0.34
        ctx!.lineWidth = 1.6
        ctx!.beginPath()
        ctx!.moveTo(0, -h * 0.85)
        ctx!.lineTo(0, h * 0.8)
        ctx!.stroke()
        ctx!.beginPath()
        if ('roundRect' in ctx!) ctx!.roundRect(-w / 2, -h / 2, w, h, 1.6)
        else ctx!.rect(-w / 2, -h / 2, w, h)
        ctx!.fill()
      } else if (b.kind === 'line') {
        const step = b.size / (b.shape.length - 1)
        ctx!.lineWidth = 2.2
        ctx!.beginPath()
        b.shape.forEach((y, k) => (k ? ctx!.lineTo(k * step - b.size / 2, y) : ctx!.moveTo(-b.size / 2, y)))
        ctx!.stroke()
        ctx!.beginPath()
        ctx!.arc(b.size / 2, b.shape[b.shape.length - 1], 2.2, 0, Math.PI * 2)
        ctx!.fill()
      } else {
        ctx!.beginPath()
        ctx!.arc(0, 0, b.size, 0, Math.PI * 2)
        ctx!.fill()
      }
      ctx!.restore()
    }
    ctx!.globalAlpha = 1

    const flying = flights.some((r) => !r.boom) || echoes.some((e) => !e.done)
    const ringing = rings.some((r) => now - r.born < 520)
    if (flying || ringing || alive) requestAnimationFrame(frame)
    else finish()
  }
  requestAnimationFrame(frame)
}
