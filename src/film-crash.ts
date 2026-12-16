// Tło okienka z filmem: kurs pnie się w górę, załamuje się i ciągnie okno na samo dno.
// Uderzenie jest zgrane z animacją film-fall w film.css.
export const IMPACT = 980
const LIME = '#d0ff63'
const PINK = '#ff5fb3'
const clamp = (v: number) => Math.min(1, Math.max(0, v))
const pop = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2

type Bit = {
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  a: number
  va: number
  color: string
  life: number
  note: boolean
}

export function crash(canvas: HTMLCanvasElement, target: () => DOMRect) {
  const x = canvas.getContext('2d')
  if (!x) return () => {}
  let w = 0
  let h = 0
  const fit = () => {
    const ratio = Math.min(devicePixelRatio, 1.5)
    w = innerWidth
    h = innerHeight
    canvas.width = w * ratio
    canvas.height = h * ratio
    x.setTransform(ratio, 0, 0, ratio, 0, 0)
  }
  fit()

  const count = Math.round(Math.min(46, Math.max(15, w / 30)))
  const top = Math.round(count * 0.62)
  // Kurs w kolejnych chwilach, 0 to góra ekranu.
  const level = (i: number) =>
    i <= top
      ? 0.93 - 0.79 * (i / top) ** 1.35 + (i % top ? Math.sin(i * 2.4) * 0.035 : 0)
      : 0.14 + 0.9 * ((i - top) / (count - top)) ** 0.8
  const born = (i: number) => (i <= top ? 60 + (i / top) * 480 : 560 + ((i - top) / (count - top)) * 330)
  const drops = Array.from({ length: count }, () => ({
    wait: Math.random() * 160,
    pull: 1400 + Math.random() * 1700,
    spin: (Math.random() - 0.5) * 5,
    drift: (Math.random() - 0.5) * 160,
  }))
  const bits: Bit[] = []
  let frame = 0
  let began = 0
  let before = 0
  let hit = 0
  let ring = { x: 0, y: 0 }

  const strike = () => {
    const box = target()
    ring = { x: box.x + box.width / 2, y: box.bottom }
    for (let i = 0; i < 110; i++) {
      const note = i < 34
      const side = Math.random() * 2 - 1
      bits.push({
        x: ring.x + side * box.width * 0.5,
        y: note ? box.y + Math.random() * box.height * 0.3 : box.bottom - 4,
        vx: side * (note ? 420 : 720) + (Math.random() - 0.5) * 260,
        vy: -(note ? 380 + Math.random() * 640 : 140 + Math.random() * 720),
        w: note ? 30 : 3 + Math.random() * 7,
        h: note ? 15 : 3 + Math.random() * 7,
        a: Math.random() * 6,
        va: (Math.random() - 0.5) * 14,
        color: note || i % 3 ? (i % 2 ? LIME : PINK) : '#fff',
        life: note ? 1.9 : 1.1,
        note,
      })
    }
  }

  const draw = (now: number) => {
    began ||= now
    const step = Math.min(0.04, (now - (before || now)) / 1000)
    before = now
    const t = now - began
    const after = t - IMPACT
    x.clearRect(0, 0, w, h)
    if (after >= 0 && !hit) {
      hit = now
      strike()
    }
    const gap = w / count
    for (let i = 0; i < count; i++) {
      const grown = clamp((t - born(i)) / 130)
      if (!grown) continue
      const from = level(i) * h
      const to = level(i + 1) * h
      const up = i < top
      const d = drops[i]
      const fall = Math.max(0, after - d.wait) / 1000
      x.save()
      x.translate((i + 0.5) * gap + d.drift * fall, (from + to) / 2 + d.pull * fall * fall)
      x.rotate(d.spin * fall)
      x.globalAlpha = 0.9 * clamp(1 - fall * 1.5)
      x.fillStyle = up ? LIME : PINK
      const body = Math.max(10, Math.abs(to - from)) * pop(grown)
      x.beginPath()
      x.roundRect(-gap * 0.3, -body / 2, gap * 0.6, body, 4)
      x.rect(-1, -body / 2 - 15, 2, body + 30)
      x.fill()
      x.restore()
    }
    // Linia kursu z grotem. Na szczycie zmienia kolor i leci w dół.
    const tail = clamp(1 - after / 220)
    if (tail) {
      x.globalAlpha = tail
      x.lineWidth = Math.max(6, w * 0.008)
      x.lineJoin = x.lineCap = 'round'
      let px = 0.5 * gap
      let py = level(0) * h
      let angle = 0
      for (let i = 1; i <= count && t > born(i - 1); i++) {
        const k = clamp((t - born(i - 1)) / Math.max(1, born(i) - born(i - 1)))
        const nx = px + gap * k
        const ny = py + (level(i) * h - py) * k
        x.strokeStyle = i <= top ? '#f4ffd9' : PINK
        x.beginPath()
        x.moveTo(px, py)
        x.lineTo(nx, ny)
        x.stroke()
        angle = Math.atan2(ny - py, nx - px)
        px = nx
        py = ny
      }
      x.save()
      x.translate(px, py)
      x.rotate(angle)
      x.beginPath()
      x.moveTo(-26, -19)
      x.lineTo(2, 0)
      x.lineTo(-26, 19)
      x.stroke()
      x.restore()
    }
    if (hit) {
      const k = after / 620
      if (k < 1)
        for (const late of [0, 0.16]) {
          const r = clamp(k - late)
          x.globalAlpha = (1 - r) ** 2 * (r ? 1 : 0)
          x.strokeStyle = late ? LIME : PINK
          x.lineWidth = 2 + (1 - r) * 22
          x.beginPath()
          x.ellipse(ring.x, ring.y, w * 0.75 * r, h * 0.34 * r, 0, 0, Math.PI * 2)
          x.stroke()
        }
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]
      b.life -= step
      if (b.life <= 0 || b.y > h + 60) {
        bits.splice(i, 1)
        continue
      }
      b.vy += (b.note ? 900 : 1500) * step
      if (b.note) {
        // Banknot ma opór powietrza i kołysze się w dół.
        b.vy = Math.min(b.vy, 260)
        b.vx *= 1 - 1.6 * step
        b.x += Math.sin(now / 130 + i) * 1.6
      }
      b.x += b.vx * step
      b.y += b.vy * step
      b.a += b.va * step
      x.save()
      x.globalAlpha = clamp(b.life * 2)
      x.translate(b.x, b.y)
      x.rotate(b.note ? Math.sin(b.a) * 0.7 : b.a)
      if (b.note) x.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(b.a * 0.8)))
      x.fillStyle = b.color
      x.beginPath()
      x.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, b.note ? 3 : 1)
      x.fill()
      if (b.note) {
        x.fillStyle = '#10101599'
        x.beginPath()
        x.arc(0, 0, 4, 0, Math.PI * 2)
        x.fill()
      }
      x.restore()
    }
    // Potem płótno milknie, żeby nie zabierać mocy filmowi.
    if (after > 1950) return x.clearRect(0, 0, w, h)
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
  addEventListener('resize', fit)
  return () => {
    cancelAnimationFrame(frame)
    removeEventListener('resize', fit)
  }
}
