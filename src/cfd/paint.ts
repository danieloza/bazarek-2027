import { MONTH, WEEK, YEAR } from './calendar'
import { amount, clock, day, month, quote, share, shortMonth } from './format'
import { inkOn, type Look } from './look'
import type { Asset, Candle } from './market'
import { clamp } from './math'
import { drawShape, type Frame, type Point, type Shape } from './shapes'
import type { Drawn, Signal } from './studies'
import { local, tr } from '../lang'

const QUIET = '#a9a6b8'
const DAY = 864e5
export type Tone = 'entry' | 'burn' | 'stop' | 'take' | 'order' | 'alert' | 'aim'
// Pozioma linia. Z etykietą (pin) jest przyciskiem nad wykresem, a bez niej podpis rysuje się na wykresie.
export type Line = {
  id: string
  price: number
  tone: Tone
  label?: string
  // Początek opisu, gdy poziom leży poza wykresem.
  far?: string
  // Podgląd czegoś, co jeszcze nie istnieje.
  soft?: boolean
  pin?: 'left' | 'right'
}
export type Scene = {
  asset: Asset
  step: number
  list: Candle[]
  // Kurs w tej klatce. Dojeżdża do nowego, zamiast skakać.
  price: number
  look: Look
  slot: number
  // O ile świec wykres jest cofnięty. Ujemne znaczy wolne miejsce na przyszłość.
  pan: number
  // Skala ustawiona ręcznie.
  range: { lo: number; hi: number } | null
  lines: Line[]
  studies: Drawn[]
  signals: Signal[]
  shapes: Shape[]
  chosen: string
  // Lewy górny róg, który zajmują przyciski kupna i sprzedaży.
  shade: { w: number; h: number }
  // Jeden z kilku wykresów naraz: opis świecy pokazuje się dopiero pod kursorem.
  small: boolean
  // Początek historii w treningu. Zamiast dat stoją wtedy numery dni, liczone od tej chwili.
  origin?: number
  // Czy rynek jest otwarty.
  open: boolean
  // Linia, którą gracz właśnie przesuwa.
  held: string
  // Szerokość przycisków skali w prawym dolnym rogu.
  foot: number
  // Górna krawędź karty zlecenia, które gracz stawia na wykresie. Zero, gdy jej nie ma.
  deck: number
}
export type Painted = { frame: Frame; spots: Map<string, Point> }

const nice = (raw: number) => {
  const power = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].find((k) => k * power >= raw * 0.9999)! * power
}
const paces = [
  ...[3e5, 9e5, 18e5, 36e5, 108e5, 216e5, 432e5, DAY, 2 * DAY, WEEK, 2 * WEEK],
  ...[1, 3, 6, 12, 24, 60, 120].map((n) => n * MONTH),
]
// Numer odcinka osi czasu, w którym leży chwila t. Od miesiąca wzwyż odcinki idą za kalendarzem.
const part = (t: number, pace: number) => {
  if (pace < MONTH) return Math.floor(t / pace)
  const day = new Date(t)
  return Math.floor((day.getUTCFullYear() * 12 + day.getUTCMonth()) / (pace / MONTH))
}
const year = (t: number) => String(new Date(t).getUTCFullYear())
export const nthDay = (t: number, origin: number) => tr`dzień ${Math.floor((t - origin) / DAY) + 1}`
// Która to świeca, słowami. Świece od dnia wzwyż zaczynają się o północy czasu uniwersalnego.
const named = (t: number, step: number, origin?: number) => {
  if (origin !== undefined) return nthDay(t, origin) + (step < DAY ? `, ${clock(t)}` : '')
  if (step < DAY) return `${day(t)}, ${clock(t)}`
  if (step < MONTH) return `${step === WEEK ? tr('tydzień od ') : ''}${day(t)} ${year(t)}`
  return step < YEAR ? `${month(t)} ${year(t)}` : year(t)
}
export const tones = (look: Look): Record<Tone, string> => ({
  entry: '#ffffff',
  burn: look.down,
  stop: look.down,
  take: look.up,
  order: '#7cc7ff',
  alert: '#ffd166',
  aim: '#ffffff',
})

