import { useEffect, useRef, useState } from 'react'
import { Rotate3d } from 'lucide-react'
import { CANVAS, createAce, drawFront, type Face } from './wild-ace-gl'
import type { IconName } from './wild-ace-icons'
import { useRevive } from '../../revive'
import './wild-ace.css'
import { language, tr, words } from '../../lang'

const TURN = Math.PI * 2
const LEAN = 0.2 // przechył karty w spoczynku
const faces: Face[] = words(
  [
    { big: '?', label: '' },
    { big: 'BTC', label: 'Krypto', icon: 'btc' },
    { big: 'Au', label: 'Kruszce', icon: 'bars' },
    { big: 'm²', label: 'Mieszkania', icon: 'house' },
    { big: 'TCG', label: 'Karty', icon: 'cards' },
    { big: 'CS2', label: 'Skórki', icon: 'cs' },
    { big: 'Penny', label: 'Penny stocks', icon: 'penny' },
  ],
  'label',
)
// „Bitcoin (BTC)” mieści się na karcie jako BTC, „Wrocław · zł/m²” jako Wrocław.
const iconFor: Record<string, IconName> = {
  Krypto: 'coin',
  Kruszce: 'bars',
  Mieszkania: 'house',
  'Karty TCG': 'cards',
  'Skórki CS2': 'cs',
  'Penny stocks': 'penny',
}
const own = (wild: string, category: string): Face => {
  // W skinie liczą się oba człony, np. „AWP Medusa”. Przy mieście i karcie wystarczy pierwszy.
  const name = category === 'Skórki CS2' ? wild.replaceAll(' · ', ' ') : tr(wild.split(' · ')[0])
  const big = (wild.match(/\(([^()]{1,10})\)$/)?.[1] ?? name).slice(0, 40).toUpperCase()
  const icon = big === 'BTC' ? 'btc' : big === 'ETH' ? 'eth' : iconFor[category]
  return { big, label: tr('Twoja karta'), icon: category in iconFor ? icon : undefined }
}

