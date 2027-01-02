import { agree, ask as askServer, GUEST, konto, live, serverKey } from '../konto'
import { load, percent, store, STORE } from '../model'
import { plural } from '../season'
import { demo } from '../demo'
import { sample } from '../stage'
import {
  dayStats,
  feedDelay,
  feedStatus,
  history,
  hurry,
  insist,
  keptHours,
  offline,
  learnHours,
  listen,
  livePrice,
  priceTime,
  sources,
  takeRanges,
  trail,
  type Hours,
  type Status,
} from './feed'
import { dollars, gain, lever, monthName, quote, when } from './format'
import { isOpen, markets, nextOpen, quick, stretch, type Market } from './hours'
import {
  advance,
  again,
  bill,
  closePosition,
  ENTRY,
  entryFor,
  entryOf,
  firstTouch,
  fresh,
  guardPosition,
  isStop,
  lackOf,
  levelFor,
  nearest,
  openPosition,
  placeOrder,
  profit,
  returnOf,
  roundAt,
  roundOf,
  shareAt,
  shiftOrder,
  triesOf,
  worth,
  type Account,
  type Alert,
  type Closed,
  type Entry,
  type Guard,
  type Mid,
  type Order,
  type Pending,
  type Position,
  type Reason,
  type Round,
} from './ledger'
import { assetOf, assets, type Asset, type Candle, type Span } from './market'
import { holdOf, marks, markValue, robotOf, ROBOT_STEP, type Mark, type MarkId } from './marks'
import { clamp } from './math'
import { noticesOf } from './notices'
import { passKey } from './pass'
import { createRemote } from './remote'
import {
  crowd,
  CROWD,
  pulseOf,
  rank,
  rowOf,
  type Crowd,
  type Move,
  type Pulse,
  type Row,
  type Trader,
} from './rivals'
import type { Pal } from './mail'
import {
  isDeal,
  RULES,
  type Card,
  type Me,
  type Mine,
  type News,
  type PublicMove,
  type Refusal,
  type Standing,
  type Step,
  type Table,
  type Waiting,
} from './wire'
import { language, tr, words } from '../lang'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// Wynik gracza z poprzedniej rundy.
// ranked: czy miał w niej miejsce. Poza serwerem progu nie ma.
export type Past = {
  round: string
  value: number
  trades: number
  out?: number
  tries?: number
  ranked?: boolean
}
type Saved = {
  accepted?: string
  rules?: number
  account?: Account
  past?: Past
  alerts?: Alert[]
  // Notatki gracza do zamkniętych pozycji z tej rundy.
  notes?: Record<string, string>
  // Najwyższy próg rankingu, o którym gracz już wie w tej rundzie.
  best?: { round: string; place: number }
  // Rachunek z serwera leży na serwerze. Tu zostaje tylko to, o czym gracz już wie, i runda, z której są notatki.
  heard?: string[]
  told?: Record<string, Told>
  round?: string
}
type Told = Pick<Position, 'warned' | 'peak'>
// Polecenie, którego serwer jeszcze nie wykonał. due: czeka na pierwszy kurs po tej chwili, a bez due jest w drodze.
export type Queued = { n: string; step: Step; asset: string; due?: number }
export type Quote = {
  price?: number
  // Zmiana od zamknięcia poprzedniej sesji, a na krypto w ciągu doby.
  day?: number
  // Najniższa i najwyższa cena sesji albo doby.
  low?: number
  high?: number
  // Czy rynek jest teraz otwarty.
  open: boolean
  // Czy kurs jest świeży. Bez tego nie da się nic kupić ani sprzedać.
  feed: Status
}
export type View = {
  accepted: boolean
  now: number
  round: Round
  account: Account
  value: number
  result: number
  // Połączenie z giełdą krypto i ze źródłem reszty kursów.
  feed: Status
  shares: Status
  // Ile milisekund wraca odpowiedź giełdy krypto.
  delay?: number
  alerts: Alert[]
  quotes: Map<string, Quote>
  // Czy wszyscy gracze są już policzeni. Dopiero wtedy pojawia się ranking.
  ready: boolean
  rows: Row[]
  // Gracze, którzy nie mają jeszcze miejsca w rankingu, i to, ile brakuje do niego temu graczowi.
  outside: Row[]
  road?: { entry: Entry; lack: Entry }
  // Rywale z rynku: ile dałoby trzymanie Bitcoina, WIG20 albo złota i co zrobił robot.
  marks: Mark[]
  notes: Record<string, string>
  // Dawne rundy, które można obejrzeć, od najnowszej.
  rounds: string[]
  // Rośnie z każdym przeliczeniem graczy.
  turn: number
  // Ilu graczy stawia na wzrost i spadek każdego instrumentu.
  pulse: Map<string, Pulse>
  // Instrumenty, dla których dopiero sprawdzamy, co działo się z ceną.
  waiting: ReadonlySet<string>
  // Ostatni margin call gracza. count: ile pozycji zamknął ten, który objął cały rachunek.
  burn?: { id: number; name: string; loss: number; count?: number }
  // Połączenie z serwerem gry. Gość i strona bez serwera go nie mają.
  server?: Status
  // Czy znamy już rachunek. Na odpowiedź serwera trzeba chwilę poczekać.
  synced: boolean
  line: Queued[]
}
// Czy pozycję zamknął margin call, jej własny albo całego rachunku.
export const called = ({ why }: Pick<Closed, 'why'>) => why === 'burn' || why === 'sunk'
export type Filter = 'all' | 'close' | 'burn'
const wanted: Record<Filter, (move: Move) => boolean> = {
  all: () => true,
  close: (move) => move.kind === 'close',
  burn: (move) => move.kind === 'out' || (move.kind === 'close' && called(move.trade)),
}
const ended: Record<Reason, string> = words({
  hand: 'pozycja zamknięta',
  sl: 'zadziałał stop loss',
  tp: 'zadziałał take profit',
  burn: 'margin call',
  sunk: 'margin call całego rachunku',
  round: 'koniec rundy',
})
export const wayOf = (p: Pick<Position, 'long' | 'lever'>) =>
  `${p.long ? tr('Long') : tr('Short')} ${lever(p.lever)}`
export const orderName = (order: Pick<Pending, 'long' | 'above'>) =>
  `${order.long ? tr('Kup') : tr('Sprzedaj')} ${isStop(order) ? 'stop' : 'limit'}`
const steps: [number, string][] = words([
  [1, 'Prowadzisz w rankingu'],
  [3, 'Jesteś na podium'],
  [10, 'Jesteś w pierwszej dziesiątce'],
  [50, 'Jesteś w pierwszej pięćdziesiątce'],
])
// Kiedy gra sama się odzywa, zanim coś zamknie pozycję: przy takiej stracie i przy takich zyskach, liczonych
// jako część wkładu.
const danger = -0.75
const peaks = [10, 5, 2, 1, 0.5]
const pause = () => new Promise<void>((done) => setTimeout(done))

