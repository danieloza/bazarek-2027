import { settle } from './gl'
import { clamp, eio, eout, knots, lerp, seg, smooth } from './math'
import { BRIGHT, COUNT, DIM, middle, ring as ringScene, STEP, type Frame } from './ring'
import { splash } from './splash'
import { vortex } from './vortex'
import { tr } from '../lang'

// Prowadzi całą animację strony CFD. Przewijanie przesuwa film od 3,94 do 9,00 sekundy, a potem okrąg
// z pojęciami ląduje już sam, w czasie rzeczywistym. Wszystkie progi pochodzą z pliku wzorcowego.

// Czas ścieżki → czas filmu: lanie, najazd, zbliżenie, korona, kula, niski lot nad wirem, koniec.
const POURED = 0.84
const FILM = [
  [3.94, POURED],
  [4.5, 1.1],
  [5.3, 2.1],
  [5.6, 2.55],
  [5.8, 2.95],
  [6.05, 3.25],
  [6.94, 5.16],
] as const
// Promień koła jako część szerokości ekranu. Od 9,00 koło zakrywa wszystko.
const IRIS = [
  [8.3, 0],
  [8.38, 0.09],
  [8.5, 0.12],
  [8.62, 0.2],
  [8.74, 0.32],
  [8.86, 0.45],
] as const
const LANDED = 1.53
const MOVE = 0.6
// Taka część linii czeka schowana za środkowym przedmiotem.
const HIDDEN = 0.35

type Options = {
  // Bez ruchu: film stoi w miejscu, a przedmioty zmieniają się od razu.
  still: boolean
  // Przedmiot na wprost.
  active: (index: number) => void
  // Czy nagłówek strony leży na jasnej scenie.
  bright: (on: boolean) => void
}
export type Show = {
  go: (index: number) => void
  // Środek wiru w pikselach ekranu. Bez filmu na ekranie zwraca null.
  eye: () => [number, number] | null
  stop: () => void
}

const mixed = (from: string, to: string, t: number) =>
  `rgb(${[1, 3, 5].map((i) => Math.round(lerp(parseInt(from.slice(i, i + 2), 16), parseInt(to.slice(i, i + 2), 16), t)))})`

