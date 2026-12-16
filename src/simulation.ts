import { indices, type IndexName } from './indices'
import { CASH, crews, isCash, type Entry } from './model'
import { reserved } from './streamers'

export { indices, type IndexName }

export const months = [
  'Styczeń',
  'Luty',
  'Marzec',
  'Kwiecień',
  'Maj',
  'Czerwiec',
  'Lipiec',
  'Sierpień',
  'Wrzesień',
  'Październik',
  'Listopad',
  'Grudzień',
]
export const checkpoints = ['Start', ...months]
const pl = [
  'CDR',
  'XTB',
  'MBK',
  'PKO',
  'LPP',
  'PLW',
  'DNP',
  'PKN',
  'JSW',
  'KGH',
  'PZU',
  'MIL',
  'ALE',
  'PEO',
  'ACP',
  '11B',
  'PGE',
  'BFT',
]
const other = [
  'AAPL',
  'NVDA',
  'JPM',
  'TSLA',
  'ASML',
  'BABA',
  'MSFT',
  'AMD',
  'COIN',
  'NFLX',
  'AMZN',
  'IBM',
  'META',
  'GOOGL',
  'PYPL',
  'RHM',
  'SPOT',
  'TSM',
]
const nicks = [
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
// Nazwa i „kraj:symbol” potrzebny do ikonki.
const wilds = [
  ['Złoto', 'metal:Au'],
  ['Bitcoin (BTC)', 'crypto:BTC'],
  ['Srebro', 'metal:Ag'],
  ['Gdańsk · zł/m²', 'city:Gdańsk'],
  ['Charizard · Base Set 4/102', 'card:Charizard · Base Set 4/102'],
  ['Karambit · Doppler Sapphire', 'skin:Karambit · Doppler Sapphire'],
  ['Platyna', 'metal:Pt'],
  ['Ethereum (ETH)', 'crypto:ETH'],
  ['Black Lotus · Alpha', 'card:Black Lotus · Alpha'],
  ['Kraków · zł/m²', 'city:Kraków'],
  ['Pallad', 'metal:Pd'],
  ['Solana (SOL)', 'crypto:SOL'],
] as const
// Repeatable synthetic market paths. Same instrument, same result in every lineup.
function pathFor(key: string, vol = 1) {
  let seed = 127
  for (const char of key) seed = (seed * 31 + char.charCodeAt(0)) % 2147483647
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const out = [0]
  for (let m = 1; m <= 12; m++)
    out.push(
      out[m - 1] + (rnd() - 0.45) * 13 * vol + (indices['S&P 500'][m] - indices['S&P 500'][m - 1]) * 0.52,
    )
  return out
}
export const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
export type Ticker = { symbol: string; country: string }
const abroad: Record<string, string> = { ASML: 'NL', RHM: 'DE' }
const gpw = (symbol: string): Ticker => ({ symbol, country: 'PL' })
const world = (symbol: string): Ticker => ({ symbol, country: abroad[symbol] || 'US' })
export const listingId = ({ country, symbol }: Ticker) => country + ':' + symbol
// Zachowaj wyniki stałych spółek demo. Inne notowania tego samego symbolu mają własny przebieg.
const demoListings = new Set([...pl.map(gpw), ...other.map(world)].map(listingId))
// month: ostatni miesiąc, dla którego są wyniki. W trakcie sezonu reszta roku jeszcze nie istnieje.
export function listingPath(ticker: Ticker, month = 12) {
  if (isCash(ticker)) return checkpoints.slice(0, month + 1).map(() => 0)
  const id = listingId(ticker)
  return pathFor(demoListings.has(id) ? ticker.symbol : id).slice(0, month + 1)
}
function stats(
  nick: string,
  team: string,
  tickers: Ticker[],
  [wild, wildId = '']: readonly [name: string, id?: string],
  kind: { self?: boolean; streamer?: boolean },
  month: number,
) {
  const stocks = tickers.map((ticker) => ({
    t: ticker.symbol,
    country: ticker.country,
    label: isCash(ticker)
      ? CASH
      : tickers.some((other) => other.symbol === ticker.symbol && other.country !== ticker.country)
        ? listingId(ticker)
        : ticker.symbol,
    series: listingPath(ticker, month),
  }))
  return {
    nick,
    team,
    stocks,
    self: !!kind.self,
    streamer: !!kind.streamer,
    wild,
    wildId,
    bonus: pathFor(wild, 1.8).slice(0, month + 1),
    series: checkpoints.slice(0, month + 1).map((_, i) => mean(stocks.map((s) => s.series[i]))),
  }
}
export type Player = ReturnType<typeof stats>
export const last = (a: number[]) => a[a.length - 1]
export function simulate(entry: Entry | null, month = 12) {
  const perTeam = 25
  const players = crews.flatMap((team, i) =>
    Array.from({ length: perTeam }, (_, j) => j).flatMap((j) => {
      const a = (i * 7 + j) % pl.length,
        b = (i * 3 + j * 5) % other.length
      // Streamer gra w swoim teamie jak każdy inny.
      const streamer = j === 0
      // Prawdziwy skład streamera zastępuje jego skład z symulacji.
      if (streamer && entry?.streamer && entry.team === team) return []
      const nick = streamer ? team : nicks[(i + j * 5) % nicks.length] + '_' + (perTeam * i + j + 1)
      return stats(
        !streamer && nick.toLowerCase() === entry?.nick.toLowerCase() ? nick + '_demo' : nick,
        team,
        [
          gpw(pl[a]),
          gpw(pl[(a + 2 + (j % 7)) % pl.length]),
          world(other[b]),
          world(other[(b + 1 + (i % 9)) % other.length]),
        ],
        j % 3 === 0 ? wilds[(i * 5 + j) % 12] : [''],
        { streamer },
        month,
      )
    }),
  )
  if (entry)
    players.push(
      stats(
        // Nazwa streamera jest zastrzeżona. Ktoś inny z takim nickiem dostaje dopisek.
        !entry.streamer && reserved(entry.nick) ? entry.nick + ' (gracz)' : entry.nick,
        entry.team,
        entry.picks.slice().sort((a, b) => Number(b.country === 'PL') - Number(a.country === 'PL')),
        [entry.wild, entry.wildId],
        { self: true, streamer: entry.streamer },
        month,
      ),
    )
  players.sort((a, b) => last(b.series) - last(a.series))
  return players
}
export type Quote = { name: string; value: number; country?: string }
// The same paths as in every lineup, so the tapes always agree with the ranking.
export function quotes(entry: Entry | null, month = 12): Record<'gpw' | 'world', Quote[]> {
  const list = (base: string[], polish: boolean) => {
    const own = (entry?.picks ?? []).filter((s) => !isCash(s) && (s.country === 'PL') === polish)
    const all = new Map<string, Ticker>()
    for (const ticker of [...own, ...base.map(polish ? gpw : world)]) all.set(listingId(ticker), ticker)
    return [...all.values()].map((ticker) => ({
      name: ticker.symbol,
      country: ticker.country,
      value: last(listingPath(ticker, month)),
    }))
  }
  // Pasek pokazuje dwa indeksy. Resztę świata gracz znajdzie w rankingu i porównaniach.
  const benchmarks = (['S&P 500', 'Nasdaq-100'] as const).map((name) => ({
    name,
    value: indices[name][month],
  }))
  return { gpw: list(pl, true), world: [...benchmarks, ...list(other, false)] }
}
// Zmiana w samym miesiącu, liczona od stanu z końca poprzedniego.
export const growth = (series: number[], month: number) =>
  100 * ((100 + series[month]) / (100 + series[month - 1]) - 1)
export function teams(players: Player[], month: number) {
  const score = (p: Player) => (month === 0 ? last(p.series) : growth(p.series, month))
  return crews
    .map((team, i) => {
      const group = players.filter((p) => p.team === team).sort((a, b) => score(b) - score(a))
      const streamer = group.find((p) => p.streamer)!
      return {
        i,
        team,
        top: group.slice(0, 13),
        leader: group[0],
        streamer,
        streamerValue: score(streamer),
        streamerPlace: 1 + group.filter((p) => +score(p).toFixed(2) > +score(streamer).toFixed(2)).length,
        value: mean(group.slice(0, 10).map(score)),
        personal: score(group[0]),
        total: group.length,
      }
    })
    .sort((a, b) => b.value - a.value)
}
