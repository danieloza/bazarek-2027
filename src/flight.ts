// Powrót na górę po kliknięciu loga. Strzałka z loga rysuje się na cały ekran, strona leci w górę
// między świecami, a na końcu znak zwija się z powrotem do nagłówka.
import { hushVoice, playVoice } from './voice'

type Point = readonly [x: number, y: number]
// Ten sam kształt co w logo, w jednostkach jego pola 42 × 32.
const line: Point[] = [
  [4, 26],
  [16, 11],
  [24, 21],
  [38, 4],
]
const tip = line[3]
const barbs: Point[] = [
  [25, 5],
  [37.5, 17.5],
]
const middle: Point = [21, 16]
const stroke = 5.6
// Pasy od najdalszego. Ostatni to właściwy znak.
const stripes = ['#ffa1d6', '#d3c8ff', '#a8dcff', '#d0ff63']
const lengths = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]))
const total = lengths.reduce((a, b) => a + b)
// Ruch jest pod głos: podskok na „bajka” i „zabawa”, lądowanie w nagłówku na „gra”.
const lap = 2000
const beats = [960, 1370]

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const part = (p: number, from: number, to: number) => clamp((p - from) / (to - from))
const smooth = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const bounce = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2

// Znak narysowany do ułamka długości. Zwraca miejsce, w którym jest teraz czubek.
function draw(x: CanvasRenderingContext2D, done: number, head: number): Point {
  let left = done * total
  let end = line[0]
  x.beginPath()
  x.moveTo(...end)
  for (let i = 0; i < lengths.length && left > 0; i++) {
    const k = Math.min(1, left / lengths[i])
    end = [line[i][0] + (line[i + 1][0] - line[i][0]) * k, line[i][1] + (line[i + 1][1] - line[i][1]) * k]
    x.lineTo(...end)
    left -= lengths[i]
  }
  if (head > 0)
    for (const [bx, by] of barbs) {
      x.moveTo(...tip)
      x.lineTo(tip[0] + (bx - tip[0]) * head, tip[1] + (by - tip[1]) * head)
    }
  x.stroke()
  return end
}

type Spark = { x: number; y: number; vx: number; vy: number; life: number; size: number; color: string }
let flying = false