// Rysuje jedną klatkę wykresu i zwraca przeliczniki razem z miejscami na etykiety.
export function paint(canvas: HTMLCanvasElement, scene: Scene, pointer: Point | null): Painted | undefined {
  const { asset, step, list, lines, price, look, shade, studies, small } = scene
  const { up, down, kind, back } = look
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h || !list.length) return
  // Wielkość pisma i wysokość etykiet wykres bierze ze stylów, więc maleje i rośnie razem z resztą gry.
  const css = getComputedStyle(canvas),
    u = parseFloat(css.fontSize) / 12,
    tall = (parseFloat(css.getPropertyValue('--pin')) || 23) * u,
    pitch = tall + 2 * u
  const dpr = Math.min(devicePixelRatio || 1, 2.5),
    W = Math.round(w * dpr),
    H = Math.round(h * dpr)
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  const g = canvas.getContext('2d')!
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  g.textBaseline = 'middle'
  const font = (weight: number, size = 12) =>
    (g.font = `${weight} ${size * u}px "Manrope Variable", sans-serif`)
  const relative = look.scale === 'percent',
    log = look.scale === 'log',
    smooth = kind === 'line' || kind === 'area'
  // Miesiące i lata wstecz cena bywała kilka razy wyższa albo tysiąc razy niższa, a oś musi pomieścić każdą.
  const peak = list.reduce((most, c) => Math.max(most, c.h), price * 1.01),
    least = list.reduce((least, c) => (c.c < least ? c.c : least), price),
    growth = (p: number, from: number) => {
      const change = (p / from - 1) * 100
      return (change > 0.004 ? '+' : '') + share(change, Math.abs(change) < 1000 ? 2 : 0)
    }
  font(700)
  const wide = (text: string) => g.measureText(text).width,
    gutter = Math.max(
      50 * u,
      18 * u +
        (relative ? Math.max(wide('+00,00%'), wide(growth(peak, least))) : wide(amount(peak, asset.digits))),
    ),
    right = w - gutter,
    floor = h - 21 * u

  // Wskaźniki pod ceną dostają własne pola, dopóki cena ma jeszcze miejsce.
  const wanted = studies.filter((study) => study.under),
    each = clamp((floor * Math.min(0.46, 0.21 * wanted.length)) / (wanted.length || 1), 34 * u, 96 * u),
    panes = wanted.slice(0, Math.max(0, Math.floor((floor - 125 * u) / each))),
    bottom = floor - each * panes.length,
    // Etykiety i przeciągane linie nie wchodzą pod kartę zlecenia.
    ground = scene.deck ? clamp(scene.deck - 4 * u, 40 * u, bottom) : bottom

  const last = list.length - 1,
    // Po oddaleniu do końca wszystkie świece wypełniają szerokość. Kilka lat to tylko kilka świec, więc zamiast
    // rosnąć bez końca, stają na środku.
    full = right - 12 * u,
    slot = Math.max(scene.slot * u, Math.min(full / list.length, 56 * u)),
    rim = 10 * u + Math.max(0, full - slot * list.length) / 2,
    edge = last - scene.pan,
    x = (i: number) => right - rim - (edge - i + 0.5) * slot,
    at = (px: number) => edge + 0.5 - (right - rim - px) / slot,
    from = clamp(Math.floor(at(0)), 0, last),
    to = clamp(Math.ceil(at(right)), 0, last)
  const head = { ...list[last], c: price }
  head.h = Math.max(head.h, price)
  head.l = Math.min(head.l, price)
  const candle = (i: number) => (i === last ? head : list[i])
  const seen: number[] = []
  for (let i = from; i <= to; i++) seen.push(i)

  // Skala logarytmiczna liczy na logarytmach cen, a procentowa tylko inaczej podpisuje oś.
  const F = log ? (p: number) => Math.log(Math.max(p, 1e-9)) : (p: number) => p,
    G = log ? Math.exp : (v: number) => v,
    base = list[from].c
  const words = (p: number) => (relative ? growth(p, base) : amount(p, asset.digits))

  // Opis świecy i nazwy wskaźników stoją u góry, obok przycisków albo pod nimi.
  const inside = !!pointer && pointer.x < right && pointer.y < floor
  const aimed = inside ? clamp(Math.round(at(pointer!.x)), 0, last) : last,
    c = candle(aimed)
  type Word = { text: string; ink: string; gap: number }
  const rows: Word[][] = []
  if (!small || inside) {
    const ink = c.c >= c.o ? up : down
    const values: [string, number][] = [
      ['O', c.o],
      ['H', c.h],
      ['L', c.l],
      ['C', c.c],
    ]
    rows.push([
      ...values.flatMap(([letter, v]): Word[] => [
        { text: letter, ink: QUIET, gap: 4 },
        { text: amount(v, asset.digits), ink, gap: 9 },
      ]),
      { text: `${c.c >= c.o ? '+' : ''}${share((c.c / c.o - 1) * 100)}`, ink, gap: 0 },
    ])
    for (const study of studies.filter((s) => !s.under)) {
      const values = study.lines
        .map(({ values, color }) => ({ v: values[aimed], color }))
        .filter(({ v }) => v !== undefined)
      rows.push([
        { text: study.title, ink: '#dddbe6', gap: 6 },
        ...values.map(({ v, color }) => ({
          text: amount(v!, asset.digits),
          ink: color === 'up' ? up : color === 'down' ? down : color,
          gap: 6,
        })),
      ])
    }
  }
  font(650, 11.5)
  const long = (row: Word[]) =>
      row.reduce((sum, { text, gap }) => sum + g.measureText(text).width + gap * u, 0),
    space = right - shade.w - 14 * u,
    beside = !rows.length || !shade.w || long(rows[0]) <= space,
    startX = shade.w && beside ? shade.w + 8 * u : 6 * u,
    startY = shade.w && !beside ? shade.h + 3 * u : 3 * u,
    room = right - startX - 6 * u
  // Krótkie opisy wskaźników łączą się w wiersze, żeby nie zabierać wykresowi wysokości.
  const legend: Word[][] = []
  rows.forEach((row, i) => {
    const previous = legend[legend.length - 1]
    if (i > 1 && long(previous) + long(row) + 14 * u <= room) {
      previous[previous.length - 1] = { ...previous[previous.length - 1], gap: 14 }
      previous.push(...row)
    } else legend.push([...row])
  })
  const crown = legend.length ? startY + legend.length * 17 * u : 0

  let top = -Infinity,
    low = Infinity
  for (const i of seen) {
    const c = candle(i)
    top = Math.max(top, smooth ? c.c : c.h)
    // Raz, w kwietniu 2020, ropa zeszła poniżej zera. Skala logarytmiczna tam nie sięga, więc knot tej świecy
    // biegnie do samego dołu.
    low = Math.min(low, smooth ? c.c : log && c.l <= 0 ? Math.min(c.o, c.c) : c.l)
  }
  let hi: number, lo: number
  if (scene.range) {
    hi = F(scene.range.hi)
    lo = F(scene.range.lo)
  } else {
    // Poziomy i wskaźniki rozciągają wykres, ale tylko do granicy, przy której świece są jeszcze czytelne.
    const span = top - low || price * 0.001
    let above = top,
      below = low
    const reach = (p: number, most: number) => {
      if (log && p <= 0) return
      if (p > top && p - top < span * most) above = Math.max(above, p)
      if (p < low && low - p < span * most) below = Math.min(below, p)
    }
    for (const line of lines) reach(line.price, line.tone === 'aim' || line.id === scene.held ? 3 : 1.1)
    for (const study of studies)
      if (!study.under)
        for (const { values } of study.lines)
          for (const i of seen) if (values[i] !== undefined) reach(values[i]!, 0.45)
    hi = F(above)
    lo = F(below)
    const pad = (hi - lo || Math.abs(hi) * 0.001) * 0.08
    hi += Math.max(pad, ((hi - lo) * Math.min(26 * u, bottom * 0.2)) / bottom)
    // Cena rosła czasem od prawie zera, a poniżej niego nie ma czego pokazywać.
    lo = below > 0 && !log ? Math.max(0, lo - pad) : lo - pad
    if (ground < bottom) lo = Math.min(lo, hi - ((hi - F(below)) * bottom) / (ground - 8 * u))
    // Przyciski w rogu nie zasłaniają świec: wykres schodzi pod nie tylko tyle, ile trzeba.
    const under = Math.max(shade.h, beside ? 0 : crown) + 6 * u
    let covered = -Infinity
    for (const i of seen)
      if (x(i) - slot / 2 < shade.w) covered = Math.max(covered, smooth ? candle(i).c : candle(i).h)
    if (covered > -Infinity && under < bottom * 0.5)
      hi = Math.max(hi, (F(covered) * bottom - under * lo) / (bottom - under))
  }
  if (!(hi > lo)) hi = lo + (Math.abs(lo) * 0.001 || 1)
  const y = (p: number) => ((hi - F(p)) / (hi - lo)) * bottom,
    value = (py: number) => G(hi - (py / bottom) * (hi - lo))

  const place = (t: number) => {
    const first = list[0].t,
      end = list[last].t
    if (t >= end) return last + (t - end) / step
    if (t <= first) return (t - first) / step
    let a = 0,
      b = last
    while (b - a > 1) {
      const m = (a + b) >> 1
      if (list[m].t <= t) a = m
      else b = m
    }
    return a + (t - list[a].t) / (list[b].t - list[a].t)
  }
  const frame: Frame = {
    u,
    right,
    bottom,
    floor,
    slot,
    x,
    at,
    y,
    value,
    across: (t) => x(place(t)),
    time(px, free) {
      const i = free ? at(px) : Math.round(at(px))
      if (i >= last) return list[last].t + (i - last) * step
      if (i <= 0) return list[0].t + i * step
      const a = Math.floor(i)
      return list[a].t + (i - a) * (list[a + 1].t - list[a].t)
    },
    lo: G(lo),
    hi: G(hi),
  }

  g.lineWidth = 1
  const line = (from: Point, to: Point, color: string, dash: number[] = []) => {
    g.strokeStyle = color
    g.setLineDash(dash)
    g.beginPath()
    g.moveTo(from.x, from.y)
    g.lineTo(to.x, to.y)
    g.stroke()
    g.setLineDash([])
  }
  const clip = (top: number, height: number) => {
    g.save()
    g.beginPath()
    g.rect(0, top, right, height)
    g.clip()
  }

  // Na osi pierwsza jest bieżąca cena, potem najbliższe jej poziomy, a podziałka ustępuje im wszystkim.
  const now = clamp(y(price), 10 * u, bottom - 10 * u),
    tags = [now],
    marks = new Map<Line, number>(),
    ranked = [...lines].sort(
      (a, b) =>
        +(b.id === scene.held) - +(a.id === scene.held) ||
        Math.abs(a.price - price) - Math.abs(b.price - price),
    )
  for (const level of ranked) {
    const real = y(level.price),
      near = Math.abs(real - now) < 22 * u ? now + (real < now ? -22 : 22) * u : real
    if ((level.soft && !level.pin) || real <= 0 || real >= bottom) continue
    if (tags.some((other) => Math.abs(other - near) < 21 * u)) continue
    tags.push(near)
    marks.set(level, near)
  }
  font(500, 11.5)
  const rungs: number[] = [],
    pace = 54 * u
  if (look.scale === 'log')
    // Odstęp zależy od miejsca na osi, bo na dole ta sama odległość to mniejsza kwota.
    for (let py = pace / 2; py < bottom; py += pace) {
      const gap = nice(Math.max(1e-9, value(py - pace / 2) - value(py + pace / 2)))
      const v = Math.round(value(py) / gap) * gap
      if (v > 0 && !rungs.some((other) => Math.abs(y(other) - y(v)) < 30 * u)) rungs.push(v)
    }
  else {
    const unit = relative ? base / 100 : 1,
      zero = relative ? base : 0,
      gap = nice((hi - lo) / unit / Math.max(2, bottom / pace)) * unit
    for (let k = Math.ceil((lo - zero) / gap); zero + k * gap < hi; k++)
      if (zero + k * gap >= 0 || low < 0) rungs.push(zero + k * gap)
  }
  for (const v of rungs) {
    const py = y(v)
    if (look.grid) line({ x: 0, y: py }, { x: right, y: py }, '#ffffff12')
    if (py < 7 * u || py > bottom - 6 * u || tags.some((other) => Math.abs(other - py) < 17 * u)) continue
    g.fillStyle = QUIET
    g.textAlign = 'left'
    g.fillText(words(v), right + 8 * u, py)
  }

  // Podziałka czasu: podpis stoi tam, gdzie zaczyna się nowa godzina, dzień, miesiąc albo rok. Noce i święta nie
  // mają świec. Wśród godzin wyróżnia się nowy dzień, a wśród miesięcy nowy rok.
  const usualGap = Math.max(step, (list[to].t - list[from].t) / Math.max(1, to - from)),
    tempo = paces.find((p) => p >= step && (p / usualGap) * slot > 80 * u) ?? paces[paces.length - 1],
    bigger = tempo < DAY ? DAY : tempo >= MONTH && tempo < YEAR ? YEAR : 0,
    // Świece dzienne zaczynają się o północy czasu uniwersalnego.
    local = (t: number) => (step >= DAY ? t : t - new Date(t).getTimezoneOffset() * 60_000)
  const shore = Math.min(right - 18 * u, w - scene.foot - 6 * u)
  let free = 0
  g.textAlign = 'center'
  for (const i of seen) {
    const { t } = list[i],
      own = local(t),
      // Pierwsza świeca nie ma poprzedniczki, ale podpis dostaje, jeśli sama zaczyna miesiąc albo rok.
      before = i ? local(list[i - 1].t) : own - 1,
      px = x(i)
    if (part(before, tempo) === part(own, tempo) || px < free || px > shore) continue
    const fresh = bigger > 0 && part(before, bigger) !== part(own, bigger),
      small = tempo < DAY ? clock : tempo < MONTH ? day : shortMonth,
      text =
        scene.origin !== undefined && (fresh || tempo >= DAY)
          ? nthDay(t, scene.origin)
          : tempo >= YEAR || (fresh && bigger === YEAR)
            ? year(own)
            : fresh
              ? day(t)
              : small(t),
      half = g.measureText(text).width / 2
    if (px - half < 2 * u || (scene.foot && px + half > shore)) continue
    free = px + half + 26 * u
    if (look.grid) line({ x: px, y: 0 }, { x: px, y: floor }, '#ffffff0c')
    g.fillStyle = fresh ? '#dddbe6' : QUIET
    g.fillText(text, px, h - 9 * u)
  }

  clip(0, bottom)
  // Strefa, w której przepada wkład.
  for (const level of lines) {
    if (level.tone !== 'burn') continue
    const limit = clamp(y(level.price), 0, bottom),
      below = level.price < price
    g.fillStyle = down + (level.soft ? '12' : '26')
    g.fillRect(0, below ? limit : 0, right, below ? bottom - limit : limit)
  }
  const ink = (color: Drawn['lines'][number]['color']) =>
    color === 'up' ? up : color === 'down' ? down : color
  // Linia wskaźnika przerywa się tam, gdzie nie ma wartości.
  const trace = (values: Drawn['lines'][number]['values'], height: (v: number) => number) => {
    let pen = false
    for (const i of seen) {
      const v = values[i]
      if (v === undefined) {
        pen = false
        continue
      }
      if (pen) g.lineTo(x(i), height(v))
      else g.moveTo(x(i), height(v))
      pen = true
    }
  }
  const curve = (study: Drawn, height: (v: number) => number, zero: number) => {
    for (const { values, color, look: way } of study.lines) {
      if (way === 'dots') {
        g.fillStyle = ink(color)
        for (const i of seen) {
          const v = values[i]
          if (v === undefined) continue
          g.beginPath()
          g.arc(x(i), height(v), clamp(slot * 0.16, 1.1 * u, 2.2 * u), 0, 7)
          g.fill()
        }
      } else if (way === 'bars')
        for (const i of seen) {
          const v = values[i]
          if (v === undefined) continue
          g.fillStyle = (v >= 0 ? up : down) + '99'
          g.fillRect(
            x(i) - slot * 0.34,
            Math.min(zero, height(v)),
            slot * 0.68,
            Math.max(1, Math.abs(height(v) - zero)),
          )
        }
      else {
        g.strokeStyle = ink(color)
        g.lineWidth = 1.5 * u
        g.lineJoin = 'round'
        g.beginPath()
        trace(values, height)
        g.stroke()
        g.lineWidth = 1
      }
    }
  }
  const covers = studies.filter((study) => !study.under)
  for (const study of covers) {
    if (!study.fill) continue
    const first = study.lines[0].values,
      end = study.lines[study.lines.length - 1].values,
      both = seen.filter((i) => first[i] !== undefined && end[i] !== undefined)
    if (both.length < 2) continue
    g.fillStyle = ink(study.lines[0].color) + '14'
    g.beginPath()
    both.forEach((i) => g.lineTo(x(i), y(first[i]!)))
    both.reverse().forEach((i) => g.lineTo(x(i), y(end[i]!)))
    g.fill()
  }
  if (smooth) {
    // Linia ma kolor wzrostu, gdy cena jest wyżej niż na początku widocznego odcinka.
    const tint = candle(to).c >= list[from].o ? up : down
    const path = new Path2D()
    seen.forEach((i) => path.lineTo(x(i), y(candle(i).c)))
    if (kind === 'area') {
      const under = new Path2D(path)
      under.lineTo(x(to), bottom)
      under.lineTo(x(from), bottom)
      const shine = g.createLinearGradient(0, Math.max(0, y(top)), 0, bottom)
      shine.addColorStop(0, tint + '66')
      shine.addColorStop(1, tint + '00')
      g.fillStyle = shine
      g.fill(under)
    }
    g.strokeStyle = tint
    g.lineWidth = 2 * u
    g.lineJoin = 'round'
    g.stroke(path)
    g.lineWidth = 1
  } else {
    const wick = Math.max(1, Math.min(1.5 * u, slot * 0.2))
    for (const i of seen) {
      const c = candle(i),
        start = y(Math.max(c.o, c.c)),
        size = Math.max(1.5, y(Math.min(c.o, c.c)) - start)
      g.fillStyle = c.c >= c.o ? up : down
      g.fillRect(x(i) - wick / 2, y(c.h), wick, Math.max(1.5, y(c.l) - y(c.h)))
      if (kind === 'bars') {
        // Kreska w lewo to otwarcie, a w prawo zamknięcie.
        g.fillRect(x(i) - slot * 0.38, y(c.o) - wick / 2, slot * 0.38, wick)
        g.fillRect(x(i), y(c.c) - wick / 2, slot * 0.38, wick)
        continue
      }
      const body = Math.max(1, slot * 0.68)
      g.beginPath()
      g.roundRect(x(i) - body / 2, start, body, size, Math.min(1.8 * u, size / 2, body / 3))
      g.fill()
    }
  }
  for (const study of covers) curve(study, y, bottom)
  // Strzałki strategii: w górę kupno, w dół sprzedaż.
  for (const { t, buy } of scene.signals) {
    const i = Math.round(place(t))
    if (i < from || i > to) continue
    const c = candle(i),
      tip = buy ? y(c.l) + 5 * u : y(c.h) - 5 * u,
      way = buy ? 1 : -1
    g.fillStyle = buy ? up : down
    g.strokeStyle = back
    g.lineWidth = 1.5 * u
    g.beginPath()
    g.moveTo(x(i), tip)
    g.lineTo(x(i) - 5.5 * u, tip + way * 10 * u)
    g.lineTo(x(i) + 5.5 * u, tip + way * 10 * u)
    g.closePath()
    g.stroke()
    g.fill()
    g.lineWidth = 1
  }
  for (const shape of scene.shapes) drawShape(g, frame, asset, shape, shape.id === scene.chosen, back)
  g.restore()
  g.lineWidth = 1
  g.textBaseline = 'middle'

  const tag = (py: number, text: string, color: string, limit = bottom) => {
    const middle = clamp(py, 10 * u, limit - 10 * u)
    g.fillStyle = color
    g.beginPath()
    g.roundRect(right + 2 * u, middle - 10 * u, gutter - 3 * u, 20 * u, 6 * u)
    g.fill()
    font(750)
    g.fillStyle = inkOn(color)
    g.textAlign = 'left'
    g.fillText(text, right + 8 * u, middle + 0.5)
  }

  // Pola wskaźników pod ceną.
  const scaleOf = (study: Drawn, start: number) => {
    let most = study.range?.[1] ?? -Infinity,
      least = study.range?.[0] ?? Infinity
    if (!study.range)
      for (const { values } of study.lines)
        for (const i of seen) {
          const v = values[i]
          if (v === undefined) continue
          most = Math.max(most, v)
          least = Math.min(least, v)
        }
    for (const guide of study.guides ?? []) {
      most = Math.max(most, guide)
      least = Math.min(least, guide)
    }
    if (!(most > least)) most = (least = Number.isFinite(least) ? least : 0) + 1
    const pad = (most - least) * 0.08,
      size = (most - least + 2 * pad) / each
    return {
      height: (v: number) => start + (most + pad - v) / size,
      worth: (py: number) => most + pad - (py - start) * size,
      digits: most - least > 20 ? 0 : asset.digits,
    }
  }
  panes.forEach((study, k) => {
    const start = bottom + k * each,
      { height, worth, digits } = scaleOf(study, start)
    line({ x: 0, y: start }, { x: w, y: start }, '#ffffff2e')
    font(500, 11)
    for (const guide of study.guides ?? []) {
      line({ x: 0, y: height(guide) }, { x: right, y: height(guide) }, '#ffffff2b', [3, 4])
      g.fillStyle = QUIET
      g.textAlign = 'left'
      if (guide) g.fillText(amount(guide), right + 8 * u, height(guide))
    }
    clip(start, each)
    curve(study, height, height(0))
    font(650, 11.5)
    g.textAlign = 'left'
    let px = 6 * u
    const row: [string, string][] = [
      [study.title, '#dddbe6'],
      ...study.lines
        .filter(({ values, look: way }) => way !== 'bars' && values[aimed] !== undefined)
        .map(({ values, color }): [string, string] => [amount(values[aimed]!, digits || 1), ink(color)]),
    ]
    for (const [text, color] of row) {
      g.fillStyle = color
      g.fillText(text, px, start + 10 * u)
      px += g.measureText(text).width + 6 * u
    }
    g.restore()
    if (inside && pointer!.y >= start && pointer!.y < start + each) {
      line({ x: 0, y: pointer!.y }, { x: right, y: pointer!.y }, '#ffffff66', [3, 4])
      tag(pointer!.y, amount(worth(pointer!.y), digits || 1), '#ffffff', floor)
    }
  })

  // Etykiety pozycji, zleceń i alarmów są zwykłymi przyciskami nad wykresem. Tu powstaje tylko miejsce
  // dla nich: tyle, ile mieści się jedna pod drugą.
  const left = (py: number) => (py - 12 * u < shade.h ? shade.w + 6 * u : 4 * u)
  // Obok przycisków etykiety mieszczą się tylko na szerokim wykresie, na wąskim stają pod nimi.
  const ceiling = right - shade.w > 230 * u ? (beside ? crown : 0) : Math.max(shade.h, crown)
  const spots = new Map<string, Point>()
  const column = (list: Line[], across: (py: number) => number) => {
    const fit = list.slice(0, Math.max(1, Math.floor((ground - ceiling) / pitch))),
      ys = fit.map((level) => clamp(y(level.price), ceiling + 13 * u, ground - 13 * u)),
      order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b])
    order.forEach((i, k) => {
      if (k) ys[i] = Math.max(ys[i], ys[order[k - 1]] + pitch)
    })
    order.reverse().forEach((i, k) => {
      ys[i] = Math.min(ys[i], k ? ys[order[k - 1]] - pitch : ground - tall / 2 - 1.5 * u)
    })
    fit.forEach((level, i) => spots.set(level.id, { x: across(ys[i]), y: ys[i] }))
    return ys
  }
  const taken = column(
    lines.filter((level) => level.pin === 'left'),
    left,
  )
  column(
    lines.filter((level) => level.pin === 'right'),
    () => right - 6 * u,
  )
  // Podpis poziomu trafia w najbliższe wolne miejsce po lewej, a gdy go nie ma, znika.
  const vacant = (want: number) => {
    for (let k = 0; k * 11 * u < bottom; k++)
      for (const py of [want + k * 11 * u, want - k * 11 * u])
        if (
          py >= ceiling + 12 * u &&
          py <= ground - 11 * u &&
          taken.every((other) => Math.abs(other - py) > 21.5 * u)
        )
          return py
  }
  const colors = tones(look),
    beyond = new Set<string>()
  for (const level of ranked) {
    const py = y(level.price),
      within = py > 0 && py < bottom,
      color = colors[level.tone],
      mark = marks.get(level)
    if (within)
      line(
        { x: 0, y: py },
        { x: right, y: py },
        color,
        level.tone === 'entry' ? [] : level.soft ? [2, 5] : [6, 4],
      )
    if (mark !== undefined) tag(mark, words(level.price), color)
    if (!level.label) continue
    // Z poziomów poza wykresem podpis ma tylko najbliższy w swoim rodzaju.
    const kin = level.tone + (py < 0)
    if (!within && beyond.has(kin)) continue
    if (!within) beyond.add(kin)
    const text = within
      ? level.label
      : (level.far ?? level.label) +
        (py < 0 ? tr(' wyżej, przy ') : tr(' niżej, przy ')) +
        quote(level.price, asset)
    font(650)
    const width = g.measureText(text).width,
      spot = vacant(clamp(py + (py > bottom / 2 ? -13 : 13) * u, ceiling + 14 * u, ground - 12 * u))
    if (spot === undefined) continue
    taken.push(spot)
    g.fillStyle = back + 'd9'
    g.beginPath()
    g.roundRect(left(spot), spot - 10 * u, width + 14 * u, 20 * u, 6 * u)
    g.fill()
    g.fillStyle = color
    g.textAlign = 'left'
    g.fillText(text, left(spot) + 7 * u, spot + 0.5)
  }

  // Na zamkniętym rynku cena stoi, więc jest szara i nie świeci.
  const tone = !scene.open ? '#a9a6b8' : head.c >= head.o ? up : down,
    py = y(price)
  if (py > 0 && py < bottom) {
    line({ x: 0, y: py }, { x: right, y: py }, tone + '99', [1, 5])
    if (x(last) < right) {
      g.fillStyle = tone + '40'
      g.beginPath()
      g.arc(x(last), py, 8 * u, 0, 7)
      if (scene.open) g.fill()
      g.fillStyle = scene.open ? 'white' : tone
      g.beginPath()
      g.arc(x(last), py, 3 * u, 0, 7)
      g.fill()
    }
  }
  tag(py, words(price), tone)

  // Opis świecy i wskaźników.
  font(650, 11.5)
  g.textAlign = 'left'
  legend.forEach((row, k) => {
    let px = startX
    const middle = startY + (8.5 + 17 * k) * u
    g.fillStyle = back + 'b3'
    g.beginPath()
    g.roundRect(px - 4 * u, middle - 8.5 * u, long(row) + 8 * u, 17 * u, 5 * u)
    g.fill()
    for (const { text, ink, gap } of row) {
      g.fillStyle = ink
      g.fillText(text, px, middle)
      px += g.measureText(text).width + gap * u
    }
  })

  if (!inside) return { frame, spots }
  line({ x: x(aimed), y: 0 }, { x: x(aimed), y: floor }, '#ffffff66', [3, 4])
  if (pointer!.y < bottom) {
    line({ x: 0, y: pointer!.y }, { x: right, y: pointer!.y }, '#ffffff66', [3, 4])
    tag(pointer!.y, words(value(pointer!.y)), '#ffffff')
  }
  font(700, 11.5)
  const moment = named(c.t, step, scene.origin),
    size = wide(moment) + 14 * u,
    start = clamp(x(aimed) - size / 2, 0, Math.min(right, w - scene.foot - 4 * u) - size)
  g.fillStyle = 'white'
  g.beginPath()
  g.roundRect(start, floor + 2 * u, size, 18 * u, 5 * u)
  g.fill()
  g.fillStyle = '#101015'
  g.textAlign = 'left'
  g.fillText(moment, start + 7 * u, floor + 11.5 * u)
  return { frame, spots }
}
