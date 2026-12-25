import { clamp, dice, knots, lerp, seg, smooth } from './math'

// Wejście na stronę CFD: płynny kurs wpada z góry, okręca się spiralą wokół szklanej kuli z wykresem,
// zaciska w pierścień i rozrywa ciemny ekran. Czasy i promienie są przepisane z pliku wzorcowego.
const TAU = 2 * Math.PI
const START = -Math.PI / 2 - 0.7
const TURNS = Math.PI * 3.05 + 0.4
// Promień pękającego pierścienia jako część połowy przekątnej ekranu.
const BURST = [
  [1.16, 0.157],
  [1.24, 0.383],
  [1.32, 0.436],
  [1.4, 0.523],
  [1.48, 0.575],
  [1.56, 0.784],
  [1.64, 0.871],
  [1.8, 1.08],
  [2.05, 1.4],
] as const
// Ten sam wykres siedzi potem w kuli, która wyskakuje z wiru.
const CHART = [-0.55, -0.2, -0.42, 0.05, -0.12, 0.3, 0.18, 0.62]
const lime = '#d0ff63',
  pink = '#ffa1d6'
type Point = [x: number, y: number, width: number, nx: number, ny: number]

// open: ekran właśnie pękł i widać stronę. done: animacja się skończyła.
export function splash(canvas: HTMLCanvasElement, open: () => void, done: () => void) {
  const g = canvas.getContext('2d')!
  const next = dice(7)
  const tail = Array.from({ length: 12 }, () => ({
    u: next() * 1.4,
    v: 0.3 + next() * 0.7,
    s: 0.05 + next() * 0.08,
    j: next() - 0.5,
  }))
  const flung = Array.from({ length: 34 }, (_, i) => ({
    a: next() * TAU,
    v: 0.25 + next() * 0.6,
    s: 0.06 + next() * 0.12,
    d: next() * 0.25,
    candle: i % 3 === 0,
    color: i % 5 === 0 ? pink : lime,
  }))
  const radius = (u: number, R: number) => R * (1.45 + 3.4 * Math.exp(-u / 1.5))
  const width = (u: number, R: number) =>
    R * (0.16 + 0.4 * smooth(clamp((u - Math.PI * 0.8 - 0.4) / (Math.PI * 1.6))))

  // Połyskujący płyn: ciemny brzeg, masa, jaśniejszy środek i smuga światła.
  function liquid(list: Point[], closed: boolean) {
    if (list.length < 2) return
    if (!closed) {
      const across = (i: number) => {
        const a = list[Math.max(0, i - 1)],
          b = list[Math.min(list.length - 1, i + 1)],
          m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        return [-(b[1] - a[1]) / m, (b[0] - a[0]) / m]
      }
      const end = list[list.length - 1],
        [ex, ey] = across(list.length - 1),
        side = ex * end[3] + ey * end[4] < 0 ? -1 : 1
      list = list.map((p, i) => {
        const [nx, ny] = across(i)
        return [p[0], p[1], p[2], nx * side, ny * side]
      })
    }
    const band = (size: number, shift: number, color: string, blur = 0) => {
      const edge = (half: number, back: boolean) => {
        const order = back ? list.slice().reverse() : list
        order.forEach(([x, y, w, nx, ny], i) => {
          const o = w * (half * size + shift)
          if (i || (back && !closed)) g.lineTo(x + nx * o, y + ny * o)
          else g.moveTo(x + nx * o, y + ny * o)
        })
      }
      g.beginPath()
      edge(0.5, false)
      if (closed) g.closePath()
      edge(-0.5, true)
      g.closePath()
      g.fillStyle = color
      g.shadowBlur = blur
      g.shadowColor = 'rgba(0,0,0,.35)'
      g.fill(closed ? 'evenodd' : 'nonzero')
      g.shadowBlur = 0
    }
    band(1, 0, '#4b7a0d', Math.max(...list.map((p) => p[2])) * 0.35)
    band(0.86, -0.03, '#a6de2c')
    band(0.5, -0.1, lime)
    band(0.14, -0.24, 'rgba(252,255,236,.95)')
  }
  function drop(x: number, y: number, s: number, turn: number, color = lime) {
    g.fillStyle = color === lime ? '#a6de2c' : color
    g.beginPath()
    g.ellipse(x, y, s * 1.35, s, turn, 0, TAU)
    g.fill()
    g.fillStyle = 'rgba(252,255,236,.88)'
    g.beginPath()
    g.arc(x - s * 0.3, y - s * 0.32, s * 0.28, 0, TAU)
    g.fill()
  }
  function candle(x: number, y: number, s: number, turn: number, color: string) {
    g.save()
    g.translate(x, y)
    g.rotate(turn)
    g.fillStyle = color
    g.fillRect(-s * 0.09, -s * 1.7, s * 0.18, s * 3.4)
    g.beginPath()
    g.roundRect(-s * 0.55, -s, s * 1.1, s * 2, s * 0.18)
    g.fill()
    g.restore()
  }
  function ball(x: number, y: number, r: number, alpha: number, blur: number) {
    g.save()
    g.globalAlpha = alpha
    if (blur) g.filter = `blur(${blur}px)`
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.clip()
    const glass = g.createRadialGradient(x, y + r * 0.5, r * 0.1, x, y, r)
    glass.addColorStop(0, '#3a3363')
    glass.addColorStop(1, '#17142a')
    g.fillStyle = glass
    g.fillRect(x - r, y - r, r * 2, r * 2)
    for (let i = 0; i < 7; i++) {
      const [a, b] = [CHART[i], CHART[i + 1]],
        cx = x + ((i - 3) / 3.5) * r * 0.7,
        unit = r * 0.7
      g.fillStyle = b > a ? lime : pink
      g.fillRect(
        cx - unit * 0.012,
        y - (Math.max(a, b) + 0.16) * unit,
        unit * 0.024,
        (Math.abs(b - a) + 0.32) * unit,
      )
      g.fillRect(cx - unit * 0.085, y - Math.max(a, b) * unit, unit * 0.17, Math.abs(b - a) * unit)
    }
    const shade = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r)
    shade.addColorStop(0, 'rgba(236,255,190,.22)')
    shade.addColorStop(0.72, 'rgba(208,255,99,.06)')
    shade.addColorStop(1, 'rgba(208,255,99,.62)')
    g.fillStyle = shade
    g.fillRect(x - r, y - r, r * 2, r * 2)
    g.restore()
    g.save()
    g.globalAlpha = alpha * 0.85
    g.strokeStyle = 'rgba(248,255,226,.8)'
    g.lineWidth = Math.max(1, r * 0.04)
    g.beginPath()
    g.arc(x, y, r - g.lineWidth * 1.6, Math.PI * 0.95, Math.PI * 1.6)
    g.stroke()
    g.restore()
  }

  let frame = 0,
    last = 0,
    t = 0,
    opened = false
  function tick(now: number) {
    // Zacięcie przeglądarki wstrzymuje animację, zamiast ją przeskoczyć.
    if (last) t += Math.min(0.05, (now - last) / 1000)
    last = now
    canvas.style.background = 'none'
    const dpr = Math.min(devicePixelRatio || 1, 2),
      W = innerWidth,
      H = innerHeight
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, H)
    const cx = W / 2,
      cy = H / 2,
      reach = Math.hypot(W, H) / 2,
      small = Math.min(W, H),
      R = Math.min(Math.max(W * 0.06, small * 0.09), small * 0.11)
    const burst = seg(t, 1.16, 1.24)
    const ring = t < 1.16 ? 1.5 * R : Math.max(1.5 * R, knots(BURST, t) * reach)
    const thick = t < 1.16 ? 0 : lerp(0.5 * R, reach * lerp(0.12, 0.19, seg(t, 1.24, 1.9)), burst)
    // Spirala wyjeżdża razem z pierścieniem.
    const grown = ring / (1.5 * R)

    const dark = 1 - smooth(seg(t, 1.22, 1.55))
    if (dark > 0) {
      g.fillStyle = '#101015'
      g.fillRect(0, 0, W, H)
      const glow = g.createRadialGradient(cx, cy, 0, cx, cy, reach)
      glow.addColorStop(0, 'rgba(106,75,208,.34)')
      glow.addColorStop(0.55, 'rgba(106,75,208,0)')
      g.fillStyle = glow
      g.fillRect(0, 0, W, H)
      g.globalCompositeOperation = 'destination-out'
      if (t >= 1.16) {
        g.fillStyle = '#000'
        g.beginPath()
        g.arc(cx, cy, Math.max(0, ring - thick * 0.3), 0, TAU)
        g.fill()
      }
      if (dark < 1) {
        g.fillStyle = `rgba(0,0,0,${1 - dark})`
        g.fillRect(0, 0, W, H)
      }
      g.globalCompositeOperation = 'source-over'
    }

    const lens = smooth(seg(t, 0, 0.25)) * (1 - smooth(seg(t, 1.16, 1.26)))
    if (lens > 0) ball(cx, cy, R, lens, t < 0.25 ? (1 - t / 0.25) * 10 : 0)

    // Strumień: spada od góry, zawija się do środka, a jego cienki początek puszcza po 0,95 s.
    const FROM = -1.2
    const head =
      t < 0.42 ? FROM : t < 0.52 ? lerp(FROM, 0, seg(t, 0.42, 0.52)) : TURNS * seg(t, 0.52, 1.18) ** 1.1
    const end = lerp(FROM, Math.PI * 1.1 + 0.4, smooth(seg(t, 0.95, 1.35)))
    const alpha = 1 - smooth(seg(t, 1.24, 1.5))
    if (head > FROM + 0.01 && alpha > 0) {
      g.globalAlpha = alpha
      const list: Point[] = []
      const n = Math.max(10, Math.ceil((head - end) / 0.03))
      for (let i = 0; i <= n; i++) {
        const u = end + ((head - end) * i) / n,
          a = START - u,
          r = radius(u, R) * grown
        const taper =
          (end > FROM + 0.01 ? smooth(clamp((u - end) / 0.5)) : 1) *
          (0.75 + 0.25 * smooth(clamp((head - u) / 0.25)))
        list.push([
          cx + Math.cos(a) * r,
          cy + Math.sin(a) * r,
          width(u, R) * (1 + 0.55 * seg(t, 1, 1.2)) * grown ** 0.55 * Math.max(0.35, taper),
          Math.cos(a),
          Math.sin(a),
        ])
      }
      liquid(list, false)
      const [x, y, w] = list[list.length - 1]
      drop(x, y, w * 0.55, 0)
      g.globalAlpha = 1
    }
    const loose = seg(t, 0.95, 1.5)
    if (loose > 0 && loose < 1)
      for (const d of tail) {
        const a = START - d.u + d.j * 0.3,
          r = radius(d.u, R) + R * d.v * 2.5 * loose
        drop(
          cx + Math.cos(a) * r,
          cy + Math.sin(a) * r + R * 1.6 * loose * loose,
          R * d.s * (1 - loose * 0.6),
          a,
        )
      }

    if (t >= 1.12) {
      g.globalAlpha = seg(t, 1.12, 1.16)
      const list: Point[] = []
      for (let i = 0; i <= 140; i++) {
        const a = (i / 140) * TAU,
          wobble = 1 + 0.05 * Math.sin(a * 3 + t * 5) + 0.025 * Math.sin(a * 5 - t * 3.2)
        list.push([
          cx + Math.cos(a) * ring * wobble,
          cy + Math.sin(a) * ring * wobble,
          Math.max(0.5 * R, thick) * (1 + 0.22 * Math.sin(a * 2 + 1.3 + t * 2)),
          Math.cos(a),
          Math.sin(a),
        ])
      }
      liquid(list, true)
      g.globalAlpha = 1
      for (const d of flung) {
        const k = clamp((t - 1.2 - d.d * 0.5) / 0.7)
        if (k <= 0 || k >= 1) continue
        const r = ring + thick * 0.5 + reach * d.v * k * 0.6,
          x = cx + Math.cos(d.a) * r,
          y = cy + Math.sin(d.a) * r,
          s = R * d.s * (1 - k * 0.5) * grown ** 0.3
        if (d.candle) candle(x, y, s * 1.2, d.a + k * 5, d.color)
        else drop(x, y, s, d.a, d.color)
      }
    }
    if (!opened && t > 1.16) {
      opened = true
      open()
    }
    if (t < 2.05) frame = requestAnimationFrame(tick)
    else done()
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}
