import type { Hours } from './feed'
import { isOpen, nextOpen, stretch } from './hours'
import {
  closePosition,
  entryFor,
  firstHit,
  fresh,
  LEAST,
  LEVERS,
  returnOf,
  START,
  triesOf,
  worth,
  type Account,
  type Closed,
  type Entry,
  type Position,
  type Round,
} from './ledger'
import { assetOf, assets, played, type Asset, type Span } from './market'
import { dice, lastUpTo } from './math'

// Trzystu wymyślonych graczy. Grają na tych samych kursach i według tych samych zasad co prawdziwy gracz.
// Ich ruchy wynikają z numeru gracza i miesiąca, więc każdy widzi tę samą historię, a z czasem tylko dochodzi nowa.
export const CROWD = 300
const names = [
  'Hossa',
  'Wektor',
  'Fala',
  'Mika',
  'Byk',
  'Neon',
  'Fin',
  'Puls',
  'Ryś',
  'Akcja',
  'Mewa',
  'Kosmos',
]
const HOUR = 36e5
// Ziarno losowania z napisu, własne dla każdego gracza.
function seedOf(text: string) {
  let seed = 2166136261
  for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
  return seed | 0
}
// Co ile sprawdzamy, czy cena nie wyrzuciła gracza z pozycji.
const GRID = 3e5
// Starsze ruchy zostają tylko w historii poszczególnych graczy.
const RECENT = 48 * HOUR

// Z karty innego gracza przychodzą tylko ostatnie ruchy, więc done i wins mówią, ile było wszystkich i z zyskiem.
// path to wyniki wszystkich zamknięć, też z karty. Kto gra w tej przeglądarce, ma je w closed.
export type Trader = Account & {
  nick: string
  platform?: string
  done?: number
  wins?: number
  path?: [end: number, pnl: number][]
}
type Plan = {
  asset: Asset
  long: boolean
  share: number
  lever: number
  time: number
  pause: number
  // Jak długo po otwarciu rynku gracz zamyka pozycję, która miała się skończyć w nocy.
  late: number
  sl?: number
  tp?: number
}
type Habit = {
  trader: Trader
  next: () => number
  play: (cash: number, t: number) => Plan
  // Pozycja czekająca na kurs godziny, której giełda jeszcze nie podała.
  plan?: Plan
  at: number
  until: number
  checked: number
}
// id: numer gracza na serwerze.
export type Move = { id?: number; nick: string; platform?: string; t: number } & (
  | { kind: 'open'; trade: Position }
  | { kind: 'close'; trade: Closed }
  | { kind: 'out' }
  // Kolejne podejście po wyzerowaniu rachunku.
  | { kind: 'again'; count: number }
)

