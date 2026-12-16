import { indices } from './indices'
import { rankPlayers, type Standing } from './rank'
import { growth, listingId, teams, type Player } from './simulation'

// Wszystko, co panel gracza pokazuje dla wybranego miesiąca. Liczby te same co w rankingu.
export type Moment = {
  month: number
  table: Standing[]
  // Miejsce gracza w tabeli i numer jego wiersza.
  rank: number
  row: number
  // O ile miejsc w górę od poprzedniego miesiąca. Na koniec stycznia nie ma z czym porównać.
  climb: number | null
  team: { place: number; leader: string; mine: number; size: number }
}
const round = (v: number) => Number(v.toFixed(2))

export function seasonOf(players: Player[], self: Player): Moment[] {
  const mates = players.filter((p) => p.team === self.team)
  let before: number | null = null
  return self.series.slice(1).map((_, i) => {
    const month = i + 1
    const table = rankPlayers(players, false, month)
    const row = table.findIndex((r) => r.player === self)
    const { rank } = table[row]
    const climb = before === null ? null : before - rank
    before = rank
    const crews = teams(players, month)
    const own = round(growth(self.series, month))
    return {
      month,
      table,
      rank,
      row,
      climb,
      team: {
        place: 1 + crews.findIndex((c) => c.team === self.team),
        leader: crews[0].team,
        mine: 1 + mates.filter((p) => round(growth(p.series, month)) > own).length,
        size: mates.length,
      },
    }
  })
}

// Ilu graczy ma tę samą spółkę.
export function holdersOf(players: Player[]) {
  const counts = new Map<string, number>()
  for (const p of players)
    for (const s of p.stocks) {
      if (!s.t) continue
      const id = listingId({ symbol: s.t, country: s.country })
      counts.set(id, 1 + (counts.get(id) ?? 0))
    }
  return counts
}

export const badgeIds = ['rynek', 'streamer', 'czolowka', 'lider', 'rakieta', 'seria', 'skok', 'as'] as const
export type BadgeId = (typeof badgeIds)[number]
// Pierwszy miesiąc, w którym warunek był spełniony. Zero: jeszcze nigdy.
export function badgesOf(self: Player, boss: Player | undefined, moments: Moment[]): Record<BadgeId, number> {
  const first = (test: (m: Moment) => boolean) => moments.find(test)?.month ?? 0
  const up = (month: number) => month > 0 && self.series[month] > self.series[month - 1]
  return {
    rynek: first(({ month }) => self.series[month] > indices['S&P 500'][month]),
    streamer: first(({ month }) => !!boss && round(self.series[month]) > round(boss.series[month])),
    czolowka: first((m) => m.rank <= 50),
    lider: first((m) => m.team.mine === 1),
    rakieta: first(({ month }) => self.stocks.some((s) => s.series[month] >= 20)),
    seria: first(({ month }) => [0, 1, 2, 3].every((back) => up(month - back))),
    skok: first((m) => (m.climb ?? 0) >= 100),
    as: self.wild ? first(({ month }) => self.bonus[month] >= 20) : 0,
  }
}

// 1 miejsce, 2 miejsca, 5 miejsc, 12 miejsc, 22 miejsca.
export function plural(n: number, one: string, few: string, many: string) {
  const unit = Math.abs(n) % 10
  const teen = Math.abs(n) % 100
  if (Math.abs(n) === 1) return one
  return unit >= 2 && unit <= 4 && (teen < 12 || teen > 14) ? few : many
}

// Podsumowanie dotyczy własnego składu, również w panelu streamera.
// Przy równych wynikach zachowujemy pierwszy miesiąc i kolejność miejsc w składzie.
export function yearOf(self: Player, moments: Moment[]) {
  const final = moments[moments.length - 1]
  const changes = moments.map(({ month }) => ({ month, move: growth(self.series, month) }))
  const best = changes.reduce((a, b) => (round(b.move) > round(a.move) ? b : a))
  const peak = moments.reduce((a, b) => (b.rank < a.rank ? b : a))
  const stocks = self.stocks
    .filter((s) => s.t)
    .map((s) => ({ label: s.label, points: s.series[final.month] / 4 }))
    .sort((a, b) => b.points - a.points)
  return {
    final: { month: final.month, rank: final.rank, value: self.series[final.month] },
    best,
    peak: { month: peak.month, rank: peak.rank },
    stock: stocks[0],
    cash: stocks.length === 0,
  }
}