// Bez WebGL 2 zwraca null, a strona pokazuje wtedy zwykły tekst.
export function show(root: HTMLElement, header: HTMLElement | null, options: Options): Show | null {
  const { still } = options
  const $ = <T extends Element = HTMLElement>(query: string) => root.querySelector<T>(query)!
  const film = $('.cfd-film'),
    stage = $('.cfd-stage'),
    scene = $<HTMLCanvasElement>('.cfd-scene'),
    pour = $<HTMLCanvasElement>('.cfd-pour'),
    headline = $('.cfd-headline'),
    outline = $('.cfd-outline'),
    ring = $('.cfd-ring'),
    board = $<HTMLCanvasElement>(tr('.cfd-ring canvas')),
    labels = $<SVGElement>('.cfd-labels'),
    copy = $('.cfd-copy'),
    pager = $('.cfd-pager'),
    cta = $('.cfd-cta'),
    foot = $('.cfd-foot'),
    after = $('.cfd-after')
  const cover = root.querySelector<HTMLCanvasElement>('.cfd-splash')
  const over = pour.getContext('2d')!

  const context = (canvas: HTMLCanvasElement) =>
    canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
  let water: ReturnType<typeof vortex> | undefined, wheel: ReturnType<typeof ringScene> | undefined
  const gl = context(scene),
    gr = context(board)
  try {
    if (gl) water = vortex(gl)
    if (gr) wheel = ringScene(gr)
    if (gl) settle(gl)
    if (gr) settle(gr)
  } catch (e) {
    console.warn('CFD:', e)
    water = undefined
  }
  const free = () => [gl, gr].forEach((g) => g?.getExtension('WEBGL_lose_context')?.loseContext())
  if (!water || !wheel) {
    free()
    return null
  }

  // Mniejsza rozdzielczość na słabszym sprzęcie. Zmienia się tylko w dół i najwyżej dwa razy.
  let quality = 1,
    slow = 0,
    counted = 0
  let frame: Frame = { w: 1, h: 1, ru: 1, ox: 0, oy: 0, small: false }
  const fit = (canvas: HTMLCanvasElement, w: number, h: number) => {
    const dpr = Math.min(devicePixelRatio || 1, 2) * quality
    const [W, H] = [Math.round(w * dpr), Math.round(h * dpr)]
    if (canvas.width !== W) canvas.width = W
    if (canvas.height !== H) canvas.height = H
  }
  const arc = (id: string, ...points: number[]) => {
    const at = (i: number) => `${frame.ox + points[i] * frame.ru} ${frame.oy + points[i + 1] * frame.ru}`
    root.querySelector(id)!.setAttribute('d', `M${at(0)}Q${at(2)} ${at(4)}`)
  }
  function layout() {
    const w = stage.clientWidth,
      h = stage.clientHeight
    fit(scene, w, h)
    const band = Math.ceil((header?.offsetHeight ?? 74) + 6)
    pour.style.height = band + 'px'
    pour.width = scene.width
    pour.height = Math.round((band * scene.height) / h)
    const box = stage.getBoundingClientRect()
    const text = document.createRange()
    const quiet = [...headline.querySelectorAll('h1 span, p')].map((el) => {
      text.selectNodeContents(el)
      const { left, right } = text.getBoundingClientRect(),
        { top, bottom } = el.getBoundingClientRect()
      return [
        ((left - box.x) / w) * 2 - 1,
        1 - ((top - box.y) / h) * 2,
        ((right - box.x) / w) * 2 - 1,
        1 - ((bottom - box.y) / h) * 2,
      ] as const
    })
    const small = (w < 820 && h > 480) || (h > w && w <= 1024)
    water!.lay(w / h, small, quiet)
    ring.classList.toggle('small', small)
    // Pasek adresu na telefonie zasłania dół ekranu, więc treść liczy się od mniejszej wysokości.
    const bar = parseFloat(getComputedStyle(foot).getPropertyValue('scroll-margin-bottom')) || 0
    // Na małym ekranie nad okręgiem jest jeszcze przycisk powrotu.
    const top = band - 6 + (small ? 32 : 0)
    let ru = Math.min(w / 1440, (h - bar) / 728),
      oy = (h - bar - 728 * ru) / 2
    if (small) {
      const room = foot.offsetTop - top
      ru = Math.min(w / 620, room / 610)
      oy = top + (room - 610 * ru) / 2 - 52 * ru
    }
    frame = { w, h, ru, ox: (w - 1440 * ru) / 2, oy, small }
    ring.style.setProperty('--r', ru + 'px')
    ring.style.setProperty('--ox', frame.ox + 'px')
    ring.style.setProperty('--oy', oy + 'px')
    fit(board, w, h)
    if (small) {
      arc('#cfd-arc-left', 462, 150, 552, 92, 722, 84)
      arc('#cfd-arc-right', 723, 84, 883, 92, 988, 150)
    } else {
      arc('#cfd-arc-left', 85, 196, 245, 84, 405, 196)
      arc('#cfd-arc-right', 1035, 196, 1195, 84, 1355, 196)
    }
  }

  let at = -1,
    poured = still ? POURED : -1,
    idle = 0,
    shown = still ? 99 : 0,
    last = 0,
    mx = 0,
    my = 0,
    hand = 0,
    held = false,
    px = 0,
    py = 0
  // Lądowanie okręgu: czas i kierunek. Cofa się szybciej, tak jak w oryginale.
  let landing = still ? LANDED : 0,
    landingTo = 0
  let active = 0,
    offset = 0,
    queued: number | null = null
  let move: { from: number; to: number; start: number; time: number; next: number; swapped: boolean } | null =
    null
  let isBright: boolean | undefined
  const goal = (index: number) => -index * STEP
  let shot: Parameters<typeof water.draw>[0] | null = null
  let rest = goal(0)

  const swap = (index: number) => {
    active = index
    options.active(index)
  }
  function go(index: number) {
    const ahead = (((index - active) % COUNT) + COUNT) % COUNT,
      steps = ahead > COUNT / 2 ? ahead - COUNT : ahead
    if (move) {
      queued = index === move.next ? null : index
      return
    }
    if (!steps) return
    const to = rest - steps * STEP
    if (still) {
      rest = offset = to
      swap(index)
      return
    }
    move = {
      from: rest,
      to,
      start: performance.now(),
      time: MOVE * Math.abs(steps) ** 0.5 * 1000,
      next: index,
      swapped: false,
    }
  }
  const turnBy = (steps: number) => go(((queued ?? (move ? move.next : active)) + steps + COUNT) % COUNT)

  function draw(now: number) {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    if (!still) idle += dt
    const vh = stage.clientHeight || 1
    const scrolled = clamp(-film.getBoundingClientRect().top / vh, 0, 5)
    at = at < 0 || still ? scrolled : at + (scrolled - at) * (1 - Math.exp(-dt / 0.055))
    if (Math.abs(scrolled - at) < 0.0004) at = scrolled
    // Za filmem scena już się nie rysuje, więc po szybkim przewinięciu od razu stoi na końcu.
    if (scrolled === 5) {
      at = 5
      landing = LANDED
    }
    if (poured >= 0 && poured < POURED) poured = Math.min(POURED, poured + dt)
    if (poured >= 0) shown += dt
    mx += (px - mx) * 0.06
    my += (py - my) * 0.06
    hand += ((held ? 1 : 0) - hand) * 0.06

    const q = still ? 1 : clamp(at - 3),
      t = 3.94 + 3 * clamp(at / 3),
      late = q < 0.3 ? 6.94 + (1.36 * q) / 0.3 : 8.3 + (0.7 * (q - 0.3)) / 0.7
    const ft = t <= 3.9401 || still ? Math.max(0, poured) : knots(FILM, t)

    // Film. Gdy okrąg zakrył ekran, nie ma go po co rysować.
    if (gl && water && (still ? scrolled < 1 : q < 0.995)) {
      shot = {
        ft,
        dive: q > 0 && !still ? smooth(seg(late, 6.94, 8.3)) : 0,
        idle,
        shown,
        aspect: scene.width / scene.height,
        small: frame.small,
        mx,
        my,
        hand,
      }
      gl.viewport(0, 0, scene.width, scene.height)
      gl.clearColor(0, 0, 0, 0)
      const clear = () => gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      // Strumień leci przed nagłówkiem strony, więc górny pas trafia też na warstwę nad nim.
      // Na telefonie zasłoniłby przyciski, a bez ruchu scena odjeżdża razem ze stroną. Wtedy zostaje z tyłu.
      const front = frame.small || q > 0 ? 0 : 1 - smooth(seg(ft, 1.6, 1.85))
      over.clearRect(0, 0, pour.width, pour.height)
      if (front > 0) {
        clear()
        water.pour(shot)
        over.globalAlpha = front
        over.drawImage(scene, 0, 0, scene.width, pour.height, 0, 0, pour.width, pour.height)
      }
      clear()
      water.draw(shot)
      if (!still) water.ribbons(q > 0 ? late : t, shot.aspect)
    } else {
      shot = null
      over.clearRect(0, 0, pour.width, pour.height)
    }
    if (!still) {
      headline.style.opacity = String(1 - smooth(seg(t, 4.55, 4.9)))
      outline.style.opacity = String(smooth(seg(t, 4.57, 4.9)) * (1 - smooth(seg(t, 5.8, 6))))
      outline.style.transform = `scale(${1 + 0.07 * seg(t, 4.57, 5.38)})`
    }

    // Koło otwiera się na środkowym przedmiocie.
    const full = Math.hypot(frame.w, frame.h) / 2 + Math.abs(frame.h / 2 - middle(frame)[1]) + 40
    if (still || q >= 0.995) ring.style.clipPath = 'none'
    else {
      const [x, y] = middle(frame)
      const edge = IRIS[IRIS.length - 1]
      const r =
        late <= edge[0]
          ? knots(IRIS, late) * frame.w
          : lerp(edge[1] * frame.w, full, (late - edge[0]) / (9 - edge[0]))
      ring.style.clipPath = `circle(${Math.max(0, r).toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`
    }
    ring.inert = q < 0.995
    if (!still) {
      if (q >= 0.995) landingTo = landing < LANDED ? 1 : 0
      else landingTo = landing > 0 ? -4.12 : 0
      landing = clamp(landing + dt * landingTo, 0, LANDED)
    }

    const names = smooth(seg(landing, 0.4, 0.7)),
      light = eio(seg(landing, 1.17, 1.53)),
      land = eio(seg(landing, 0, 0.6))
    let text = names,
      turn = land < 1 ? land : 0,
      lo = 0,
      hi = landing > 0 ? lerp(HIDDEN, 1, eio(seg(landing, 0, 0.55))) : HIDDEN * smooth(seg(late, 8.7, 9))
    offset = rest + (land - 1) * STEP
    if (move) {
      const k = clamp((now - move.start) / move.time)
      offset = lerp(move.from, move.to, eio(k))
      if (!move.swapped && k > 0.45) {
        move.swapped = true
        swap(move.next)
      }
      text = names * (k < 0.45 ? 1 - smooth(clamp(k / 0.3)) : smooth(clamp((k - 0.55) / 0.3)))
      // Linia puszcza odchodzący przedmiot i rysuje się wokół nowego.
      if (k < 0.45) {
        lo = eio(k / 0.45)
        hi = 1
      } else hi = eio((k - 0.45) / 0.55)
      turn = k
      if (k >= 1) {
        rest = move.to
        move = null
        if (queued !== null) {
          const wanted = queued
          queued = null
          go(wanted)
        }
      }
    }
    ring.style.background = mixed(DIM, BRIGHT, light)
    labels.style.opacity = copy.style.opacity = String(text)
    pager.style.opacity = String(names)
    cta.style.opacity = String(smooth(seg(landing, 0.7, 0.83)))
    cta.style.setProperty('--fill', String(light))
    const box = ring.getBoundingClientRect()
    if (gr && wheel && q > 0 && box.bottom > 0 && box.top < innerHeight) {
      gr.viewport(0, 0, board.width, board.height)
      gr.clearColor(0, 0, 0, 0)
      gr.clear(gr.COLOR_BUFFER_BIT | gr.DEPTH_BUFFER_BIT)
      const sunk = still ? 0 : 1 - eout(seg(late, 8.3, 8.66))
      wheel(frame, { offset, turn, sunk, light, lo, hi, time: idle })
    }

    // Nagłówek znika razem z wirem i wraca, gdy okrąg wyląduje.
    if (header) {
      const seen = still ? 1 : q > 0 ? smooth(seg(landing, 0.6, 0.8)) : 1 - smooth(seg(t, 5.85, 6.15))
      header.style.opacity = seen === 1 ? '' : String(seen)
      header.style.pointerEvents = seen > 0.5 ? '' : 'none'
      const on = after.getBoundingClientRect().top > header.offsetHeight
      if (on !== isBright) options.bright((isBright = on))
    }

    if (dt && !still && counted < 240 && document.visibilityState === 'visible') {
      counted++
      if (dt > 0.028) slow++
      if (counted === 120 || counted === 240) {
        if (slow > 60 && quality > 0.5) {
          quality *= 0.7
          layout()
        }
        slow = 0
      }
    }
  }

  // Obraz potrzebny jest tylko wtedy, gdy scena jest na ekranie.
  let raf = 0,
    visible = true,
    ended = false
  const loop = (now: number) => {
    raf = 0
    draw(now)
    if (visible && !ended) raf = requestAnimationFrame(loop)
  }
  const wake = () => {
    if (!raf && !ended) {
      last = 0
      raf = requestAnimationFrame(loop)
    }
  }
  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) wake()
  })
  watcher.observe(film)

  const listen = new AbortController(),
    { signal } = listen
  const resize = () => {
    layout()
    wake()
  }
  addEventListener('resize', resize, { signal })
  // Pasek adresu i napisy zmieniają miejsce na okrąg już po pierwszym pomiarze.
  const sizes = new ResizeObserver(resize)
  sizes.observe(foot)
  // Kolor nagłówka zmienia się także niżej, gdy scena już się nie rysuje.
  addEventListener('scroll', wake, { signal, passive: true })
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return
      held = !still
      px = (e.clientX / innerWidth) * 2 - 1
      py = 1 - (e.clientY / innerHeight) * 2
    },
    { signal, passive: true },
  )
  document.documentElement.addEventListener('pointerleave', () => (held = false), { signal })
  let from: number | null = null
  board.addEventListener(
    'pointerdown',
    (e) => {
      from = e.clientX
      board.setPointerCapture(e.pointerId)
    },
    { signal },
  )
  board.addEventListener('pointercancel', () => (from = null), { signal })
  board.addEventListener(
    'pointerup',
    (e) => {
      if (from === null) return
      const by = e.clientX - from,
        x = e.clientX / innerWidth
      from = null
      if (Math.abs(by) > 60) turnBy(by < 0 ? 1 : -1)
      else if (Math.abs(by) < 12 && (x < 0.33 || x > 0.67)) turnBy(x < 0.5 ? -1 : 1)
    },
    { signal },
  )
  addEventListener(
    'keydown',
    (e) => {
      const busy = document.querySelector('dialog[open]') || (e.target as Element).closest?.('input, select')
      if (busy || ring.inert || ring.getBoundingClientRect().bottom < innerHeight * 0.4) return
      if (e.key === 'ArrowRight') turnBy(1)
      else if (e.key === 'ArrowLeft') turnBy(-1)
    },
    { signal },
  )

  // Wejście: nagłówek zjeżdża, a hasło wchodzi od dołu. Raz, lekko, w sekundę.
  function enter() {
    if (poured < 0) poured = 0
    if (still) return
    const rise = (el: Element, delay: number, y: number) =>
      el.animate(
        [
          { opacity: 0, translate: `0 ${y}px` },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 1000, delay, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' },
      )
    ;[...(header?.children ?? [])].forEach((el, i) => rise(el, 80 * i, -10))
    rise($('.cfd-back'), 160, -10)
    headline.querySelectorAll('h1 span, p').forEach((el, i) => rise(el, 220 + 120 * i, 18))
  }

  // Karta graficzna kończy przygotowania dopiero przy pierwszym rysowaniu i potrafi wtedy stanąć na sekundę.
  // Robi to więc od razu, pod ciemnym ekranem, zanim ruszy animacja.
  function warm() {
    const pixel = new Uint8Array(4)
    if (gl && water) {
      gl.viewport(0, 0, scene.width, scene.height)
      for (const ft of [0.5, 2.3, 4]) {
        const shot = {
          ...{ ft, dive: 0, idle: 0, shown: 9, aspect: scene.width / scene.height, small: frame.small },
          ...{ mx: 0, my: 0, hand: 0 },
        }
        water.pour(shot)
        water.draw(shot)
      }
      water.ribbons(6.4, scene.width / scene.height)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    }
    if (gr && wheel) {
      gr.viewport(0, 0, board.width, board.height)
      wheel(frame, { offset: 0, turn: 0, sunk: 0, light: 1, lo: 0, hi: 1, time: 0 })
      gr.readPixels(0, 0, 1, 1, gr.RGBA, gr.UNSIGNED_BYTE, pixel)
    }
  }

  layout()
  warm()
  let halt = () => {}
  if (cover && !still && scrollY < 20) {
    cover.addEventListener('wheel', (e) => e.preventDefault(), { signal, passive: false })
    halt = splash(cover, enter, () => (cover.hidden = true))
  } else {
    if (cover) cover.hidden = true
    enter()
  }
  wake()

  return {
    go,
    eye() {
      if (!shot || !water) return null
      const [x, y] = water.eye(shot),
        box = stage.getBoundingClientRect()
      return [box.x + ((x + 1) / 2) * box.width, box.y + ((1 - y) / 2) * box.height]
    },
    stop() {
      ended = true
      halt()
      cancelAnimationFrame(raf)
      watcher.disconnect()
      sizes.disconnect()
      listen.abort()
      if (header) header.style.opacity = header.style.pointerEvents = ''
      free()
    },
  }
}