export function crowd(round: Round, hours: Hours) {
  const knownOf = (asset: Asset) => hours.get(asset.pair ?? asset.id)
  // Do jakiej chwili ceny są już przesądzone. Dalej gracz czeka, bo inaczej każdy widz policzyłby inne ruchy.
  // Gdy znana jest ostatnia godzina sesji, cena stoi aż do następnej.
  function reach(asset: Asset) {
    const known = knownOf(asset)
    if (!known) return -Infinity
    const end = known.last + HOUR
    return asset.market && end >= stretch(asset.market, known.last).to
      ? nextOpen(asset.market, known.last)
      : end
  }
  // Kurs z początku godziny, bo ten już się nie zmieni.
  function fixed(asset: Asset, t: number) {
    const known = knownOf(asset)
    if (!known || t >= reach(asset)) return undefined
    if (known.times) return known.opens.get(known.times[lastUpTo(known.times, t)])
    // Pierwsze dwa dni rundy liczą się co cztery godziny. Pojedyncze godziny giełda krypto pamięta tylko z 30 dni,
    // więc ostatniego dnia miesiąca ranking przeliczyłby się inaczej.
    const size = t < round.from + 48 * HOUR ? 4 * HOUR : HOUR
    let hour = Math.floor(t / size) * size
    for (let i = 0; i < 12; i++, hour -= HOUR) {
      const price = known.opens.get(hour)
      if (price !== undefined) return price
    }
  }
  const grids = new Map<string, Map<number, number>>()
  function onGrid(asset: Asset, n: number) {
    let grid = grids.get(asset.id)
    if (!grid) grids.set(asset.id, (grid = new Map()))
    let price = grid.get(n)
    if (price === undefined) {
      price = fixed(asset, n * GRID)
      if (price !== undefined) grid.set(n, price)
    }
    return price
  }
  function* path(asset: Asset, from: number, to: number): Generator<Span> {
    for (let n = Math.floor(from / GRID) + 1; n * GRID <= to; n++) {
      const t = n * GRID
      // Poza sesją cena stoi, więc następny punkt jest dopiero po otwarciu.
      if (!isOpen(asset, t)) {
        n = Math.ceil(nextOpen(asset.market!, t) / GRID) - 1
        continue
      }
      const price = onGrid(asset, n)
      if (price === undefined) continue
      const opening = asset.market && stretch(asset.market, t).from > t - GRID
      yield opening ? { t, high: price, low: price, open: price } : { t, high: price, low: price }
    }
  }
  const coins = played.filter((asset) => asset.pair)
  const habits: Habit[] = Array.from({ length: CROWD }, (_, i) => {
    const next = dice((Math.abs(seedOf(round.id + '#' + i)) % 2147483645) + 1)
    const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)]
    // Ostrożni, zwyczajni i szaleni. Od tego zależy dźwignia, wkład i to, kto dotrwa do końca.
    const temper = next(),
      wild = temper > 0.76,
      calm = temper < 0.32
    const levers = calm ? LEVERS.slice(0, 3) : wild ? LEVERS.slice(4) : LEVERS.slice(2, 5)
    const [least, most] = calm ? [0.12, 0.45] : wild ? [0.1, 0.6] : [0.05, 0.3]
    const liked = Array.from({ length: 5 }, () => pick(played))
    const busy = 2.2 + next() * 9
    const mood = 0.35 + next() * 0.4
    const play = (cash: number, t: number): Plan => {
      // Gdy wszystkie ulubione rynki są zamknięte, na przykład w weekend, zostaje krypto.
      const open = liked.filter((asset) => isOpen(asset, t))
      const asset = pick(open.length ? open : coins),
        long = next() < mood,
        lever = pick(levers),
        size = next(),
        nerve = next(),
        time = HOUR * (0.12 + next() ** 3 * busy * (wild ? 3 : 1.6)),
        pause = HOUR * (0.1 + next() ** 2 * busy),
        guard = next(),
        goal = next(),
        late = next()
      // Szaleni stawiają czasem wszystko, dopóki nie mają czego bronić. Zwyczajni dopiero, gdy próbują się odegrać.
      const all = wild ? cash < START * 1.6 && nerve < 0.075 : !calm && cash < START * 0.45 && nerve < 0.05
      return {
        asset,
        long,
        lever: all ? LEVERS[LEVERS.length - 1] : lever,
        // Kto uzbierał dużo, zaczyna bronić wyniku.
        share: all ? 1 : (least + (most - least) * size ** 1.6) * (cash > START * 2.5 ? 0.4 : 1),
        time,
        pause,
        late,
        sl: wild || all ? undefined : guard < 0.4 ? -0.5 : guard < 0.55 ? -0.25 : undefined,
        tp: goal < 0.3 ? 1 : goal < 0.5 ? 0.5 : undefined,
      }
    }
    const nick = names[(Math.floor(i / 25) + (i % 25) * 5) % names.length] + '_' + (i + 1)
    return {
      trader: { ...fresh(round, round.from), nick },
      next,
      play,
      at: round.from + HOUR * (8 + next() * 16),
      until: 0,
      checked: 0,
    }
  })
  const moves: Move[] = []

  // Nocą prawie nikt nie gra. Ruch wypadający między pierwszą a siódmą zwykle czeka do rana.
  const awake = (t: number, next: () => number) => {
    const hour = ((t - round.from) / HOUR) % 24,
      patient = next(),
      late = next()
    return hour > 1 && hour < 7 && patient < 0.88 ? t + (7 - hour + late * 2.5) * HOUR : t
  }

  function step(habit: Habit, now: number, since: number) {
    const note = (move: Move) => {
      if (move.t >= since) moves.push(move)
    }
    for (;;) {
      const { trader } = habit,
        { nick } = trader
      const [open] = trader.open
      if (open) {
        const asset = assetOf(open.asset),
          to = Math.min(now, habit.until, reach(asset) - 1)
        const hit = firstHit(open, path(asset, habit.checked, to))
        habit.checked = Math.max(habit.checked, to)
        if (!hit && now < habit.until) return
        const mid = hit ? hit.mid : fixed(asset, habit.until)
        if (mid === undefined) return
        const end = hit ? hit.t : habit.until
        habit.trader = { ...closePosition(trader, open.id, mid, end, hit ? hit.why : 'hand'), nick }
        note({ kind: 'close', nick, t: end, trade: habit.trader.closed[0] })
        if (habit.trader.out) note({ kind: 'out', nick, t: end + 1 })
        continue
      }
      if (trader.out || now < habit.at || habit.at >= round.to) return
      const t = habit.at
      const plan = (habit.plan ??= habit.play(trader.cash, t))
      const mid = fixed(plan.asset, t),
        missing = !knownOf(plan.asset)
      // Kurs tej godziny dopiero przyjdzie, więc gracz czeka. Bez żadnych kursów odpuszcza pozycję.
      if (mid === undefined && !missing) return
      habit.plan = undefined
      habit.at = awake(t + plan.time + plan.pause, habit.next)
      if (mid === undefined) continue
      const stake =
        plan.share === 1 ? trader.cash : Math.max(LEAST, Math.round((trader.cash * plan.share) / 10) * 10)
      if (stake > trader.cash) continue
      const position: Position = {
        id: nick + '-' + trader.closed.length,
        asset: plan.asset.id,
        long: plan.long,
        stake,
        lever: plan.lever,
        entry: entryFor({ asset: plan.asset.id, long: plan.long }, mid),
        at: t,
        seen: t,
        sl: plan.sl,
        tp: plan.tp,
      }
      habit.trader = {
        ...trader,
        cash: Math.round((trader.cash - stake) * 100) / 100,
        open: [position],
      }
      const end = t + plan.time
      habit.until = Math.min(
        isOpen(plan.asset, end) ? end : nextOpen(plan.asset.market!, end) + plan.late * HOUR,
        round.to,
      )
      habit.checked = t
      note({ kind: 'open', nick, t, trade: position })
    }
  }

  return {
    // Dolicza graczy od numeru first, dopóki starczy czasu. Zwraca numer, od którego trzeba kontynuować.
    advance(now: number, first = 0, budget = Infinity) {
      const stop = performance.now() + budget,
        to = Math.min(now, round.to)
      for (let i = first; i < habits.length; i++) {
        step(habits[i], to, to - RECENT)
        if (performance.now() > stop) return i + 1
      }
      return habits.length
    },
    traders: () => habits.map((h) => h.trader),
    // Najnowsze pasujące ruchy, od ostatniego.
    latest(count: number, wanted: (move: Move) => boolean) {
      moves.sort((a, b) => a.t - b.t)
      const found: Move[] = []
      for (let i = moves.length - 1; i >= 0 && found.length < count; i--)
        if (wanted(moves[i])) found.push(moves[i])
      return found
    },
  }
}
export type Crowd = ReturnType<typeof crowd>
export type Pulse = { long: number; short: number; trades: number }
// Ilu graczy stawia teraz na wzrost i na spadek, i ile pozycji otworzyli przez ostatnią dobę.
export function pulseOf(accounts: Account[], now: number) {
  const found = new Map<string, Pulse>(assets.map((a) => [a.id, { long: 0, short: 0, trades: 0 }]))
  for (const { open, closed } of accounts) {
    for (const p of open) found.get(p.asset)![p.long ? 'long' : 'short']++
    for (const p of [...open, ...closed]) if (p.at > now - 24 * HOUR) found.get(p.asset)!.trades++
  }
  return found
}

export type Row = {
  id?: number
  nick: string
  platform?: string
  self: boolean
  value: number
  result: number
  out?: number
  // Które to podejście w tej rundzie.
  tries: number
  trades: number
  busy: boolean
  // Tylko na serwerze: ile gracz ma już z tego, co daje miejsce w rankingu.
  entry?: Entry
}
// Ranking po zwrocie. Wyzerowani są na końcu, a kto odpadł później, stoi wyżej.
export const rank = (rows: Row[]) =>
  rows.sort((a, b) =>
    a.out || b.out ? (b.out ?? Infinity) - (a.out ?? Infinity) || b.result - a.result : b.result - a.result,
  )
export function rowOf(trader: Trader, mid: (asset: Asset) => number | undefined, self = false): Row {
  const value = worth(trader, mid),
    tries = triesOf(trader)
  return {
    nick: trader.nick,
    self,
    value,
    result: returnOf(value, tries),
    out: trader.out,
    tries,
    trades: trader.closed.length + trader.open.length,
    busy: !!trader.open.length,
  }
}
