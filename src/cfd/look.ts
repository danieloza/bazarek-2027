import { load, store } from '../model'
import { MONTH, WEEK, YEAR } from './calendar'
import { assets, groups, offered, type Group } from './market'
import { clamp } from './math'
import { readPile, readSeats, usualPile, usualSeats, type Block, type Seats } from './tiles'
import { strategies, studies, studyOf, type Chosen, type StrategyKind, type Template } from './studies'
import { words } from '../lang'

// Ustawienia gry, które gracz zmienia sam. Zapisują się w tej przeglądarce.
export const kinds = words({ candles: 'Świece', bars: 'Słupki', line: 'Linia', area: 'Obszar' })
export type Kind = keyof typeof kinds
// Czas jednej świecy: milisekundy, skrót na przycisku i pełna nazwa.
export const intervals: [string, string, string][] = words([
  ['60000', '1m', '1 minuta'],
  ['300000', '5m', '5 minut'],
  ['900000', '15m', '15 minut'],
  ['3600000', '1h', '1 godzina'],
  ['14400000', '4h', '4 godziny'],
  ['86400000', '1D', '1 dzień'],
  [String(WEEK), '1W', '1 tydzień'],
  [String(MONTH), '1MN', '1 miesiąc'],
  [String(YEAR), '1R', '1 rok'],
])
export const inks = words([
  { name: 'Limonkowy i różowy', up: '#d0ff63', down: '#ffa1d6' },
  { name: 'Zielony i czerwony', up: '#2fd07f', down: '#ff5d67' },
  { name: 'Niebieski i pomarańczowy', up: '#5cb8ff', down: '#ffab40' },
  { name: 'Biały i szary', up: '#ffffff', down: '#8f8ca0' },
])
export const backs: [string, string][] = words([
  ['#101015', 'Czarne'],
  ['#1c1d24', 'Grafitowe'],
  ['#0f1830', 'Granatowe'],
  ['#0c211d', 'Zielone'],
])
export const sizes: [number, string][] = words([
  [0.88, 'Mała'],
  [1, 'Domyślna'],
  [1.15, 'Duża'],
  [1.3, 'Największa'],
])
export const panels = words({
  assets: 'Instrumenty',
  ticket: 'Zlecenie',
  mine: 'Twoje pozycje',
  rank: 'Ranking',
  moves: 'Ruchy graczy',
  quick: 'Kup i sprzedaj na wykresie',
  tools: 'Narzędzia do rysowania',
})
export type Panel = keyof typeof panels
export const plans = words({ usual: 'Domyślny', tall: 'Pionowy', flat: 'Poziomy' })
export type Plan = keyof typeof plans
export const scales = words({ linear: 'Zwykła', log: 'Logarytmiczna', percent: 'Procentowa' })
export type Scale = keyof typeof scales
// Co można schować z wykresu bez usuwania.
export const layers = words({
  shapes: 'Rysunki',
  studies: 'Wskaźniki',
  trades: 'Pozycje i zlecenia',
  alerts: 'Alarmy cenowe',
})
export type Layer = keyof typeof layers
export const counts = [1, 2, 4] as const
export type Count = (typeof counts)[number]
export type Cell = { asset: string; step: string }

// Lista instrumentów: kolumny, które gracz wybrał, ich kolejność i okres zmiany.
export const columns = words({
  price: 'Kurs',
  change: 'Zmiana',
  bid: 'Bid',
  ask: 'Ask',
  spread: 'Spread',
  low: 'Min',
  high: 'Max',
})
export type Column = keyof typeof columns
export const periods: [number, string, string][] = words([
  [1, '1D', 'od poprzedniego zamknięcia'],
  [7, '1W', 'przez tydzień'],
  [30, '1MN', 'przez miesiąc'],
  [90, '3MN', 'przez trzy miesiące'],
])
export const sorts = words({
  all: 'Wszystkie',
  stars: 'Ulubione',
  hot: 'Hot',
  mood: 'Sentyment',
  popular: 'Popularne',
})
export type Sort = keyof typeof sorts | Group
export type Watch = { order: Column[]; shown: Column[]; days: number }
export const usualWatch: Watch = {
  order: Object.keys(columns) as Column[],
  shown: ['price', 'change'],
  days: 1,
}

export type Look = {
  kind: Kind
  up: string
  down: string
  back: string
  grid: boolean
  // Miejsce na jedną świecę, w pikselach projektu.
  slot: number
  size: number
  // Wysokość paneli pod wykresem, w pikselach projektu.
  low: number
  // Panele, które gracz schował.
  off: Panel[]
  // Gdzie stoją kafelki: wokół wykresu, a w układzie poziomym i na telefonie w jednej kolejce.
  seats: Seats
  pile: Block[]
  // Zlecenie widać cały czas. Bez tego wysuwa się przy transakcji.
  pin: boolean
  scale: Scale
  plan: Plan
  // Ile wykresów naraz i co jest na każdym z nich. Pierwszy jest tym jedynym, gdy wykres jest jeden.
  count: Count
  cells: Cell[]
  studies: Chosen[]
  strategy: StrategyKind | ''
  // Własne szablony wskaźników.
  sets: Template[]
  hide: Layer[]
  // Boczny pasek zostaje rozwinięty.
  rail: boolean
  magnet: boolean
  // Narzędzie zostaje w ręku po narysowaniu.
  keep: boolean
  // Rysunków nie da się ruszyć.
  lock: boolean
  stars: string[]
  sort: Sort
  watch: Watch
}