export function WildAce({ wild, category, locked }: { wild: string; category: string; locked: boolean }) {
  const button = useRef<HTMLButtonElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  // Płaska karta tylko zastępuje 3D. Do wlotu miejsce jest puste.
  const [mode, setMode] = useState<'wait' | 'gl' | 'flat'>('wait')
  const [touched, setTouched] = useState(false)
  const [life, revive] = useRevive(),
    lang = language.view()
  const deck = useRef<Face[]>(faces)
  const refresh = useRef<() => void>(() => {})
  useEffect(() => {
    // Zatwierdzony wybór nie zmienia się przy obrocie. Szkic jest pierwszy w talii.
    deck.current = wild ? (locked ? [own(wild, category)] : [own(wild, category), ...faces.slice(1)]) : faces
    refresh.current()
  }, [wild, category, locked])

  useEffect(() => {
    const el = button.current!
    const cv = canvas.current!
    const section = el.closest('section')!
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    let ace: ReturnType<typeof createAce> = null
    let frame = 0
    let visible = false
    let dead = false
    let last = 0
    let time = 0
    let face = ''

    // Stan ruchu. Obrót, skok i wielkość to sprężyny, więc każdy gest można przerwać w pół drogi.
    const s = { yaw: 0, vy: 0, goal: 0, pitch: 0, roll: LEAN, y: 0, v: 0, size: 1, vs: 0 }
    const hover = { x: 0, y: 0, on: 0, want: 0, tx: 0, ty: 0 }
    let flash = 0
    let ring: [number, number] = [0, 0]
    let wind = 0 // czas zamachu przed obrotem
    let queued = 0
    let wait = 4.2 // do następnego samodzielnego obrotu
    let entered = false
    let landing = false
    let held: { id: number; x: number; y: number; yaw: number; tilt: number; moved: boolean } | null = null
    let trail: [number, number][] = []
    let tilt = 0
    let sparks = 0

    const front = () => Math.floor((s.yaw + Math.PI) / TURN)
    const show = (force = false) => {
      const list = deck.current
      const next = list[((front() % list.length) + list.length) % list.length]
      const key = next.big + next.label
      if (!ace || (key === face && !force)) return
      face = key
      el.dataset.face = next.label || next.big
      ace.setFront(drawFront(next))
    }
    const pose = () => ({
      yaw: s.yaw + hover.x * 0.5 * hover.on + (still.matches ? 0 : Math.sin(time * 0.85) * 0.2 * calm()),
      pitch:
        s.pitch + tilt - hover.y * 0.34 * hover.on + (still.matches ? 0 : Math.sin(time * 0.62 + 1) * 0.07),
      roll: s.roll + (still.matches ? 0 : Math.sin(time * 0.47) * 0.03),
      x: 0,
      y: s.y + (still.matches ? 0 : Math.sin(time * 1.1) * 0.022),
      size: s.size,
      spin: s.vy,
      flash,
      ring,
    })
    // Kołysanie cichnie, gdy karta wiruje albo ktoś ją trzyma.
    const calm = () => (held ? 0 : Math.max(0, 1 - Math.abs(s.vy) / 4))
    const paint = (dt = 0) => {
      if (!ace || (!entered && !still.matches)) return
      show()
      ace.draw(pose(), time, dt)
      el.dataset.turn = String(Math.round(s.goal / Math.PI))
      const rest = !held && wind <= 0 && !landing && Math.abs(s.vy) < 0.3 && Math.abs(s.goal - s.yaw) < 0.06
      el.toggleAttribute('data-rest', rest)
    }
    const spin = (turns: number) => {
      wait = 5.4
      if (still.matches) {
        s.goal = s.yaw = Math.round(s.goal / Math.PI) * Math.PI + turns * TURN
        return paint()
      }
      // Z leżącej tyłem karty obrót kończy się zawsze przodem.
      const base = Math.round(s.goal / Math.PI)
      const back = Math.abs(base % 2)
      queued = turns * TURN - (back ? Math.sign(turns) * Math.PI : 0)
      wind = 0.2
    }
    const burst = (count: number, power: number) => ace?.emit(pose(), count, power)

    const step = (dt: number) => {
      time += dt
      if (wind > 0) {
        // Zamach: krótkie cofnięcie i przysiad, dopiero potem strzał.
        wind -= dt
        s.vy += (-Math.sign(queued) * 26 - s.vy * 5) * dt
        s.vs += (-3.2 - s.vs * 4) * dt
        if (wind <= 0) {
          s.goal += queued
          s.vy = Math.sign(queued) * (7 + Math.abs(queued) * 1.15)
          s.v += 0.9
          s.vs += 1.5
          burst(26, 2.3)
        }
      }
      if (!held) {
        if (wind <= 0) s.vy += ((s.goal - s.yaw) * 17 - s.vy * 5) * dt
        s.yaw += s.vy * dt
        tilt += -tilt * Math.min(1, dt * 5)
      }
      s.v += (-s.y * 40 - s.v * 8) * dt
      s.y += s.v * dt
      s.vs += ((1 - s.size) * 70 - s.vs * 8) * dt
      s.size += s.vs * dt
      if (landing && s.y > -0.03) {
        landing = false
        flash = 1
        ring = [0.35, 1]
        burst(54, 3)
      }
      // Wirując karta staje prosto, potem wraca do przechyłu.
      const fast = Math.min(1, Math.abs(s.vy) / 9)
      s.roll += (LEAN * (1 - fast * 0.8) - s.roll) * Math.min(1, dt * 5)
      s.pitch += (fast * 0.12 - s.pitch) * Math.min(1, dt * 4)
      flash *= Math.exp(-dt * 3.4)
      ring = [ring[0] + dt * 1.9, ring[1] * Math.exp(-dt * 2.6)]
      hover.on += (hover.want - hover.on) * Math.min(1, dt * 6)
      hover.x += (hover.tx - hover.x) * Math.min(1, dt * 8)
      hover.y += (hover.ty - hover.y) * Math.min(1, dt * 8)
      sparks += Math.min(46, Math.abs(s.vy) * 4.5 + 1.1) * dt
      while (sparks > 1) {
        sparks--
        burst(1, 0.3 + Math.abs(s.vy) * 0.16)
      }
    }
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      const dt = Math.min(0.05, (now - last) / 1000 || 0)
      last = now
      if (!entered) return
      for (let i = 0; i < 4; i++) step(dt / 4)
      if (!held && wind <= 0 && !landing) {
        wait -= dt
        if (wait < 0 && hover.want < 0.5) spin(1)
      }
      paint(dt)
    }
    const run = () => {
      cancelAnimationFrame(frame)
      frame = 0
      if (!visible || !ace || dead) return
      if (still.matches) return paint()
      last = performance.now()
      frame = requestAnimationFrame(loop)
    }
    const enter = () => {
      if (entered || !ace) return
      entered = true
      if (still.matches) return
      // Wlot od dołu z dwoma obrotami. Dopiero gdy kartę widać.
      Object.assign(s, { yaw: -TURN * 2, vy: 13, goal: 0, y: -1.5, v: 1.6, size: 0.55, vs: 0.6 })
      landing = true
    }

    // Przygotowanie z wyprzedzeniem, rysowanie tylko na ekranie.
    const near = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        near.disconnect()
        start()
        run()
      },
      { rootMargin: '900px 0px' },
    )
    const view = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      run()
    })
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && enter(), { threshold: 0.35 })
    const start = () => {
      try {
        ace = createAce(cv)
      } catch (error) {
        console.warn('Karta 3D:', error)
      }
      if (!ace) {
        dead = true
        setMode('flat')
        return
      }
      refresh.current = () => {
        show(true)
        if (!frame) paint()
      }
      show(true)
      setMode('gl')
      seen.observe(el)
      // Krój dochodzi osobno. Bez niego znak byłby narysowany zastępczym.
      const text = tr`${deck.current.map((f) => f.big).join('')}DZIKA KARTA`
      Promise.all([
        document.fonts.load('400 200px Anton', text),
        document.fonts.load('700 27px "Space Mono"', 'Twoja karta'),
      ]).then(() => refresh.current())
    }
    near.observe(section)
    view.observe(section)

    const down = (e: PointerEvent) => {
      if (e.button || held) return
      held = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: s.yaw, tilt, moved: false }
      trail = [[e.timeStamp, e.clientX]]
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        const b = el.getBoundingClientRect()
        hover.tx = Math.max(-1, Math.min(1, (e.clientX - b.left - b.width / 2) / (b.width * 1.6)))
        hover.ty = Math.max(-1, Math.min(1, (e.clientY - b.top - b.height / 2) / (b.height * 1.1)))
      }
      if (!held || held.id !== e.pointerId) return
      const dx = e.clientX - held.x
      if (!held.moved && Math.hypot(dx, e.clientY - held.y) > 6) {
        held.moved = true
        wind = 0
        el.setPointerCapture(e.pointerId)
        el.dataset.held = ''
        setTouched(true)
      }
      if (!held.moved) return
      // Przeciągnięcie przez szerokość karty to pół obrotu, jak przy prawdziwej karcie w palcach.
      const before = s.yaw
      s.yaw = held.yaw + (dx / el.clientWidth) * Math.PI
      s.goal = s.yaw
      tilt = held.tilt + Math.max(-0.6, Math.min(0.6, ((e.clientY - held.y) / el.clientHeight) * 1.2))
      trail.push([e.timeStamp, e.clientX])
      trail = trail.filter(([t]) => e.timeStamp - t < 90)
      s.vy = trail.length > 1 ? (s.yaw - before) * 60 : 0
      if (still.matches) paint()
    }
    const up = (e: PointerEvent) => {
      if (!held || held.id !== e.pointerId) return
      const { moved } = held
      held = null
      delete el.dataset.held
      if (!moved) return
      // Liczy się tylko ostatnia chwila przed puszczeniem. Kto zatrzymał palec, ten kartę odkłada.
      const [t0, x0] = trail.find(([t]) => e.timeStamp - t < 90) ?? [e.timeStamp, e.clientX]
      const span = (e.timeStamp - t0) / 1000
      const speed =
        span > 0.015 && e.type === 'pointerup' ? ((e.clientX - x0) / el.clientWidth / span) * Math.PI : 0
      s.vy = Math.max(-34, Math.min(34, speed))
      // Rzut dobiega do najbliższej strony na końcu rozpędu.
      s.goal = Math.round((s.yaw + s.vy * 0.36) / Math.PI) * Math.PI
      wait = 6.5
      if (still.matches) {
        s.yaw = s.goal
        s.vy = tilt = 0
        paint()
      } else if (Math.abs(s.vy) > 9) burst(30, 2.4)
    }
    let dragged = false
    const before = () => (dragged = false)
    const mark = () => held?.moved && (dragged = true)
    const click = (e: MouseEvent) => {
      if (dragged) return (dragged = false)
      setTouched(true)
      const b = el.getBoundingClientRect()
      // Klawiatura nie ma położenia, więc kręci w prawo.
      spin(e.detail && e.clientX < b.left + b.width / 2 ? -1 : 1)
    }
    const over = (e: PointerEvent) => e.pointerType === 'mouse' && (hover.want = 1)
    const out = () => (hover.want = 0)
    const lost = (e: Event) => {
      e.preventDefault()
      ace = null
      dead = true
      cancelAnimationFrame(frame)
      setMode('flat')
      revive()
    }
    const stop = new AbortController()
    const on = { signal: stop.signal }
    el.addEventListener('pointerdown', before, on)
    el.addEventListener('pointerdown', down, on)
    section.addEventListener('pointermove', move, on)
    el.addEventListener('pointermove', mark, on)
    el.addEventListener('pointerup', up, on)
    el.addEventListener('pointercancel', up, on)
    el.addEventListener('click', click, on)
    section.addEventListener('pointerenter', over, on)
    section.addEventListener('pointerleave', out, on)
    window.addEventListener('resize', () => !frame && visible && paint(), on)
    still.addEventListener('change', run, on)
    cv.addEventListener('webglcontextlost', lost, on)
    return () => {
      dead = true
      stop.abort()
      near.disconnect()
      view.disconnect()
      seen.disconnect()
      cancelAnimationFrame(frame)
      refresh.current = () => {}
    }
  }, [life, lang])

  return (
    <div className="ace">
      <button
        ref={button}
        type="button"
        className="wild-ace"
        data-gl={mode === 'gl' || undefined}
        aria-label={tr('Obróć dziką kartę')}
      >
        {mode === 'flat' && (
          <span className="ace-flat" aria-hidden="true">
            <span>★</span>
            <strong>?</strong>
            <span>★</span>
          </span>
        )}
        <canvas
          ref={canvas}
          key={life + lang}
          aria-hidden="true"
          style={{ width: CANVAS.x * 100 + '%', height: CANVAS.y * 100 + '%' }}
        />
      </button>
      <small className="ace-hint" data-done={touched || undefined} aria-hidden="true">
        <Rotate3d size={15} /> {tr('Zakręć kartą')}
      </small>
    </div>
  )
}
