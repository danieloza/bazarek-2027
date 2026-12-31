import { DatabaseSync, type StatementSync } from 'node:sqlite'
import { Arena } from '../worker/arena'
import type { Last, Middle, Source } from '../worker/prices'
import type { Sql, Value } from '../worker/tables'
import { isOpen, lagOf, stretch } from '../src/cfd/hours'
import { LEVERS, type Order } from '../src/cfd/ledger'
import type { Candle } from '../src/cfd/market'
import { RULES, type Step, type Table } from '../src/cfd/wire'

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
// Wtorek o 16:00 w Polsce. Wszystkie giełdy działają.
export const TUESDAY = Date.parse('2026-12-22T16:00:00+01:00')

export function memory(): Sql {
  const db = new DatabaseSync(':memory:'),
    ready = new Map<string, StatementSync>()
  let deep = 0
  return {
    all<T>(query: string, ...values: Value[]) {
      let statement = ready.get(query)
      if (!statement) ready.set(query, (statement = db.prepare(query)))
      return statement.all(...values) as T[]
    },
    atomic<T>(job: () => T) {
      const name = 'krok' + deep++
      db.exec('SAVEPOINT ' + name)
      try {
        return job()
      } catch (error) {
        db.exec('ROLLBACK TO ' + name)
        throw error
      } finally {
        db.exec('RELEASE ' + name)
        deep--
      }
    },
  }
}

// Świat z własnym zegarem i giełdą. Cena zmienia się tylko wtedy, gdy każe test, a świece powstają z tych zmian
// tak jak na prawdziwej giełdzie. Kursy z giełd akcji przychodzą z opóźnieniem.
export function world({ now = TUESDAY, sql = memory(), first = {} as Record<string, number> } = {}) {
  const market = { now, works: true, asked: 0, slow: 0, offers: true, live: true, looked: 0 }
  const log = new Map<string, [number, number][]>()
  const ticks = (id: string) => {
    if (!log.has(id)) log.set(id, [[0, first[id] ?? 100]])
    return log.get(id)!
  }
  const source: Source = async (asset, step, from) => {
    market.asked++
    if (market.slow) await new Promise((done) => setTimeout(done, market.slow))
    if (!market.works) throw Error('cisza')
    const size = step * 1000,
      until = market.now - lagOf(asset),
      list = ticks(asset.id),
      made: Candle[] = []
    let i = 0,
      price = list[0][1]
    // Nasz serwer kursów oddaje zawsze także ostatnią sesję.
    if (asset.market) {
      const today = stretch(asset.market, market.now),
        // Zaraz po otwarciu nie ma jeszcze żadnej pełnej minuty, więc zostaje wczorajsza sesja.
        early = market.now - today.from < 3 * MINUTE + lagOf(asset),
        last = early ? stretch(asset.market, today.from - 1) : today
      from = Math.min(from, Math.max(last.from, Math.min(last.to, market.now) - HOUR) - lagOf(asset))
    }
    for (let t = Math.floor(from / size) * size; t <= until; t += size) {
      while (i < list.length && list[i][0] < t) price = list[i++][1]
      const candle = { t, o: price, h: price, l: price, c: price }
      for (; i < list.length && list[i][0] < t + size && list[i][0] <= until; i++) {
        price = list[i][1]
        candle.h = Math.max(candle.h, price)
        candle.l = Math.min(candle.l, price)
        candle.c = price
      }
      // Poza sesją nie ma transakcji, więc nie ma też świec.
      if (isOpen(asset, t + lagOf(asset))) made.push(candle)
    }
    return made.slice(-720)
  }
  // Środek między ofertami. Zwykle leży tam, gdzie ostatnia transakcja, chyba że test go przesunie.
  const offers = new Map<string, number>()
  const middle: Middle = async ({ id }) => {
    if (!market.offers) throw Error('cisza')
    return offers.get(id) ?? ticks(id).at(-1)![1]
  }
  // Ostatnia transakcja na żywych rynkach. Zwykle jest sprzed sekundy, chyba że test uciszy instrument.
  const silent = new Map<string, number>()
  const last: Last = async (asset) => {
    market.looked++
    if (!market.works || !market.live) throw Error('cisza')
    const t = silent.get(asset.id) ?? market.now - 1000,
      candles = await source(asset, 60, market.now - 2 * HOUR)
    return {
      price: ticks(asset.id).findLast(([at]) => at <= t)![1],
      t,
      candles: candles.filter((c) => c.t + MINUTE <= market.now),
    }
  }
  const arena = new Arena(sql, source, middle, last, () => market.now)
  let serial = 0
  return {
    arena,
    market,
    source,
    sql,
    price: (id: string, price: number) => void ticks(id).push([market.now, price]),
    // Oferty kupna i sprzedaży odjechały, a nikt jeszcze nie zawarł transakcji.
    offer: (id: string, price: number) => void offers.set(id, price),
    // Od tej chwili nikt nie zawiera transakcji. Bez chwili handel wraca.
    hush: (id: string, since?: number) =>
      void (since === undefined ? silent.delete(id) : silent.set(id, since)),
    wait: (ms: number) => void (market.now += ms),
    // Mija czas, a serwer co minutę robi swoje.
    async run(ms: number) {
      for (const end = market.now + ms; market.now < end;) {
        market.now = Math.min(end, market.now + MINUTE)
        await arena.tick()
      }
    },
    player(nick: string, platform = 'Discord') {
      const found = arena.enter({ platform, subject: 'nr-' + nick, nick }, 'skrot-' + nick)
      if (typeof found === 'string' || 'masz' in found) throw Error('nie wchodzi')
      arena.accept(found.id, RULES)
      return found.id
    },
    act: (player: number, step: Step | { kind: 'again' }, n = 'n' + ++serial) =>
      arena.command(player, n, step),
    open: (player: number, order: Partial<Order> = {}) =>
      arena.command(player, 'n' + ++serial, {
        kind: 'open',
        order: { asset: 'BTC', long: true, stake: 1000, lever: 10, ...order },
      }),
    account: (player: number) => arena.mine(player)!.account,
    table: (round?: string) => JSON.parse(arena.table(round)!) as Table,
  }
}
export { LEVERS }
