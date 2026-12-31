import {
  advance,
  bill,
  levelFor,
  midFor,
  shareAt,
  worth,
  type Account,
  type Mid,
  type Pending,
  type Position,
} from '../src/cfd/ledger'
import { nights, quick, stretch } from '../src/cfd/hours'
import { assetOf, type Asset } from '../src/cfd/market'
import {
  isDeal,
  type News,
  type Refusal,
  type Seen,
  type SeenClosed,
  type Step,
  type Waiting,
} from '../src/cfd/wire'
import type { Bar } from './prices'
import { act, assetIn } from './steps'

// Rachunek jednego gracza w jednej rundzie, wczytany z bazy na czas jednego kroku.
export type State = {
  // Bez zamkniętych ruchów, bo te mają własną tabelę.
  account: Account
  wait: Waiting[]
  // Numery ostatnich poleceń. Drugi raz to samo polecenie nic nie zrobi.
  done: string[]
  // Kolejny numer części zamkniętej pozycji.
  serial: number
  news: News[]
}
// Polecenie na żywym rynku, które czeka tylko na najbliższą transakcję.
export const hasty = ({ step, asset }: Pick<Waiting, 'step' | 'asset'>) =>
  quick(assetOf(asset)) && isDeal(step)
export type Book = { player: number; round: string; state: State; version: number; closed: number }
// Ruch, który trafia do listy ruchów wszystkich graczy.
export type Shout =
  | { kind: 'open'; t: number; trade: Seen }
  | { kind: 'close'; t: number; trade: SeenClosed }
  | { kind: 'out'; t: number }
  | { kind: 'again'; t: number; count: number }

export const seen = ({ id, asset, long, stake, lever, entry, at, paid }: Position): Seen => ({
  ...{ id, asset, long, stake, lever, entry, at, paid },
})
const seenClosed = (trade: Position & Pick<SeenClosed, 'exit' | 'end' | 'pnl' | 'why'>): SeenClosed => ({
  ...seen(trade),
  ...{ exit: trade.exit, end: trade.end, pnl: trade.pnl, why: trade.why },
})
export { seenClosed }

// Wszystkie zmiany rachunku idą przez tego pisarza. Zapamiętuje, o czym powiedzieć graczowi, a o czym wszystkim.
// mids to ostatnie rozliczone kursy wszystkich instrumentów.
export function writer(book: Book, mids: Mid) {
  const { state } = book,
    shouts: Shout[] = []
  const note = (news: News) => void (state.news = [news, ...state.news].slice(0, 15))
  const tell = (news: News) => {
    if (news.kind === 'close') {
      const { trade } = news
      // Części tej samej pozycji potrzebują różnych numerów także wtedy, gdy zamykają się w innych krokach.
      if (trade.id.includes('/')) trade.id = trade.id.replace(/\/.*$/, '/' + state.serial++)
      if (trade.why !== 'round') shouts.push({ kind: 'close', t: trade.end, trade: seenClosed(trade) })
    } else if (news.kind === 'open' || news.kind === 'fill')
      shouts.push({ kind: 'open', t: news.trade.at, trade: seen(news.trade) })
    note(news)
  }
  const set = (account: Account) => {
    if (account.out && !state.account.out) shouts.push({ kind: 'out', t: account.out + 1 })
    state.account = account
  }
  // Instrument, którego droga ceny właśnie się liczy. Jego ostatni kurs zna tylko ta droga.
  let moving = ''
  // Polecenie gracza po podanym kursie. Zwraca powód, jeśli się nie udało.
  const carry = (step: Step, mid: number, now: number): Refusal | undefined => {
    const next = act(state.account, step, mid, now, ({ id }) => (id === moving ? mid : mids(assetOf(id))))
    if (typeof next === 'string') return next
    if (step.kind === 'open') tell({ kind: 'open', trade: next.open[0] })
    if (step.kind === 'close') tell({ kind: 'close', trade: next.closed[0] })
    set(next)
  }
  // Wykonuje polecenie z kolejki. Gdy się nie uda, gracz dostaje wiadomość dlaczego.
  const serve = (wait: Waiting, mid: number, t: number, late = false) => {
    const { step, asset } = wait
    state.wait = state.wait.filter((w) => w !== wait)
    const why = late ? 'zamkniete' : carry(step, mid, t)
    if (why) note({ kind: 'lost', step, asset, t, why })
  }
  // Zmiany, które czekały na zamkniętej właśnie pozycji, nie mają już czego dotyczyć.
  const tidy = () =>
    void (state.wait = state.wait.filter(({ step }) => !('id' in step) || assetIn(step, state.account)))
  // Prowadzi rachunek przez drogę ceny jednego instrumentu i wykonuje po drodze polecenia, które na nią czekały.
  const play = (asset: Asset, bars: Bar[]) => {
    const go = (part: Bar[]) => {
      if (part.length) set(advance(state.account, new Map([[asset.id, part]]), tell, mids))
    }
    let rest = bars
    moving = asset.id
    for (const wait of state.wait.filter((w) => w.asset === asset.id).sort((a, b) => a.at - b.at)) {
      const first = rest.findIndex(({ t }) => t >= wait.due)
      if (first < 0) break
      go(rest.slice(0, first))
      rest = rest.slice(first)
      const { t, open } = rest[0]
      // Do końca sesji nie było już żadnej transakcji. Po cenie z następnej gracz mógłby wcale nie chcieć handlować.
      const late = asset.market && stretch(asset.market, t).from > wait.due
      serve(wait, open, t, late && /open|close/.test(wait.step.kind))
    }
    go(rest)
    moving = ''
  }
  return { tell, carry, serve, tidy, play, set, shouts }
}