// Co się nie udało i dlaczego, słowami gracza.
const failed: Record<Step['kind'] | 'again', string> = words({
  open: 'pozycja się nie otworzyła',
  place: 'zlecenie nie zostało przyjęte',
  close: 'pozycja się nie zamknęła',
  guard: 'poziom zostaje bez zmian',
  shift: 'zlecenie zostaje bez zmian',
  cancel: 'zlecenia nie udało się anulować',
  again: 'nowe podejście nie ruszyło',
})
const why: Record<Refusal | 'zaloguj' | 'cisza', string> = words({
  warunki: 'Warunki gry się zmieniły. Odśwież stronę i przyjmij nowe.',
  srodki: 'Zabrakło wolnych środków na ten wkład.',
  zamkniete: 'Giełda była już zamknięta.',
  pozniej: 'Sesja dopiero co się skończyła. Spróbuj za kilka minut.',
  gielda: 'Serwer gry nie dostał kursu z giełdy. Spróbuj za chwilę.',
  stoi: 'Rynek odjechał od kursu z ekranu. Poczekaj na następną transakcję albo weź mniejszą dźwignię.',
  brak: 'Tej pozycji albo zlecenia już nie ma.',
  limit: 'Za dużo pozycji, zleceń albo poleceń naraz.',
  bledne: 'Serwer gry nie zrozumiał polecenia. Odśwież stronę.',
  usuniete: 'To konto jest usunięte.',
  zaloguj: 'Sesja wygasła. Zaloguj się jeszcze raz.',
  cisza: 'Serwer gry nie odpowiada. Sprawdź za chwilę, czy polecenie się wykonało.',
})
const newsId = (news: News) =>
  news.kind === 'open'
    ? 'p' + news.trade.id
    : news.kind === 'close'
      ? 'z' + news.trade.id
      : news.kind === 'lost'
        ? `x${news.t}-${news.asset}-${news.step.kind}`
        : 'w' + news.order.id

