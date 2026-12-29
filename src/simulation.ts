import { indices, type IndexName } from './indices'
import { CASH, crews, isCash, type Entry } from './model'
import { sample } from './stage'
import { reserved } from './streamers'
import { tr, words } from './lang'

export { indices, type IndexName }

export const months = words([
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
])
// Oś wykresu: start gry i dwanaście miesięcy.
export const steps = months.length + 1
export const checkpoint = (i: number) => (i ? months[i - 1] : 'Start')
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
export const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / (values.length || 1)
export type Ticker = { symbol: string; country: string }
const abroad: Record<string, string> = { ASML: 'NL', RHM: 'DE' }
const gpw = (symbol: string): Ticker => ({ symbol, country: 'PL' })
const world = (symbol: string): Ticker => ({ symbol, country: abroad[symbol] || 'US' })
export const listingId = ({ country, symbol }: Ticker) => country + ':' + symbol
// Zachowaj wyniki stałych spółek demo. Inne notowania tego samego symbolu mają własny przebieg.
const demoListings = new Set([...pl.map(gpw), ...other.map(world)].map(listingId))
const flat = (month: number) => Array.from({ length: month + 1 }, () => 0)
// month: ostatni miesiąc, dla którego są wyniki. W trakcie sezonu reszta roku jeszcze nie istnieje.
export function listingPath(ticker: Ticker, month = 12) {
  if (!sample || isCash(ticker)) return flat(month)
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
    bonus: sample ? pathFor(wild, 1.8).slice(0, month + 1) : flat(month),
    series: Array.from({ length: month + 1 }, (_, i) => mean(stocks.map((s) => s.series[i]))),
  }
}
export type Player = ReturnType<typeof stats>
export const last = (a: number[]) => a[a.length - 1]
// Dwunastu streamerów i 288 wymyślonych graczy.
function invent(entry: Entry | null, month: number) {
  const perTeam = 25
  return crews.flatMap((team, i) =>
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
}
// Gracze w rankingu. Poza trybem pokazowym jest nim tylko właściciel zatwierdzonego składu.
export function simulate(entry: Entry | null, month = 12) {
  const players: Player[] = sample ? invent(entry, month) : []
  if (entry)
    players.push(
      stats(
        // Nazwa streamera jest zastrzeżona. Ktoś inny z takim nickiem dostaje dopisek.
        !entry.streamer && reserved(entry.nick) ? tr`${entry.nick} (gracz)` : entry.nick,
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

// Zmiana w samym miesiącu, liczona od stanu z końca poprzedniego.
export const growth = (series: number[], month: number) =>
  100 * ((100 + series[month]) / (100 + series[month - 1]) - 1)
export function teams(players: Player[], month: number) {
  const score = (p: Player) => (month === 0 ? last(p.series) : growth(p.series, month))
  return crews
    .map((team, i) => {
      const group = players.filter((p) => p.team === team).sort((a, b) => score(b) - score(a))
      // Przed startem w teamie może nie być jeszcze nikogo, nawet jego streamera.
      const leader: Player | undefined = group[0]
      const streamer = group.find((p) => p.streamer)
      const own = streamer ? score(streamer) : 0
      return {
        i,
        team,
        top: group.slice(0, 13),
        leader,
        streamer,
        streamerValue: own,
        streamerPlace: 1 + group.filter((p) => +score(p).toFixed(2) > +own.toFixed(2)).length,
        value: mean(group.slice(0, 10).map(score)),
        personal: leader ? score(leader) : 0,
        total: group.length,
      }
    })
    .sort((a, b) => b.value - a.value)
}