// home: odsłania stronę główną, gdy lot zaczyna się w panelu gracza.
export function flyHome(home: () => void) {
  const logo = document.querySelector<SVGElement>('.mast .brand svg')
  if (flying || !logo) return
  flying = true
  const start = scrollY
  playVoice()
  if (location.hash !== '#start') history.pushState(history.state, '', '#start')

  const canvas = document.createElement('canvas')
  canvas.className = 'flight'
  canvas.setAttribute('aria-hidden', 'true')
  const x = canvas.getContext('2d')!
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
  document.body.append(canvas)
  addEventListener('resize', fit)

  const columns = Math.round(Math.min(46, w / 17))
  const candles = Array.from({ length: columns }, (_, i) => ({
    x: (i + Math.random()) / columns,
    y: Math.random(),
    speed: 0.35 + Math.random() * 0.75,
    body: 26 + Math.random() * 74,
    color: Math.random() < 0.72 ? '#d0ff63' : '#ffa1d6',
  }))
  const sparks: Spark[] = []
  const burst = (cx: number, cy: number, count: number, force: number) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const v = force * (0.35 + Math.random() * 0.65)
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 1,
        size: 2 + Math.random() * 5,
        color: stripes[i % stripes.length],
      })
    }
  }

  // Ruch użytkownika ma pierwszeństwo: strona zostaje tam, gdzie jest.
  let stopped = 0
  const asked = performance.now()
  const stop = (e: Event) => {
    // Drugi klik w logo i rozpęd gładzika sprzed kliknięcia to nie jest prośba o zatrzymanie.
    // Fokus zostaje na logu, więc przy klawiaturze liczy się klawisz, a nie miejsce.
    if (
      e instanceof KeyboardEvent
        ? e.key === 'Enter'
        : e.type !== 'wheel' && (e.target as Element).closest?.('.brand')
    )
      return
    if (e.type === 'wheel' && performance.now() - asked < 350) return
    if (!stopped && !landed) hushVoice()
    stopped ||= performance.now()
  }
  const stoppers = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
  for (const name of stoppers) addEventListener(name, stop, { passive: true })

  let began = 0
  let before = 0
  let landed = 0
  let popped = false
  let ring: { x: number; y: number; at: number; size: number } | null = null
  const land = (now: number) => {
    landed = now
    logo.style.opacity = ''
    const box = logo.getBoundingClientRect()
    const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2]
    ring = { x: cx, y: cy, at: now, size: 58 }
    burst(cx, cy, 26, 330)
    const color = getComputedStyle(logo).color
    logo.animate(
      [
        { transform: 'scale(0.7) rotate(-14deg)', color: '#d0ff63' },
        { transform: 'scale(1.5) rotate(9deg)', color: '#d0ff63', offset: 0.28 },
        { transform: 'scale(0.9) rotate(-4deg)', color: '#d0ff63', offset: 0.56 },
        { transform: 'scale(1.07) rotate(1deg)', color: '#d0ff63', offset: 0.78 },
        { transform: 'none', color },
      ],
      { duration: 720, easing: 'ease-out' },
    )
  }
  let left = false
  const arrive = () => {
    if (left) return
    left = true
    home()
  }
  const finish = () => {
    arrive()
    for (const name of stoppers) removeEventListener(name, stop)
    removeEventListener('resize', fit)
    canvas.remove()
    logo.style.opacity = ''
    flying = false
  }

  const frame = (now: number) => {
    began ||= now
    const step = Math.min(0.05, (now - (before || now)) / 1000)
    before = now
    const p = (now - began) / lap
    x.clearRect(0, 0, w, h)
    if (stopped) {
      const gone = (now - stopped) / 160
      logo.style.opacity = ''
      if (gone >= 1) return finish()
      canvas.style.opacity = String(1 - gone)
    }

    // Pod ciemną warstwą nie widać, że pod spodem zmienia się widok.
    if (p > 0.3) arrive()
    const ride = smooth(part(p, 0.1, 0.74))
    if (!stopped && p < 0.8) scrollTo({ top: start * (1 - ride), behavior: 'instant' })
    // 0 na postoju, 1 w połowie trasy.
    const rush = Math.sin(Math.PI * part(p, 0.08, 0.76)) ** 1.4

    if (p < 1) {
      x.globalAlpha = 0.74 * part(p, 0.02, 0.16) * (1 - smooth(part(p, 0.74, 0.97)))
      x.fillStyle = '#101015'
      x.fillRect(0, 0, w, h)
      for (const c of candles) {
        c.y = (c.y + c.speed * rush * step * 3.4) % 1
        const body = c.body * (1 + rush * 1.6)
        const top = c.y * (h + 520) - 260
        x.globalAlpha = rush * (0.2 + c.speed * 0.5)
        x.fillStyle = c.color
        const wide = 5 + c.speed * 9
        x.beginPath()
        x.roundRect(c.x * w - wide / 2, top, wide, body, 3)
        x.rect(c.x * w - 0.8, top - body * 0.45, 1.6, body * 1.9)
        x.fill()
      }

      const box = logo.getBoundingClientRect()
      const small = box.width / 42
      const large = Math.min((w * 0.8) / 42, (h * 0.66) / 32)
      const away = 1 - smooth(part(p, 0, 0.14))
      const home = away || smooth(part(p, 0.76, 1))
      const punch = beats.reduce((sum, at) => {
        const since = now - began - at
        return since < 0 ? sum : sum + 0.16 * Math.exp(-since / 110)
      }, 0)
      const scale = large * (small / large) ** home * (1 + punch)
      const gather = smooth(part(p, 0.62, 0.76))
      const shake = rush * large * 0.35
      const [fromX, fromY] = [w / 2, h * (0.56 - 0.1 * part(p, 0.1, 0.76))]
      // Droga do nagłówka jest lekko wygięta.
      const cx = fromX + (box.x + box.width / 2 - fromX) * home + Math.sin(Math.PI * home) * w * 0.07
      const cy = fromY + (box.y + box.height / 2 - fromY) * home
      x.globalAlpha = 1
      x.lineJoin = x.lineCap = 'round'
      x.lineWidth = stroke
      let nose: Point = line[0]
      stripes.forEach((color, i) => {
        const back = stripes.length - 1 - i
        // Odrywa się cały znak, a po drodze zwija się w kropkę.
        const done =
          smooth(part(p, 0.12 + back * 0.028, 0.54 + back * 0.028)) ||
          (back ? 0 : Math.max(0.001, part(away, 0, 0.5)))
        if (!done) return
        x.save()
        x.translate(cx + Math.sin(now / 23 + i) * shake, cy + Math.cos(now / 19 + i * 2) * shake)
        x.scale(scale, scale)
        x.translate(-middle[0], -middle[1] + (back * 3.5 - 4) * (1 - gather) * (1 - away))
        x.strokeStyle = color
        const head = away && !back ? part(away, 0.5, 0.8) : part(p, 0.54 + back * 0.028, 0.64 + back * 0.02)
        const end = draw(x, done, head && bounce(head))
        if (!back) {
          const m = x.getTransform()
          const ratio = canvas.width / w
          nose = [(m.a * end[0] + m.e) / ratio, (m.d * end[1] + m.f) / ratio]
        }
        x.restore()
      })
      if (p > 0.14 && p < 0.54 && step) burst(nose[0], nose[1], 3, 190)
      if (p >= 0.6 && !popped) {
        popped = true
        ring = { x: nose[0], y: nose[1], at: now, size: Math.max(w, h) * 0.55 }
        burst(nose[0], nose[1], 34, 620)
      }
      if (!stopped) logo.style.opacity = '0'
    } else if (!landed && !stopped) {
      scrollTo({ top: 0, behavior: 'instant' })
      land(now)
    }

    if (ring) {
      const t = (now - ring.at) / 520
      if (t < 1) {
        x.globalAlpha = (1 - t) ** 1.5
        x.strokeStyle = '#d0ff63'
        x.lineWidth = 1 + (1 - t) * ring.size * 0.07
        x.beginPath()
        x.arc(ring.x, ring.y, ring.size * (1 - (1 - t) ** 3), 0, Math.PI * 2)
        x.stroke()
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life -= step * 1.7
      if (s.life <= 0) {
        sparks.splice(i, 1)
        continue
      }
      s.vy += 620 * step
      s.x += s.vx * step
      s.y += s.vy * step
      x.globalAlpha = s.life
      x.fillStyle = s.color
      x.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size)
    }
    if (landed && now - landed > 760) return finish()
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