// Cały stan gry jednego konta. Zasady są w ledger.ts, a tu jest zegar, zapis i pilnowanie pozycji.
// Bez me rachunek prowadzi przeglądarka. Z me prowadzi go serwer, a strona wysyła polecenia i pokazuje, co wyszło.
function createDesk(nick: string, me?: Me) {
  const key = me ? serverKey(me.id) : passKey(nick)
  const read = () => {
    const saved = load<Saved>(key, {})
    return { ...saved, alerts: saved.alerts ?? [], notes: saved.notes ?? {} }
  }
  const saved = read()
  let { accepted, rules, past, alerts, best, notes, heard, told = {} } = saved
  if (me) {
    accepted = me.rules ? new Date(me.joined).toISOString() : undefined
    rules = me.rules
    past = undefined
  } // Gość z linku gra od razu, a zasady ma pod ręką w menu gry.
  if (demo) {
    accepted ??= new Date().toISOString()
    rules = RULES
  }
  const agreed = () => !!accepted && rules === RULES
  let round = roundAt(Date.now()),
    account: Account = (!me && saved.account) || fresh(round, Date.now())
  // Z serwera: czy przyszedł już rachunek, polecenia czekające na kurs, ranking i obejrzane karty graczy.
  let synced = !me,
    // Runda, w której gracz grał na tym urządzeniu przed obecną.
    last = saved.round,
    queue: Waiting[] = [],
    table: Table | undefined
  const cards = new Map<number, { at: number; card?: Card | null }>()
  const notices = noticesOf(nick)
  // Kursy z początku kolejnych godzin, wspólne dla tej i poprzedniej rundy.
  const hours = keptHours()
  // Wymyśleni rywale, tylko w trybie pokazowym. Prawdziwych poda serwer, a do tego czasu gracz widzi sam siebie.
  let people: Crowd | undefined,
    recounted = 0,
    rows: Row[] = [],
    outside: Row[] = [],
    pulse = new Map<string, Pulse>(),
    turn = 0,
    generation = 0,
    // Kiedy znowu zapytać giełdę o kursy godzin i ile razy z rzędu nie podała kompletu.
    ask = 0,
    misses = 0,
    // Na ilu instrumentach policzyliśmy graczy.
    played = 0
  // Rachunki rywali z rynku i chwila, w której znowu zapytamy o ich świece.
  const pacers = new Map<MarkId, Account>()
  let pace = 0
  // Ile widoków używa gry i ile z nich potrzebuje rankingu.
  let runs = 0,
    whole = 0,
    halt = () => {}
  // Ostatnia chwila bez połączenia z giełdą. To, co sprawdziliśmy wcześniej, wymaga nadrobienia historii.
  let broken = Date.now(),
    retry = 0,
    finishing = false,
    savedAt = 0,
    serial = 0
  const waiting = new Set<string>()
  let burn: View['burn'],
    before = new Map<string, Promise<Row[]>>()
  const listeners = new Set<() => void>()

  const tradable = (asset: Asset, now: number) =>
    isOpen(asset, now) && feedStatus(asset, now) === 'on' && (!!remote || !waiting.has(asset.id))
  function save() {
    if (!accepted) return
    savedAt = Date.now()
    if (remote) {
      // Po wylogowaniu albo usunięciu konta gra tego gracza nie zostawia już śladów w przeglądarce.
      if (konto.view().me?.id !== me!.id) return
      // Zanim przyjdzie rachunek, nie wiadomo, które ostrzeżenia są jeszcze aktualne.
      if (synced)
        told = Object.fromEntries(
          account.open
            .filter((p) => p.warned || p.peak)
            .map(({ id, warned, peak }) => [id, { warned, peak }]),
        )
      store(key, { alerts, best, notes, heard, told, round: account.round } satisfies Saved)
    } else store(key, { accepted, rules, account, past, alerts, best, notes } satisfies Saved)
  }
  // Każde zdarzenie na rachunku trafia do powiadomień, z chwilą, w której naprawdę się stało.
  function tell(event: News, quiet = false) {
    const { asset: id } = event.kind === 'reject' ? event.order : event.kind === 'lost' ? event : event.trade
    const asset = assetOf(id),
      { long } = event.kind === 'reject' ? event.order : event.kind === 'lost' ? {} : event.trade,
      say = (
        name: string,
        t: number,
        tone: 'good' | 'bad' | 'plain',
        title: string,
        text: string,
        pnl?: number,
      ) =>
        notices.push(
          { id: name, t, topic: 'trade', tone, asset: id, long, title: `${asset.name}: ${title}`, text, pnl },
          // W grze margin call ma własny, duży komunikat. Na innych stronach mówi o nim powiadomienie.
          quiet || (whole > 0 && event.kind === 'close' && called(event.trade)),
        ),
      name = newsId(event)
    if (event.kind === 'close') {
      const { trade } = event
      if (trade.why === 'burn' && !quiet) burn = { id: ++serial, name: asset.name, loss: trade.stake }
      // Wspólny margin call to jeden komunikat, choć zamyka kilka pozycji.
      if (trade.why === 'sunk' && !quiet)
        burn = { id: burn?.count ? burn.id : ++serial, name: '', loss: 0, count: (burn?.count ?? 0) + 1 }
      say(name, trade.end, trade.pnl < 0 ? 'bad' : 'good', ended[trade.why], wayOf(trade), trade.pnl)
    } else if (event.kind === 'fill') {
      const { trade, order } = event
      say(
        name,
        trade.at,
        'plain',
        tr('zlecenie wykonane'),
        tr`${wayOf(trade)} za ${dollars(trade.stake)}, wejście po ${quote(trade.entry, asset)}`,
      )
    } else if (event.kind === 'open') {
      const { trade } = event
      say(
        name,
        trade.at,
        'plain',
        tr('pozycja otwarta'),
        tr`${wayOf(trade)} za ${dollars(trade.stake)}, wejście po ${quote(trade.entry, asset)}`,
      )
    } else if (event.kind === 'lost') say(name, event.t, 'bad', failed[event.step.kind], why[event.why])
    else
      say(
        name,
        event.t,
        'bad',
        tr('zlecenie przepadło'),
        tr`Zabrakło wolnych środków na wkład ${dollars(event.order.stake)}.`,
      )
  }
  const placed = (order: Pending) =>
    notices.push({
      id: 'o' + order.id,
      topic: 'trade',
      tone: 'plain',
      ...{ asset: order.asset, long: order.long },
      title: tr`${assetOf(order.asset).name}: zlecenie złożone`,
      text: tr`${orderName(order)} po ${quote(order.price, assetOf(order.asset))}, wkład ${dollars(order.stake)}`,
    })
  // Rachunek z serwera zastępuje ten na stronie. O ostrzeżeniach i progach zysku pamięta przeglądarka.
  function receive(mine: Mine) {
    const old = account,
      first = !synced,
      same = !first && old.round === mine.account.round,
      now = Date.now()
    if (!first && !same) {
      last = old.round
      before.clear()
      pacers.clear()
      pace = 0
    }
    if ((first ? saved.round : old.round) !== mine.account.round) notes = {}
    // Serwer przysyła tylko te zamknięte ruchy, których strona nie zna.
    const added = new Set(mine.account.closed.map(({ id }) => id))
    account = {
      ...mine.account,
      open: mine.account.open.map((p) => {
        const { warned, peak } = old.open.find(({ id }) => id === p.id) ?? told[p.id] ?? {}
        return { ...p, warned, peak }
      }),
      closed: [...mine.account.closed, ...(same ? old.closed.filter(({ id }) => !added.has(id)) : [])],
    }
    round = roundAt(now)
    queue = mine.wait
    synced = true
    if (mine.past && !past && mine.past.round === roundAt(round.from - DAY).id && last === mine.past.round)
      notices.push({
        id: 'runda-' + round.id,
        topic: 'rank',
        tone: 'plain',
        title: tr('Nowa runda'),
        text: tr`${monthName(round.from - DAY)} kończysz z wynikiem ${percent(returnOf(mine.past.value, mine.past.tries))}${mine.past.trades && !mine.past.ranked ? tr(', bez miejsca w rankingu') : ''}. Znowu masz 10 000 $.`,
      })
    past = mine.past
    // Na nowym urządzeniu wcześniejsze zdarzenia trafiają na listę bez dymków.
    const quiet = !heard
    for (const news of [...mine.news].reverse()) {
      const id = newsId(news)
      if (heard?.includes(id)) continue
      heard = [...(heard ?? []), id].slice(-60)
      tell(news, quiet)
    }
    heard ??= []
    if (!first)
      for (const order of account.orders) if (!old.orders.some(({ id }) => id === order.id)) placed(order)
    save()
    recount(now)
  }
  const remote =
    me &&
    createRemote({
      mine: receive,
      table(next) {
        table = next
        recount(Date.now())
      },
      refused(step, reason) {
        // O sprawdzeniu ceny gracz nic nie wie, bo wysyła je sama strona.
        if (step.kind === 'check') return
        const id = step.kind === 'again' ? undefined : assetIn(step)
        const text = failed[step.kind]
        notices.push({
          ...{ id: `odmowa-${Date.now()}`, topic: 'trade', tone: 'bad', asset: id },
          title: id ? `${assetOf(id).name}: ${text}` : text[0].toUpperCase() + text.slice(1),
          text: why[reason],
        })
      },
      changed: () => publish(),
      ranked: () => whole > 0,
      playing: () => !!(account.open.length || account.orders.length || queue.length),
      due: () => (queue.length ? Math.min(...queue.map(({ due }) => due)) : undefined),
      soon: () =>
        queue.some(
          ({ asset, step, due }) => quick(assetOf(asset)) && isDeal(step) && Date.now() - due < 10 * MINUTE,
        ),
    })
  const assetIn = (step: Step) =>
    'order' in step
      ? step.order.asset
      : [...account.open, ...account.orders].find(({ id }) => id === step.id)?.asset
  const lineUp = (): Queued[] =>
    [...queue, ...(remote?.posts() ?? [])].flatMap(({ n, step, ...rest }) => {
      if (step.kind === 'again' || step.kind === 'check') return []
      const asset = assetIn(step)
      return asset ? [{ n, step, asset, due: 'due' in rest ? rest.due : undefined }] : []
    })
  // Przesunięty stop loss i anulowane zlecenie widać od razu, zanim serwer je potwierdzi.
  function ahead(line: Queued[], now: number) {
    let next = account
    for (const { step, asset: id } of line) {
      const asset = assetOf(id),
        price = livePrice(asset)
      if (step.kind === 'cancel') next = { ...next, orders: next.orders.filter((o) => o.id !== step.id) }
      else if (step.kind === 'guard' && price)
        next = guardPosition(
          next,
          step.id,
          Object.fromEntries(Object.entries(step.change).map(([key, n]) => [key, n ?? undefined])),
          price,
        )
      else if (step.kind === 'shift' && price)
        next = shiftOrder(next, step.id, step.price, price, now, priceTime(asset, now) ?? now)
    }
    return next
  }
  // Cena przeszła przez poziom, a serwer sprawdza kursy raz na minutę. Prosimy go, żeby zajrzał od razu.
  const checked = new Map<string, number>()
  function cross(now: number) {
    const mid = (id: string) => (tradable(assetOf(id), now) ? livePrice(assetOf(id)) : undefined)
    const sunk = account.cash < 0 && worth(account, livePrice) <= 0
    const hit = [
      ...account.open.filter((p) => {
        if (sunk) return true
        const price = mid(p.asset),
          at = price && shareAt(p, price)
        return at !== undefined && (at <= (p.sl ?? -1) || (p.tp !== undefined && at >= p.tp))
      }),
      ...account.orders.filter((order) => {
        const price = mid(order.asset),
          entry = price && entryFor(order, price)
        return entry && (order.above ? entry >= order.price : entry <= order.price)
      }),
    ]
    for (const { id, asset } of hit) {
      if (now - (checked.get(asset) ?? 0) < 20_000) continue
      checked.set(asset, now)
      remote!.send({ kind: 'check', id })
    }
  }
  function shut(id: string, price: number, at: number, part?: number) {
    const old = account
    account = closePosition(account, id, price, at, 'hand', part)
    if (account !== old) tell({ kind: 'close', trade: account.closed[0] })
  }
  // Instrumenty, na których gracz ma pozycję, zlecenie albo alarm, i chwila, do której są sprawdzone.
  function watched(withAlerts = true, withAccount = true) {
    const found = new Map<string, number>()
    for (const { asset, seen } of [
      ...(withAccount ? [...account.open, ...account.orders] : []),
      ...(withAlerts ? alerts : []),
    ])
      found.set(asset, Math.min(seen, found.get(asset) ?? Infinity))
    return found
  }
  // To, czego pilnuje sama strona. Pozycji i zleceń z serwera pilnuje serwer, więc zostają jej alarmy.
  const guarded = () => watched(true, !remote)
  // Kursy z końca poprzedniej drogi cen. Od nich zaczyna się następna.
  const settled = new Map<string, number | undefined>()
  const earlier: Mid = (asset) => settled.get(asset.id) ?? livePrice(asset)
  // Prowadzi rachunek i alarmy przez drogę cen. reached to chwila, do której każda z nich sięga.
  function apply(paths: Map<string, Span[]>, reached: Map<string, number>) {
    const old = account
    if (!remote) account = advance(account, paths, tell, earlier)
    for (const id of paths.keys()) settled.set(id, livePrice(assetOf(id)))
    let changed = account !== old
    const see = <T extends { asset: string; seen: number }>(list: T[]) =>
      list.map((item) => ({ ...item, seen: reached.get(item.asset) ?? item.seen }))
    alerts = see(
      alerts.filter((alert) => {
        const hit = firstTouch(alert, paths.get(alert.asset) ?? [])
        if (!hit) return true
        const asset = assetOf(alert.asset)
        notices.push({
          id: 'a' + alert.id,
          t: hit.t,
          topic: 'alert',
          tone: alert.above ? 'good' : 'bad',
          asset: asset.id,
          title: tr`${asset.name}: alarm cenowy`,
          text: tr`Kurs ${alert.above ? tr('urósł') : tr('spadł')} do ${quote(alert.price, asset)}`,
        })
        changed = true
        return false
      }),
    )
    if (!remote) {
      const open = see(account.open).map((p) => bill(p, p.seen))
      account = { ...account, open, orders: see(account.orders) }
    }
    if (changed) save()
  }

  // Ostrzega przed margin call i daje znać o dużym zysku, o każdym progu raz na pozycję. Podobne pozycje
  // przechodzą próg razem albo tuż po sobie, więc mówi o nich jedno powiadomienie.
  const spoken = new Map<string, number>()
  let shaken = 0
  function warn(now: number) {
    // Kto gra zyskiem, ma wspólny margin call. Próg jest taki sam jak dla pozycji: została czwarta część wkładów.
    if (account.cash < 0 && now - shaken > 10 * MINUTE) {
      const left = worth(account, livePrice)
      if (left > 0 && left < (1 + danger) * account.open.reduce((sum, p) => sum + p.stake, 0)) {
        shaken = now
        notices.push({
          ...{ id: 'rachunek-' + now, topic: 'risk', tone: 'bad' },
          title: tr('Cały rachunek blisko margin call'),
          text: tr`Zostało ${dollars(left)}. Zamknij część pozycji, zanim gra zamknie wszystkie.`,
        })
      }
    }
    const due = new Map<string, { asset: Asset; step: number; price: number; list: Position[] }>()
    const open = account.open.map((p) => {
      const asset = assetOf(p.asset),
        price = livePrice(asset)
      if (!price || !tradable(asset, now)) return p
      const at = shareAt(p, price),
        step = at <= danger ? danger : peaks.find((n) => at >= n)
      if (!step || (step < 0 ? p.warned : step <= (p.peak ?? 0))) return p
      const next = step < 0 ? { ...p, warned: true } : { ...p, peak: step },
        key = p.asset + step
      due.set(key, { asset, step, price, list: [...(due.get(key)?.list ?? []), next] })
      return next
    })
    if (!due.size) return
    account = { ...account, open }
    for (const [key, { asset, step, price, list }] of due) {
      if (now - (spoken.get(key) ?? 0) < 10 * MINUTE) continue
      spoken.set(key, now)
      const [first] = list,
        count = list.length,
        many = count > 1,
        sum = list.reduce((all, p) => all + profit(p, price), 0)
      const [title, text] =
        step < 0
          ? [
              tr('blisko margin call'),
              many
                ? tr`${count} ${plural(count, tr('pozycja straciła'), tr('pozycje straciły'), tr('pozycji straciło'))} już ponad 75% wkładu.`
                : tr`${wayOf(first)} stracił już ${Math.floor(-shareAt(first, price) * 100)}% wkładu.`,
            ]
          : [
              tr`+${step * 100}% na ${many ? tr`${count} pozycjach` : tr('pozycji')}`,
              `${many ? tr('Razem') : tr`${wayOf(first)}, wynik`} ${gain(sum, 2)}`,
            ]
      notices.push({
        ...{ id: `próg-${step}-${first.id}`, topic: 'risk', tone: step < 0 ? 'bad' : 'good' },
        ...{ asset: asset.id, title: `${asset.name}: ${title}`, text },
      })
    }
    save()
  }

  // Po przerwie w połączeniu ceny z tego czasu przychodzą z historii giełdy.
  async function backfill(asset: Asset, seen: number) {
    const { id } = asset
    waiting.add(id)
    try {
      const began = Date.now(),
        of = round.id
      const { spans } = await trail(asset, seen, Infinity)
      const to = asset.pair ? began : priceTime(asset, Date.now())!
      if (!finishing && of === round.id) apply(new Map([[id, spans]]), new Map([[id, to]]))
    } catch {
      retry = Date.now() + 10_000
    }
    waiting.delete(id)
    publish()
  }
  // Po przerwie sam bieżący kurs nie wystarczy, bo po drodze cena mogła zajść dalej.
  function behind(asset: Asset, seen: number, now: number) {
    if (asset.pair) return broken >= seen || now - seen > 90_000
    return (priceTime(asset, now) ?? 0) - seen > 3 * MINUTE
  }
  // Instrumenty, które czekają na historię, także te, po które silnik dopiero sięgnie. Inaczej przycisk obok
  // pozycji byłby przez chwilę włączony, a kliknięcie by przepadło.
  function catching(now: number) {
    const all = new Set(waiting)
    if (now > retry) for (const [id, seen] of guarded()) if (behind(assetOf(id), seen, now)) all.add(id)
    return all
  }
  // Sprawdza, co cena zrobiła z pozycjami, zleceniami i alarmami od ostatniego razu.
  function settle(now: number) {
    const ranges = takeRanges(),
      online = sources.krypto() === 'on'
    if (!online) broken = now
    if (finishing) return
    const current = roundAt(now)
    if (remote) {
      // Noce dolicza też serwer, ale przysyła je dopiero z następną zmianą na rachunku.
      const open = account.open.map((p) => bill(p, priceTime(assetOf(p.asset), now) ?? p.at))
      if (open.some((p, i) => p !== account.open[i])) account = { ...account, open }
      cross(now)
    } else if (account.round !== current.id) return void finish(current)
    const paths = new Map<string, Span[]>(),
      reached = new Map<string, number>()
    for (const [id, seen] of guarded()) {
      const asset = assetOf(id),
        to = priceTime(asset, now)
      // Nie ma jeszcze kursu albo jest ten sam co ostatnio.
      if (waiting.has(id) || to === undefined || (asset.pair ? !online : to <= seen)) continue
      if (behind(asset, seen, now)) {
        if (now > retry) void backfill(asset, seen)
        continue
      }
      const price = livePrice(asset)!,
        range = asset.pair ? ranges.get(asset.pair) : { high: price, low: price }
      paths.set(id, range ? [{ t: now, ...range, close: price }] : [])
      reached.set(id, to)
    }
    if (paths.size) apply(paths, reached)
    warn(now)
  }
  // Nowy miesiąc: otwarte pozycje zamykają się po kursie z ostatniej chwili rundy, zlecenia znikają,
  // a rachunek wraca do 10 000 $.
  async function finish(current: Round) {
    finishing = true
    const old = roundOf(account.round)
    const paths = new Map<string, Span[]>(),
      lasts = new Map<string, number | undefined>()
    for (const [id, seen] of watched(false)) {
      const found = await insist(() => trail(assetOf(id), seen, old.to)).catch(() => undefined)
      paths.set(id, found?.spans ?? [])
      lasts.set(id, found?.last)
    }
    let done = advance(account, paths, () => {}, earlier)
    // Bez kursu z giełdy pozycja kończy się bez zysku i straty.
    for (const p of done.open)
      done = closePosition(done, p.id, lasts.get(p.asset) ?? levelFor(p, 0), old.to, 'round')
    if (accepted) {
      past = {
        ...{ round: old.id, value: done.cash, trades: done.closed.length, out: done.out },
        tries: triesOf(done),
      }
      notices.push({
        id: 'runda-' + current.id,
        topic: 'rank',
        tone: 'plain',
        title: tr('Nowa runda'),
        text: tr`${monthName(old.from)} kończysz z wynikiem ${percent(returnOf(done.cash, triesOf(done)))}. Znowu masz 10 000 $.`,
      })
    }
    round = current
    account = fresh(round, Date.now())
    before.clear()
    people = undefined
    rows = []
    outside = []
    notes = {}
    pacers.clear()
    pace = 0
    finishing = false
    save()
    if (sample && whole) void gather()
    publish()
  }

  // Liczenie trzystu graczy trwa ułamek sekundy, na telefonie dłużej. Idzie po kawałku, żeby strona nie stawała.
  async function play(of: Round, known: Hours, to: () => number, wanted: () => boolean) {
    const made = crowd(of, known)
    for (let i = 0; i < CROWD;) {
      i = made.advance(to(), i, 8)
      if (!wanted()) return undefined
      await pause()
    }
    return made
  }
  // Dociąga kursy godzin. Graczy liczy tylko za pierwszym razem, potem doliczają się sami w recount().
  async function gather() {
    const own = ++generation
    ask = Infinity
    const { known, full } = await learnHours(hours, Math.min(round.from, Date.now() - 1.1 * DAY))
    if (own !== generation) return
    misses = full ? 0 : misses + 1
    // Kursy kolejnej godziny przychodzą na każdym rynku o innej porze, ale zawsze tuż po kwadransie.
    // Po odmowie pytamy coraz rzadziej.
    ask = full
      ? (Math.floor(Date.now() / (15 * MINUTE)) + 1) * 15 * MINUTE + 40_000
      : Date.now() + 15_000 * 2 ** Math.min(misses, 6)
    // Nowy instrument zmienia ruchy graczy od początku rundy. Nowe godziny tylko je przedłużają.
    if (people && known.size === played) return
    const made = await play(round, known, Date.now, () => own === generation)
    if (!made || own !== generation) return
    people = made
    played = known.size
    recount(Date.now())
    publish()
  }
  async function rivalsOf(old: Round) {
    const { known, full } = await learnHours(hours, old.from)
    // Bez kompletu kursów wynik wyszedłby inny, więc następnym razem liczy się od nowa.
    if (!full) before.clear()
    const made = await play(
      old,
      known,
      () => old.to,
      () => true,
    )
    return made!.traders().map((t) => rowOf(t, () => undefined))
  }
  async function pastTable({ id }: Round): Promise<Row[]> {
    try {
      const { status, data } = await askServer<Table>('cfd/ranking?runda=' + id)
      return status === 200 ? data.rows.map((row) => ({ ...row, self: row.id === me!.id })) : []
    } catch {
      before.delete(id)
      return []
    }
  }
  // Kto trzyma, wchodzi raz, więc świece przychodzą po niego raz na rundę. Robota doliczamy co kwadrans.
  async function learnMarks() {
    const of = round
    pace = Infinity
    const found = await Promise.all(
      marks.map(async ({ id, asset }) => {
        if (id !== 'robot' && pacers.has(id)) return true
        const own = assetOf(asset)
        try {
          // Średnie potrzebują rozbiegu, więc świece Bitcoina zaczynają się miesiąc przed rundą. Zawsze od tej samej
          // chwili, żeby każdy gracz widział te same ruchy robota.
          const list = await history(own, own.pair ? ROBOT_STEP : 3600, of.from - 30 * DAY),
            made = id === 'robot' ? robotOf(list, of) : holdOf(own, list, of)
          if (made && of === round) pacers.set(id, made)
          return !!made
        } catch {
          return false
        }
      }),
    )
    pace = Date.now() + (found.every(Boolean) ? 15 : 2) * MINUTE
    publish()
  }
  // Wspólny ranking ma próg. Kto go jeszcze nie przeszedł, ten wie, ile mu brakuje.
  function roadNow() {
    if (!remote || !synced || konto.view().me?.hidden) return
    const entry = entryOf(account.closed),
      lack = lackOf(round.id, entry)
    return lack && { entry, lack }
  }
  function recount(now: number) {
    if (sample && !people) return
    recounted = now
    if (remote) {
      const { me } = konto.view(),
        now = table?.round === round.id ? table : undefined
      pulse = new Map(
        assets.map(({ id }) => {
          const [long, short, trades] = now?.pulse[id] ?? [0, 0, 0]
          return [id, { long, short, trades }]
        }),
      )
      // Własny wiersz liczy strona, bo zna kursy na żywo.
      const plays = synced && !me?.hidden && (account.open.length || account.closed.length),
        own: Row[] = plays
          ? [
              {
                ...rowOf({ ...account, nick }, livePrice, true),
                ...{ id: me?.id, platform: me?.platform, entry: entryOf(account.closed) },
              },
            ]
          : [],
        road = roadNow(),
        others = (list: Standing[] = []): Row[] =>
          list.filter(({ id }) => id !== me?.id).map((row) => ({ ...row, self: false })),
        waited = outside.some(({ self }) => self)
      rows = rank([...others(now?.rows), ...(road ? [] : own)])
      outside = nearest([...others(now?.waiting), ...(road ? own : [])])
      if (waited && plays && !road && round.id >= ENTRY.from) {
        const place = rows.findIndex((row) => row.self) + 1
        notices.push({
          id: 'wejscie-' + round.id,
          topic: 'rank',
          tone: 'good',
          title: tr('Jesteś w rankingu'),
          text: tr`${place}. miejsce z wynikiem ${percent(own[0].result)}`,
        })
      }
    } else {
      people?.advance(now)
      const rivals = people?.traders() ?? []
      pulse = pulseOf([...rivals, account], now)
      rows = rank([...rivals.map((t) => rowOf(t, livePrice)), rowOf({ ...account, nick }, livePrice, true)])
    }
    turn++
    climb()
  }
  // Ranking przelicza się co dwie sekundy, więc o każdym progu mówimy raz na rundę.
  function climb() {
    if (!accepted || (!account.open.length && !account.closed.length)) return
    // Próg coś znaczy dopiero wtedy, gdy ktoś jest za nim.
    const place = rows.findIndex((row) => row.self) + 1,
      step = steps.find(([least]) => place <= least && least < rows.length)
    if (!place || !step || rows[place - 1].result <= 0 || (best?.round === round.id && best.place <= step[0]))
      return
    best = { round: round.id, place: step[0] }
    notices.push({
      id: `miejsce-${round.id}-${step[0]}`,
      topic: 'rank',
      tone: 'good',
      title: step[1],
      text: tr`${place}. miejsce z wynikiem ${percent(rows[place - 1].result)}`,
    })
    save()
  }

  function quoteOf(asset: Asset, now: number): Quote {
    const price = livePrice(asset),
      stats = dayStats(asset),
      // Zanim giełda krypto poda zmianę z doby, liczy się ją z kursów godzin.
      old = asset.pair && hours.get(asset.pair)?.opens.get(Math.floor((now - DAY) / HOUR) * HOUR)
    return {
      price,
      low: stats?.low,
      high: stats?.high,
      day: stats ? stats.change : price && old ? (price / old - 1) * 100 : undefined,
      open: isOpen(asset, now),
      feed: feedStatus(asset, now),
    }
  }

  // Otwarcie i zamknięcie obchodzi gracza tylko tam, gdzie coś ma.
  const opened = new Map<Market, boolean>()
  function doors(now: number) {
    const own = new Set([...watched().keys()].map((id) => assetOf(id).market))
    for (const market of Object.keys(markets) as Market[]) {
      const open = isOpen({ market }, now)
      if (opened.get(market) === !open && own.has(market)) {
        const at = open ? stretch(market, now).from : stretch(market, now).to
        notices.push({
          id: `rynek-${market}-${at}`,
          t: at,
          topic: 'market',
          tone: 'plain',
          title: open ? markets[market].open : markets[market].shut,
          text: open
            ? tr`Handel trwa do ${when(stretch(market, now).to, now).replace(/^dziś o /, '')}`
            : tr`Otwarcie ${when(nextOpen(market, now), now)}`,
        })
      }
      opened.set(market, open)
    }
  }
  // O zerwanym połączeniu mówimy dopiero po kilku sekundach, bo zwykle samo wraca.
  const lines: {
    status: () => Status
    linked: boolean
    told: boolean
    lost: number
    gone: string[]
    back: string[]
  }[] = [
    {
      ...{ status: sources.krypto, linked: false, told: false, lost: 0 },
      gone: [tr('Giełda Kraken nie odpowiada'), tr('Krypto stoi, dopóki połączenie nie wróci.')],
      back: [tr('Połączenie wróciło'), tr('Kursy krypto znowu są na żywo.')],
    },
    {
      ...{ status: sources.reszta, linked: false, told: false, lost: 0 },
      gone: [
        tr('Yahoo Finance nie odpowiada'),
        tr('Stoi wszystko poza krypto, dopóki połączenie nie wróci.'),
      ],
      back: [tr('Połączenie wróciło'), tr('Akcje, indeksy, surowce i waluty znowu mają kursy.')],
    },
  ]
  if (remote)
    lines.push({
      ...{ status: remote.status, linked: false, told: false, lost: 0 },
      gone: [
        tr('Serwer gry nie odpowiada'),
        tr('Pozycje grają dalej, ale nic nie otworzysz ani nie zamkniesz.'),
      ],
      back: [tr('Serwer gry wrócił'), tr('Rachunek znowu jest aktualny.')],
    })
  function link(now: number) {
    lines.forEach((line, i) => {
      const say = (tone: 'good' | 'bad', [title, text]: string[]) =>
        notices.push({ id: `giełda-${i}-${now}`, topic: 'link', tone, title, text })
      const status = line.status()
      if (status === 'on') {
        if (line.told) say('good', line.back)
        Object.assign(line, { linked: true, told: false, lost: 0 })
      } else if (line.linked && status === 'off') {
        line.lost ||= now
        if (line.told || now - line.lost < 6000) return
        line.told = true
        say('bad', line.gone)
      }
    })
  }

  let view: View
  function publish() {
    const now = Date.now()
    const line = lineUp(),
      front = line.length ? ahead(line, now) : account
    const value = worth(front, livePrice)
    view = {
      accepted: agreed(),
      now,
      round,
      account: front,
      value,
      result: returnOf(value, triesOf(front)),
      feed: sources.krypto(),
      shares: sources.reszta(),
      delay: feedDelay(),
      alerts,
      quotes: new Map(assets.map((asset) => [asset.id, quoteOf(asset, now)])),
      ready: remote ? !!table : !sample || !!people,
      rows,
      outside,
      road: roadNow(),
      rounds: roundsNow(),
      turn,
      pulse,
      marks: marks.flatMap((mark) => {
        const own = pacers.get(mark.id)
        return own ? [{ ...mark, ...markValue(own, livePrice, now) }] : []
      }),
      notes,
      waiting: remote ? new Set() : catching(now),
      burn,
      server: remote?.status(),
      synced,
      line,
    }
    listeners.forEach((notify) => notify())
  }
  function tick() {
    const now = Date.now()
    settle(now)
    doors(now)
    link(now)
    if (remote && accepted) {
      // Nowy miesiąc: serwer zakłada nowy rachunek, a wynik starego poznaje dopiero po ostatnich kursach.
      const late = account.round !== roundAt(now).id || (!past && now - round.from < 15 * MINUTE)
      if (synced && late && now - renewed > 20_000) {
        renewed = now
        void remote.hurry(true)
      } else void remote.wake()
    }
    if (sample && whole && now > ask) void gather()
    if (whole && accepted && !offline && now > pace) void learnMarks()
    if (whole && now - recounted > 1900) recount(now)
    if (now - savedAt > 15_000 && guarded().size) save()
    publish()
  }
  let renewed = Date.now()
  // Uruchamia zegar i połączenie z giełdą. Zwraca funkcję, która wszystko zatrzymuje.
  function start() {
    broken = Date.now()
    const quit = listen(publish, () => [...watched().keys()].some((id) => assetOf(id).market))
    if (accepted) void remote?.wake()
    const timer = setInterval(tick, 1000)
    // Nazwy w gotowym widoku są w języku, w którym powstał.
    const hush = language.subscribe(publish)
    const look = () => (document.visibilityState === 'visible' ? tick() : save())
    document.addEventListener('visibilitychange', look)
    addEventListener('pagehide', save)
    return () => {
      clearInterval(timer)
      hush()
      quit()
      save()
      document.removeEventListener('visibilitychange', look)
      removeEventListener('pagehide', save)
    }
  }
  // Druga karta z tym samym kontem zapisała nowszy stan. Słucha też wtedy, gdy zegar stoi, bo właśnie tam
  // gracz mógł otworzyć pierwszą pozycję.
  if (typeof addEventListener === 'function')
    addEventListener('storage', (e) => {
      if (e.key !== STORE + key || !e.newValue) return
      const other = read()
      if (remote) ({ alerts, best, notes, heard } = other)
      else {
        if (!other.account) return
        ;({ accepted, rules, past, alerts, best, notes } = other)
        account = other.account
      }
      publish()
    })
  publish()
  // Wynik w nagłówku strony głównej potrzebuje rachunku, zanim ktoś wejdzie do gry.
  if (accepted) void remote?.wake()
  // Poza serwerem znamy tylko własny wynik z poprzedniej rundy.
  function roundsNow() {
    const last = roundAt(round.from - DAY).id
    const own = sample || (past?.round === last && past.ranked !== false) ? [last] : []
    return [...new Set([...own, ...(table?.rounds ?? [])])]
  }
  // Karta innego gracza. Świeża wystarcza na pół minuty, a w tym czasie widać poprzednią. null: serwer nie ma
  // czego pokazać, bo ta osoba nie gra w tej rundzie.
  function cardOf(id: number): Trader | null | undefined {
    const found = cards.get(id)
    if (!found || Date.now() - found.at > 30_000) {
      cards.set(id, { ...found, at: Date.now() })
      askServer<Card>('cfd/gracz/' + id)
        .then(({ status, data }) => {
          if (status === 200) cards.set(id, { at: Date.now(), card: data })
          else if (status === 404) cards.set(id, { at: Date.now(), card: null })
          publish()
        })
        .catch(() => {})
    }
    const card = found?.card
    return (
      card && {
        ...{ nick: card.nick, platform: card.platform, path: card.path },
        ...{ round: round.id, since: card.since, cash: card.cash, orders: [] },
        ...{ out: card.out, again: card.again, done: card.done, wins: card.wins },
        open: card.open.map((p) => ({ ...p, seen: p.at })),
        closed: card.closed.map((p) => ({ ...p, seen: p.end })),
      }
    )
  }
  const moveOf = ({ who: id, nick, platform, t, ...move }: PublicMove): Move => {
    const who = { id, nick, platform, t }
    return move.kind === 'open'
      ? { ...who, kind: 'open', trade: { ...move.trade, seen: t } }
      : move.kind === 'close'
        ? { ...who, kind: 'close', trade: { ...move.trade, seen: t } }
        : move.kind === 'again'
          ? { ...who, kind: 'again', count: move.count }
          : { ...who, kind: 'out' }
  }

  return {
    view: () => view,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => void listeners.delete(notify)
    },
    // Gra działa, dopóki ktoś z niej korzysta. Bez rankingu pilnuje tylko pozycji, zleceń i alarmów.
    run(ranked = true) {
      if (ranked && !whole++) ask = 0
      hurry(whole > 0)
      if (!runs++) halt = start()
      tick()
      return () => {
        if (ranked && !--whole) generation++
        hurry(whole > 0)
        if (!--runs) halt()
      }
    },
    // Czy jest czego pilnować poza stroną gry. Stara runda też czeka, aż ktoś ją rozliczy.
    busy: () =>
      !!accepted &&
      (!!watched().size || !!queue.length || (!remote && account.round !== roundAt(Date.now()).id)),
    // Przyjęcie warunków. Kto przyjmuje nowe, gra dalej na swoim rachunku. Oddaje to, co ma się stać pod kołem
    // przejścia do gry, albo nic, gdy serwer nie odpowiada.
    async accept() {
      if (remote) {
        if (!(await agree())) return
        await remote.hurry(true)
        if (!synced) return
      }
      return () => {
        if (!accepted && !remote) account = fresh(round, Date.now())
        accepted ??= new Date().toISOString()
        rules = RULES
        save()
        recount(Date.now())
        publish()
      }
    },
    open(order: Order) {
      const now = Date.now(),
        asset = assetOf(order.asset)
      settle(now)
      const price = livePrice(asset),
        old = account
      if (!price || !tradable(asset, now) || finishing) return
      if (remote) return remote.send({ kind: 'open', order })
      account = openPosition(account, order, price, now, priceTime(asset, now), livePrice)
      if (account === old) return
      tell({ kind: 'open', trade: account.open[0] })
      save()
      recount(now)
      publish()
    },
    // Nowe podejście po wyzerowaniu rachunku.
    again() {
      if (remote) {
        burn = undefined
        return remote.send({ kind: 'again' })
      }
      account = again(account, Date.now())
      burn = undefined
      save()
      recount(Date.now())
      publish()
    },
    close(id: string, part?: number) {
      const now = Date.now()
      settle(now)
      const position = account.open.find((p) => p.id === id)
      if (position) {
        const asset = assetOf(position.asset),
          price = livePrice(asset)
        if (price && tradable(asset, now)) {
          if (remote) return remote.send({ kind: 'close', id, part })
          shut(id, price, now, part)
          save()
        }
      }
      recount(now)
      publish()
    },
    guard(id: string, change: Guard) {
      settle(Date.now())
      const p = account.open.find((p) => p.id === id),
        price = p && livePrice(assetOf(p.asset))
      if (!p || !price) return
      // Brak wartości wyłącza poziom, a w poleceniu dla serwera musi to być napisane wprost.
      if (remote)
        return remote.send({
          ...{ kind: 'guard', id },
          change: Object.fromEntries(Object.entries(change).map(([key, n]) => [key, n ?? null])),
        })
      if (waiting.has(p.asset)) return
      account = guardPosition(account, id, change, price)
      save()
      publish()
    },
    // Zlecenie oczekujące można złożyć także przy zamkniętym rynku.
    place(order: Order, price: number) {
      const now = Date.now(),
        asset = assetOf(order.asset)
      settle(now)
      const rate = livePrice(asset),
        old = account
      if (!rate || finishing) return
      if (remote) return remote.send({ kind: 'place', order, price })
      account = placeOrder(account, order, price, rate, now, priceTime(asset, now), livePrice)
      if (account === old) return
      placed(account.orders[0])
      save()
      publish()
    },
    shift(id: string, price: number) {
      const now = Date.now()
      settle(now)
      const order = account.orders.find((order) => order.id === id),
        asset = order && assetOf(order.asset),
        rate = asset && livePrice(asset)
      if (remote) return rate ? remote.send({ kind: 'shift', id, price }) : undefined
      if (rate) account = shiftOrder(account, id, price, rate, now, priceTime(asset, now)!)
      save()
      publish()
    },
    cancel(id: string) {
      if (remote) return remote.send({ kind: 'cancel', id })
      account = { ...account, orders: account.orders.filter((order) => order.id !== id) }
      save()
      publish()
    },
    ring(asset: string, price: number, instead?: string) {
      const now = Date.now()
      settle(now)
      const rate = livePrice(assetOf(asset))
      if (!rate || !(price > 0)) return
      const id = instead ?? `${now.toString(36)}-${++serial}`
      const seen = priceTime(assetOf(asset), now)!
      const alert: Alert = { id, asset, price, above: price > rate, at: now, seen }
      alerts = [alert, ...alerts.filter((other) => other.id !== id)].slice(0, 60)
      save()
      publish()
    },
    unring(id: string) {
      alerts = alerts.filter((alert) => alert.id !== id)
      save()
      publish()
    },
    note(id: string, text: string) {
      const { [id]: _, ...rest } = notes,
        said = text.trim().slice(0, 140)
      notes = said ? { ...rest, [id]: said } : rest
      save()
      publish()
    },
    hush() {
      burn = undefined
      publish()
    },
    // Rachunek gracza, którego ktoś ogląda. undefined: jeszcze idzie z serwera, null: nie ma go w tej rundzie.
    trader({ nick: who, id }: Pal): Trader | null | undefined {
      if (who === nick) return { ...account, nick }
      if (!remote) return people?.traders().find((t) => t.nick === who) ?? null
      return id ? cardOf(id) : null
    },
    moves(filter: Filter, count: number) {
      const mine: Move[] = [
        ...account.open.map((trade): Move => ({ kind: 'open', nick, t: trade.at, trade })),
        ...account.closed.flatMap((trade): Move[] => [
          { kind: 'open', nick, t: trade.at, trade },
          { kind: 'close', nick, t: trade.end, trade },
        ]),
      ]
      if (account.out) mine.push({ kind: 'out', nick, t: account.out + 1 })
      if (filter === 'all')
        account.again?.forEach((t, i) => mine.push({ kind: 'again', nick, t, count: i + 2 }))
      const others = remote
        ? (table?.moves ?? [])
            .filter(({ who }) => who !== me!.id)
            .map(moveOf)
            .filter(wanted[filter])
        : (people?.latest(count, wanted[filter]) ?? [])
      return [...mine.filter(wanted[filter]), ...others].sort((a, b) => b.t - a.t).slice(0, count)
    },
    // Końcowy ranking dawnego miesiąca. Liczy się dopiero, gdy ktoś go otworzy.
    previous(id: string) {
      const ready = before.get(id)
      if (ready) return ready
      const made = (async () => {
        const old = roundOf(id)
        const list = sample ? await rivalsOf(old) : remote ? await pastTable(old) : []
        if (
          past?.round === old.id &&
          past.ranked !== false &&
          !list.some(({ self }) => self) &&
          !konto.view().me?.hidden
        )
          list.push({
            nick,
            self: true,
            value: past.value,
            result: returnOf(past.value, past.tries),
            tries: past.tries ?? 1,
            out: past.out,
            trades: past.trades,
            busy: false,
          })
        return rank(list)
      })()
      before.set(id, made)
      return made
    },
  }
}
export type Desk = ReturnType<typeof createDesk>
// Jedna gra na konto. Korzysta z niej i strona gry, i powiadomienia na reszcie strony.
const desks = new Map<string, Desk>()
export function deskOf(nick: string) {
  const { me } = konto.view(),
    own = live && nick !== GUEST && me?.nick === nick ? me : undefined,
    key = own ? `${own.id}#${nick}` : nick
  let desk = desks.get(key)
  if (!desk) desks.set(key, (desk = createDesk(nick, own)))
  return desk
}

// Zmiana ceny przez wiele dni. Na krypto wymaga świec dziennych z giełdy, więc pobieramy je, gdy ktoś o nie spyta.
// Reszta ma kursy godzin z trzech miesięcy, te same, na których grają rywale.
const far = new Map<string, Candle[]>()
const sought = new Set<string>()
export async function learnDays(ids: string[], tell: () => void) {
  const since = Date.now() - 95 * DAY,
    line = ids.values()
  // Po dwie naraz, żeby wykres wybranego instrumentu nie czekał za całą listą.
  const work = async () => {
    for (const id of line) {
      if (sought.has(id)) continue
      sought.add(id)
      try {
        far.set(id, await history(assetOf(id), 86_400, since))
        tell()
      } catch {
        sought.delete(id)
      }
    }
  }
  await Promise.all([work(), work()])
}
export function changeOver(asset: Asset, days: number, price: number | undefined, now: number) {
  const from = now - days * DAY,
    old = far.get(asset.id)?.find((c) => c.t >= from)?.o
  return price && old ? (price / old - 1) * 100 : undefined
}
