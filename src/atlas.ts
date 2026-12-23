import { isCash, type Stock } from './model'
import { listingId, type Player } from './simulation'

export type AtlasRow = { stock: Stock; count: number; series: number[] }

export function atlasRows(
  stocks: Stock[],
  players: Player[],
  scope: { team?: string; mine?: boolean; kind?: number },
): AtlasRow[] {
  const picks = new Map<string, { count: number; series: number[] }>()
  for (const player of players) {
    if ((scope.mine && !player.self) || (scope.team && player.team !== scope.team)) continue
    for (const { t: symbol, country, series } of player.stocks) {
      if (isCash({ symbol })) continue
      const id = listingId({ country, symbol })
      const pick = picks.get(id)
      // Każde notowanie ma tę samą serię we wszystkich składach.
      if (pick) pick.count++
      else picks.set(id, { count: 1, series })
    }
  }

  const rows: AtlasRow[] = []
  for (const stock of stocks) {
    if (isCash(stock) || (scope.kind && stock.kind !== scope.kind)) continue
    const pick = picks.get(listingId(stock))
    if (!pick && (scope.mine || scope.team)) continue
    rows.push({ stock, count: pick?.count ?? 0, series: pick?.series ?? [] })
  }
  return rows.sort((a, b) => b.count - a.count)
}

// Kraj notowania, nie siedziby emitenta. Każdy wybór w składzie ma tę samą wagę.
export function atlasCountries(rows: AtlasRow[], month: number) {
  const totals = new Map<string, { count: number; size: number; sum: number; samples: number }>()
  for (const { stock, count, series } of rows) {
    let total = totals.get(stock.country)
    if (!total) {
      total = { count: 0, size: 0, sum: 0, samples: 0 }
      totals.set(stock.country, total)
    }
    total.size++
    total.count += count
    if (count && Number.isFinite(series[month])) {
      total.sum += series[month] * count
      total.samples += count
    }
  }
  return Array.from(totals, ([code, { count, size, sum, samples }]) => ({
    code,
    count,
    size,
    result: samples ? sum / samples : null,
  })).sort((a, b) => b.count - a.count)
}
