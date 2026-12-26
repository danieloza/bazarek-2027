// Wejście wykresu TradingView. Linia wyników rozpada się na świece, świece falują jak ekran
// ładowania, a na koniec promień przecina panel i zostawia za sobą prawdziwy wykres.
const UP = '#d0ff63'
const DOWN = '#ffa1d6'
const CUT = 0.75
const SWEEP = 0.95
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const backOut = (p: number) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2

type Candle = { x: number; open: number; close: number; high: number; low: number; burst: boolean }
type Spark = { x: number; y: number; vx: number; vy: number; size: number; life: number; color: string }

// Bez wyników świece układają się w zwykłą falę. To ekran ładowania, a nie dane, więc nie ma przy nim liczb.
const wave = Array.from({ length: 13 }, (_, i) => i + 4 * Math.sin(i * 0.9))

export function candleShow(canvas: HTMLCanvasElement, known: number[], still = false) {
  const series = known.length > 1 ? known : wave
  const ctx = canvas.getContext('2d')!
  const box = canvas.getBoundingClientRect()
  const ratio = Math.min(2, devicePixelRatio || 1)
  const W = box.width,
    H = box.height
  canvas.width = W * ratio
  canvas.height = H * ratio
  ctx.scale(ratio, ratio)

  let seed = 91
  const noise = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647 - 0.5
  }
  const low = Math.min(...series),
    high = Math.max(...series),
    span = high - low || 1
  const y = (v: number) => H * (0.2 + (0.6 * (high - v)) / span)
  const at = (t: number) => {
    const i = Math.min(series.length - 2, Math.floor(t * (series.length - 1)))
    const part = t * (series.length - 1) - i
    return series[i] + (series[i + 1] - series[i]) * part
  }
  const count = Math.round(Math.max(20, Math.min(60, W / 19)))
  const step = W / count
  let previous = y(at(0))
  const candles: Candle[] = Array.from({ length: count }, (_, i) => {
    const open = previous
    const close = y(at((i + 1) / count)) + noise() * H * 0.09
    previous = close
    return {
      x: (i + 0.5) * step,
      open,
      close,
      high: Math.min(open, close) - (noise() + 0.6) * H * 0.045,
      low: Math.max(open, close) + (noise() + 0.6) * H * 0.045,
      burst: false,
    }
  })
  const sparks: Spark[] = []
  const start = performance.now()
  let raf = 0
  let before = start
  let sweep: { from: number; step: (part: number) => void; done: () => void } | null = null

  function grid() {
    ctx.fillStyle = '#ffffff24'
    for (let row = 1; row < 5; row++)
      for (let x = 0; x < W; x += 9) ctx.fillRect(x, Math.round((H * row) / 5), 2, 1)
  }
  function line(from: number) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(from, 0, W, H)
    ctx.clip()
    ctx.lineJoin = 'round'
    for (const [width, alpha] of [
      [10, 0.15],
      [2.6, 1],
    ]) {
      ctx.globalAlpha = alpha
      ctx.lineWidth = width
      ctx.strokeStyle = series[series.length - 1] < 0 ? DOWN : UP
      ctx.beginPath()
      for (let i = 0; i <= 60; i++) ctx.lineTo((i / 60) * W, y(at(i / 60)))
      ctx.stroke()
    }
    ctx.restore()
  }
  function beam(x: number, width: number, alpha: number) {
    const glow = ctx.createLinearGradient(x - width, 0, x, 0)
    glow.addColorStop(0, '#d0ff6300')
    glow.addColorStop(1, '#d0ff63')
    ctx.globalAlpha = alpha
    ctx.fillStyle = glow
    ctx.fillRect(x - width, 0, width, H)
    ctx.globalAlpha = 1
    ctx.fillStyle = '#f4ffd9'
    ctx.fillRect(x - 1.5, 0, 3, H)
  }
  function frame(now: number) {
    const t = (now - start) / 1000
    const dt = Math.min(0.04, (now - before) / 1000)
    before = now
    ctx.clearRect(0, 0, W, H)
    grid()
    const cut = clamp((t - 0.12) / CUT) * W * 1.02
    if (cut < W) line(cut)
    const wave = t > CUT ? (((t - CUT) % 1.8) / 1.8) * (W + 360) - 180 : -999
    const swept = sweep ? clamp((now - sweep.from) / 1000 / SWEEP) : 0
    const front = sweep ? (1 - (1 - swept) ** 2.2) * W * 1.04 : -1
    for (const [i, c] of candles.entries()) {
      const color = c.close <= c.open ? UP : DOWN
      if (c.x < front) {
        if (!c.burst) {
          c.burst = true
          for (let k = 0; k < 11; k++)
            sparks.push({
              x: c.x,
              y: c.high + (c.low - c.high) * (k / 10),
              vx: 60 + Math.random() * 330,
              vy: (Math.random() - 0.62) * 420,
              size: 2 + Math.random() * 4,
              life: 0.45 + Math.random() * 0.5,
              color,
            })
        }
        continue
      }
      const p = clamp((cut - c.x) / (W * 0.3) + (cut >= W ? 1 : 0))
      if (!p) continue
      const grow = backOut(p)
      const lift = Math.exp(-(((c.x - wave) / 74) ** 2))
      const breath = 1 + 0.28 * Math.sin(t * 3.4 - i * 0.5) * clamp((t - CUT) * 2) + lift * 0.5
      const middle = (c.open + c.close) / 2 - lift * H * 0.035 - (1 - p) * H * 0.16
      const body = Math.max(3, Math.abs(c.close - c.open) * grow * breath)
      const top = middle - body / 2
      const wide = step * 0.58
      ctx.fillStyle = color
      ctx.globalAlpha = p * (0.1 + lift * 0.22)
      ctx.fillRect(c.x - wide, top - 7, wide * 2, body + 14)
      ctx.globalAlpha = p * (0.72 + lift * 0.28)
      ctx.fillRect(
        c.x - 0.75,
        top - (Math.min(c.open, c.close) - c.high) * grow,
        1.5,
        body + (c.low - c.high - Math.abs(c.close - c.open)) * grow,
      )
      ctx.beginPath()
      ctx.roundRect(c.x - wide / 2, top, wide, body, Math.min(3, body / 2))
      ctx.fill()
    }
    ctx.globalAlpha = 1
    if (cut > 0 && cut < W) beam(cut, 90, 0.3)
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life -= dt
      if (s.life <= 0) {
        sparks.splice(i, 1)
        continue
      }
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.vy += 620 * dt
      ctx.globalAlpha = clamp(s.life * 2.4)
      ctx.fillStyle = s.color
      ctx.fillRect(s.x, s.y, s.size, s.size)
    }
    ctx.globalAlpha = 1
    if (sweep) {
      if (swept < 1) beam(Math.min(W, front), 190, 0.55)
      sweep.step(clamp(front / W))
      if (swept === 1 && !sparks.length) {
        sweep.done()
        return
      }
    }
    if (still && t > CUT + 0.6) return
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
  return {
    // Promień rusza dopiero, gdy świece zdążą się ułożyć.
    reveal: (step: (part: number) => void) =>
      new Promise<void>((done) => {
        sweep = { from: Math.max(performance.now(), start + 1500), step, done }
      }),
    stop: () => cancelAnimationFrame(raf),
  }
}
