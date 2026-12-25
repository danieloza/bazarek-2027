import type { Program } from './gl'
import { shape } from './gl'
import { clamp, eout, lerp, model, project, seg, smooth, track, type Mat4, type Vec3 } from './math'
import { INK, LAYOUT, LIME, mesh, PINK, type Color } from './mesh'

// Żywe tło pierwszego ekranu: wykres świecowy, który nadlatuje zza strumienia, okrąża go i tonie w wirze.

// Tor od wejścia zza ekranu do środka wiru. Kolumny: kolejny punkt, kąt wokół strumienia w stopniach
// (90 to przód, 270 tył), odległość od środka, wysokość, wielkość świec i to, jak mocno skacze cena.
const WIDE = [
  [0, 351, 25, 1.2, 1, 0.6],
  [1, 346, 17.3, 1.9, 1, 0.6],
  [2, 333, 14.7, 2.45, 1, 0.62],
  [3, 312, 12.3, 2, 1, 0.85],
  [4, 282, 10.9, 1.3, 1, 1.1],
  [5, 253, 8.7, 1.1, 1, 1],
  [6, 217, 6.4, 0.7, 1, 0.85],
  [7, 185, 5.1, 0.1, 1, 0.65],
  [8, 155, 4.2, 0.1, 0.96, 0.5],
  [9, 128, 3.2, 0.95, 0.88, 0.4],
  [10, 75, 2.4, 0.5, 0.72, 0.3],
  [11, 0, 1.6, 0.1, 0.54, 0.2],
  [12, -90, 0.9, -0.3, 0.36, 0.1],
  [13, -180, 0.35, -0.8, 0.2, 0],
]
// Na pionowym ekranie moneta stoi z prawej, a hasło u góry, więc wykres idzie niżej i ciaśniej.
const TALL = [
  [0, 330, 14, -0.6, 1, 0.75],
  [1, 312, 11, -0.6, 1, 0.75],
  [2, 292, 9.6, -0.6, 1, 0.65],
  [3, 270, 8.6, -0.75, 1, 0.6],
  [4, 245, 7.9, -1.3, 1, 0.65],
  [5, 220, 7.2, -2, 1, 0.75],
  [6, 195, 6.4, -2.3, 1, 0.75],
  [7, 172, 5.4, -2.1, 1, 0.65],
  [8, 153, 4.5, -0.9, 0.96, 0.5],
  [9, 130, 3.4, 0.9, 0.88, 0.4],
  [10, 75, 2.4, 0.5, 0.72, 0.3],
  [11, 0, 1.6, 0.1, 0.54, 0.2],
  [12, -90, 0.9, -0.3, 0.36, 0.1],
  [13, -180, 0.35, -0.8, 0.2, 0],
]
const GAP = 0.56
// Tyle świec na sekundę wpada w wir.
const FLOW = 0.8
// Co tyle miejsc zamiast świec płynie znak Bazarka.
const MARK = 34
// Te same punkty co w logo w nagłówku, w polu 42 na 32.
const SIGN = [
  [
    [4, 26],
    [16, 11],
    [24, 21],
    [38, 4],
  ],
  [
    [25, 5],
    [38, 4],
    [37.5, 17],
  ],
]
const STEPS = 260
// Na tylu krokach toru łagodnie narasta ominięcie napisu.
const BEND = 16

type Place = { p: Vec3; turn: number; size: number; jump: number }
type View = { PV: Mat4; depth: (p: Vec3) => number; tall: number }
type Moment = { shown: number; idle: number; aspect: number; mx: number; my: number; hand: number }
// Napis na obrazie: lewo, góra, prawo, dół, w zakresie od -1 do 1.
export type Quiet = readonly [number, number, number, number]

// Dzieli tor na równe odcinki. Mniejsze świece stoją gęściej.
function route({ PV, tall }: View, quiet: Quiet[]) {
  const raw = Array.from({ length: STEPS + 1 }, (_, i) => {
    const s = (i / STEPS) * (WIDE.length - 1),
      narrow = track(TALL, s)
    const [angle, far, high, size, jump] = track(WIDE, s).map((v, k) => lerp(v, narrow[k], tall))
    const a = (angle * Math.PI) / 180
    return { p: [Math.cos(a) * far, high, Math.sin(a) * far] as Vec3, turn: -a, size, jump }
  }).reverse()
  // W węższym oknie pętla ściska się, żeby nie uciec za lewą krawędź.
  const squeeze = Math.min(
    1,
    ...raw.map(({ p }) => {
      const mid = project(PV, [0, p[1], p[2]])[0],
        reach = mid - project(PV, p)[0]
      return p[0] < 0 && reach > 0 ? (mid + 0.95) / reach : 1
    }),
  )
  for (const { p } of raw) if (p[0] < 0) p[0] *= squeeze
  // Tor omija napisy zawsze z jednej strony: tej, po której i tak przechodzi.
  const seen = raw.map(({ p, jump, size }) => {
    const [x, y] = project(PV, p),
      unit = project(PV, [p[0], p[1] + 1, p[2]])[1] - y
    // Tyle miejsca zajmuje w pionie najwyższa świeca z knotem.
    return { x, y, unit, room: (0.2 + 0.6 * size + 1.3 * jump) * unit }
  })
  const beside = seen.filter(({ x }) => quiet.some(([left, , right]) => x > left && x < right)),
    middle = quiet.reduce((sum, [, top, , bottom]) => sum + (top + bottom) / 2, 0) / quiet.length,
    side = beside.reduce((sum, { y }) => sum + y - middle, 0) < 0 ? -1 : 1
  const need = seen.map(({ x, y, unit, room }) => {
    const edges = quiet
      .filter(([left, , right]) => x > left - 0.08 && x < right + 0.08)
      .map(([, top, , bottom]) => (side > 0 ? top : bottom) * side + room)
    return Math.max(0, ...edges.map((edge) => edge - y * side)) / unit
  })
  // Zapas rozlany na sąsiednie punkty, a potem uśredniony, nigdzie nie spada poniżej potrzebnego.
  const spread = (list: number[], join: (part: number[]) => number) =>
    list.map((_, i) => join(list.slice(Math.max(0, i - BEND), i + BEND + 1)))
  const wide = spread(need, (part) => Math.max(...part)),
    eased = spread(wide, (part) => part.reduce((a, b) => a + b) / part.length)
  raw.forEach(({ p }, i) => (p[1] += eased[i] * side))
  const length = [0]
  for (let i = 1; i < raw.length; i++) {
    const [a, b] = [raw[i - 1], raw[i]]
    length.push(length[i - 1] + Math.hypot(...b.p.map((v, k) => v - a.p[k])) / ((a.size + b.size) / 2))
  }
  const total = length[STEPS] / GAP
  let last = 0
  // Miejsce świecy, licząc od środka wiru.
  const at = (slot: number): Place => {
    const want = clamp(slot * GAP, 0, length[STEPS])
    if (length[last] > want) last = 0
    while (last < STEPS - 1 && length[last + 1] < want) last++
    const [a, b] = [raw[last], raw[last + 1]],
      k = seg(want, length[last], length[last + 1])
    return {
      p: a.p.map((v, i) => lerp(v, b.p[i], k)) as Vec3,
      turn: lerp(a.turn, b.turn, k),
      size: lerp(a.size, b.size, k),
      jump: lerp(a.jump, b.jump, k),
    }
  }
  return { at, total }
}