const KEY = 'cfd-wyglad'
export const usual: Look = {
  kind: 'candles',
  up: inks[0].up,
  down: inks[0].down,
  back: backs[0][0],
  grid: true,
  slot: 8.5,
  size: 1,
  low: 250,
  off: [],
  seats: usualSeats,
  pile: usualPile,
  pin: false,
  scale: 'linear',
  plan: 'usual',
  count: 1,
  cells: ['BTC', 'HLGOLD', 'SPX', 'EURPLN'].map((asset) => ({ asset, step: '60000' })),
  studies: [],
  strategy: '',
  sets: [],
  hide: [],
  rail: false,
  magnet: false,
  keep: false,
  lock: false,
  stars: [],
  sort: 'all',
  watch: usualWatch,
}
// „Przywróć domyślne” w panelu „Wygląd” nie rusza wskaźników, szablonów, ulubionych ani układu wykresów.
export const plain = (({
  kind,
  up,
  down,
  back,
  grid,
  slot,
  size,
  low,
  off,
  seats,
  pile,
  pin,
  scale,
  plan,
}: Look) => ({
  kind,
  up,
  down,
  back,
  grid,
  slot,
  size,
  low,
  off,
  seats,
  pile,
  pin,
  scale,
  plan,
}))(usual)
export const fitSlot = (slot: number) => clamp(slot, 2.2, 32)
export const fitLow = (low: number) => clamp(low, 96, 560)
export const saveLook = (look: Look) => store(KEY, look)

const fits = <T>(value: unknown, list: readonly T[], other: T): T =>
  list.includes(value as T) ? (value as T) : other
const only = <T>(value: unknown, list: readonly T[]): T[] =>
  Array.isArray(value) ? list.filter((item) => value.includes(item)) : []
const isStep = (step: unknown) => intervals.some(([id]) => id === step)
const chosen = (value: unknown): Chosen[] =>
  Array.isArray(value)
    ? value
        .filter((item: Chosen) => item && item.kind in studies && Array.isArray(item.params))
        .slice(0, 8)
        .map(({ kind, params }: Chosen) => ({
          kind,
          params: studyOf(kind).params.map((p, i) => clamp(Number(params[i]) || p.value, p.least, p.most)),
        }))
    : []

// Wykres wycofanego instrumentu pokazuje jego następcę.
const instead: Record<string, string> = { XAU: 'HLGOLD', XAG: 'HLSILVER', OIL: 'HLCL' }

export function readLook(): Look {
  // Wcześniej był jeden wykres, a jego świeca i instrument leżały osobno.
  const old = load<Partial<Look> & { step?: string }>(KEY, {}),
    kept = { ...usual, ...old }
  const color = (value: string, other: string) => (/^#[\da-f]{6}$/i.test(value) ? value : other)
  const cells = usual.cells.map((cell, i) => {
    const own = Array.isArray(old.cells) ? old.cells[i] : undefined,
      asset = own?.asset ?? (i ? undefined : load<string>('cfd-instrument', cell.asset)),
      step = own?.step ?? (i ? undefined : old.step)
    return {
      asset: offered.some((a) => a.id === asset) ? asset! : (instead[asset ?? ''] ?? cell.asset),
      step: isStep(step) ? step! : cell.step,
    }
  })
  const watch = { ...usualWatch, ...kept.watch },
    names = usualWatch.order,
    order = Array.isArray(watch.order) ? watch.order.filter((name) => names.includes(name)) : []
  return {
    ...usual,
    kind: kept.kind in kinds ? kept.kind : usual.kind,
    up: color(kept.up, usual.up),
    down: color(kept.down, usual.down),
    back: fits(
      kept.back,
      backs.map(([id]) => id),
      usual.back,
    ),
    grid: kept.grid !== false,
    slot: fitSlot(Number(kept.slot) || usual.slot),
    size: fits(
      kept.size,
      sizes.map(([n]) => n),
      usual.size,
    ),
    low: fitLow(Number(kept.low) || usual.low),
    off: only(kept.off, Object.keys(panels) as Panel[]),
    seats: readSeats(old.seats),
    pile: readPile(old.pile),
    pin: kept.pin === true,
    scale: kept.scale in scales ? kept.scale : usual.scale,
    plan: kept.plan in plans ? kept.plan : usual.plan,
    count: fits(kept.count, counts, 1),
    cells,
    studies: chosen(kept.studies),
    strategy: kept.strategy in strategies ? kept.strategy : '',
    sets: Array.isArray(kept.sets)
      ? kept.sets
          .filter((set) => set && typeof set.name === 'string')
          .slice(0, 12)
          .map((set) => ({ name: set.name.slice(0, 24), studies: chosen(set.studies) }))
      : [],
    hide: only(kept.hide, Object.keys(layers) as Layer[]),
    rail: kept.rail === true,
    magnet: kept.magnet === true,
    keep: kept.keep === true,
    lock: kept.lock === true,
    stars: only(
      kept.stars,
      assets.map((a) => a.id),
    ),
    sort: kept.sort in sorts || groups.includes(kept.sort as Group) ? kept.sort : 'all',
    watch: {
      order: [...order, ...names.filter((name) => !order.includes(name))],
      shown: only(watch.shown, names),
      days: fits(
        watch.days,
        periods.map(([n]) => n),
        1,
      ),
    },
  }
}

// Czarny albo biały napis, zależnie od tego, który lepiej widać na danym kolorze.
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#101015' : '#ffffff'
}