// Wiersz tabeli positions.
export type Line = {
  id: string
  asset: string
  a: number | null
  b: number | null
  night: number | null
  shift: number | null
  low: number | null
  high: number | null
  due: number | null
}
// Początek numeru wiersza, w którym czeka pospieszne polecenie.
export const HASTY = 'q:'
const nothing = { a: null, b: null, night: null, shift: null, low: null, high: null, due: null }
// most: jaką część wkładu pozycja może jeszcze stracić, zanim trzeba zajrzeć do całego rachunku.
// early: ile nocy sprzed otwarcia pozycji baza dopiero wszystkim doliczy. Tej pozycji nie dotyczą, więc oddajemy je z góry.
function lineOf(p: Position, most: number, early: number): Line {
  const way = p.long ? 1 : -1,
    cut = 1 - (way * assetOf(p.asset).spread) / 2,
    // Margin call to strata całego wkładu, a stop loss leży bliżej.
    loss = levelFor(p, Math.max(-1, p.sl ?? -1, most)),
    // Kroczący stop loss trzeba przesunąć, gdy wynik urośnie ponad obecny poziom plus odstęp.
    goals = [p.tp, p.trail && (p.sl ?? -1) + p.trail].filter((n) => n !== undefined),
    goal = goals.length ? levelFor(p, Math.min(...goals)) : null,
    night = p.stake * p.lever * (p.night ?? 0),
    shift = (p.entry * way * (p.night ?? 0)) / cut,
    level = (mid: number | null) => mid && mid - early * shift
  return {
    ...{ id: p.id, asset: p.asset, due: null, night, shift },
    a: p.stake * (1 - p.lever * way - (p.paid ?? 0)) + early * night,
    b: (p.stake * p.lever * way * cut) / p.entry,
    low: level(p.long ? loss : goal),
    high: level(p.long ? goal : loss),
  }
}
const orderLine = (order: Pending): Line => ({
  ...nothing,
  ...{ id: order.id, asset: order.asset },
  [order.above ? 'high' : 'low']: midFor(order),
})
// Wszystko, na co w tym rachunku może zadziałać cena. since: do jakiej chwili baza doliczyła już noce na instrumencie.
export function linesOf(
  { account, wait }: State,
  mids: Mid,
  since: (asset: string) => number | undefined,
): Line[] {
  const { open, orders, cash } = account
  // Rachunek grający zyskiem ma wspólny margin call. Dopóki żadna pozycja nie straci swojej części majątku, cały
  // majątek na pewno nie zniknął, więc dopiero taki ruch budzi rachunek.
  const slack = cash < 0 ? worth(account, mids) / open.length : Infinity
  const most = (p: Position) => {
    const mid = mids(assetOf(p.asset))
    return (mid ? shareAt(p, mid) : 0) - slack / p.stake
  }
  return [
    ...open.map((p) => lineOf(p, most(p), nights(since(p.asset) ?? p.at, p.at))),
    ...orders.map(orderLine),
    ...wait.map((one) => ({
      ...nothing,
      ...{ id: (hasty(one) ? HASTY : 'w:') + one.n, asset: one.asset, due: one.due },
    })),
  ]
}
export const billed = (account: Account, until: (asset: string) => number): Account => ({
  ...account,
  open: account.open.map((p) => bill(p, until(p.asset))),
})