// Cena jest zawsze ta sama dla tej samej świecy, więc wykres płynie, a nie miga.
const price = (i: number) =>
  0.5 * Math.sin(i * 0.23) + 0.3 * Math.sin(i * 0.71 + 1.3) + 0.9 * (chance(i) - 0.5)
const chance = (i: number) => {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}

export function train(gl: WebGL2RenderingContext, object: Program) {
  const make = (size: Vec3, color: Color, cut: number) => {
    const m = mesh()
    m.box([0, 0, 0], size, color, { cut })
    return shape(gl, m.data(), LAYOUT)
  }
  const bodies = [LIME, PINK].map((color) => make([0.4, 1, 0.4], color, 0.14)),
    wick = make([0.07, 1, 0.07], INK, 0)
  const drawn = mesh()
  for (const points of SIGN)
    drawn.line(
      points.map(([x, y]) => [(x - 21) / 18.5, (15.2 - y) / 18.5] as const),
      2.8 / 18.5,
      0.42,
      INK,
      LIME,
    )
  const sign = shape(gl, drawn.data(), LAYOUT)
  let path: ReturnType<typeof route> | undefined

  const put = (part: ReturnType<typeof shape>, { p, turn, size }: Place, middle: number, height: number) => {
    const m = model([p[0], middle, p[2]], turn, 0, 0, size)
    for (const k of [4, 5, 6]) m[k] *= height / size
    object.mat('uM', m)
    gl.bindVertexArray(part.vao)
    gl.drawArrays(gl.TRIANGLES, 0, part.count)
  }

  return {
    // Układa tor na nowo dla podanego obrazu i napisów.
    lay(view: View, quiet: Quiet[]) {
      path = route(view, quiet)
    },
    // pull: ile wykresu wciągnęło już przewijanie.
    draw(view: View, { shown, idle, aspect, mx, my, hand }: Moment, pull: number) {
      if (!path) return
      const { at, total } = path
      const flow = idle * FLOW,
        first = Math.ceil(flow),
        late = total * (1 - eout(seg(shown, 0.3, 2.4))),
        gone = (total + 1) * pull
      for (let i = first; i <= flow + total; i++) {
        const slot = i - flow + late - gone
        if (slot < 0 || slot > total) continue
        const place = at(slot)
        const [x, y] = project(view.PV, place.p)
        if (Math.abs(x) > 1.15) continue
        // Świece pod kursorem wstają, jakby kurs nagle ruszył.
        const wake = hand * (1 - smooth(seg(Math.hypot((x - mx) * aspect, y - my), 0.04, 0.42)))
        const from = price(i),
          to = price(i + 1),
          up = to > from
        const { jump, size } = place
        const middle = place.p[1] + ((from + to) / 2) * jump + 0.3 * wake * size
        const body = (0.24 + 1.25 * Math.abs(to - from) * lerp(0.35, 1, jump) + 0.8 * wake) * size
        place.turn += 0.9 * wake
        const top = (0.1 + 0.4 * chance(i)) * lerp(0.6, 1, jump),
          low = (0.1 + 0.4 * chance(i + 0.5)) * lerp(0.6, 1, jump)
        // Dalekie świece bledną w tle, tak jak w powietrzu.
        const near = 1 - 0.3 * smooth(seg(view.depth(place.p), 0.95, 1.5))
        object.set('uMood', 1, near, 1)
        const spot = ((i % MARK) + MARK) % MARK
        if (spot < 3) {
          if (spot !== 1) continue
          const sway = idle * 0.7 + i
          const m = model(
            [place.p[0], middle, place.p[2]],
            0.4 * Math.sin(sway) + 6.28 * smooth(wake),
            -0.2,
            0.08 * Math.cos(sway),
            0.78 * size,
          )
          object.mat('uM', m)
          gl.bindVertexArray(sign.vao)
          gl.drawArrays(gl.TRIANGLES, 0, sign.count)
          continue
        }
        put(bodies[up ? 0 : 1], place, middle, body)
        put(wick, place, middle + ((top - low) / 2) * size, body + (top + low) * size)
      }
    },
  }
}
