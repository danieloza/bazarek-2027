import { countriesFor } from './countries'
import { kindsFor } from './kinds'
import { fold, stockId, type Stock } from './model'

// Przygotowanie 31 tysięcy nazw trwa chwilę, więc robimy to raz na listę i dopiero przy pierwszym szukaniu.
const keys = new WeakMap<Stock[], { symbol: string; name: string }[]>()
function keysOf(items: Stock[]) {
  let list = keys.get(items)
  if (!list) {
    list = items.map((s) => ({ symbol: fold(s.alias ?? s.symbol), name: fold(s.name) }))
    keys.set(items, list)
  }
  return list
}

// Szuka po nazwie, symbolu, kraju i branży: „Japonia” da japońskie spółki, a „gry Japonia” tylko te od gier.
export function searchStocks(
  items: Stock[],
  { query, country = '', kind = 0 }: { query: string; country?: string; kind?: number },
  popular?: Map<string, number>,
) {
  const full = fold(query.trim())
  const words = full.split(/\s+/).filter(Boolean)
  const places = words.map(countriesFor)
  const types = words.map(kindsFor)
  const text = words.length ? keysOf(items) : []
  const groups: Stock[][] = [[], [], [], []]
  items.forEach((s, i) => {
    if ((country && s.country !== country) || (kind && s.kind !== kind)) return
    if (!words.length) return void groups[0].push(s)
    const { symbol, name } = text[i]
    const whole =
      symbol === full || name === full ? 0 : symbol.startsWith(full) || name.startsWith(full) ? 1 : 9
    let described = false
    for (const [w, word] of words.entries()) {
      if (places[w].has(s.country) || types[w].has(s.kind ?? 0)) described = true
      else if (!name.includes(word) && !symbol.includes(word)) return
      // Przy nazwie kraju przypadkowy fragment nazwy obcej spółki nie wystarczy.
      else if (places[w].size && whole > 1) return
    }
    groups[whole < 2 ? whole : described ? 2 : 3].push(s)
  })
  if (!popular) return groups.flat()
  const picks = (s: Stock) => popular.get(stockId(s)) ?? 0
  // Katalog ma własną kolejność (od najbardziej znanych), a wybory graczy idą przed nią.
  return groups.flatMap((g) => g.sort((a, b) => picks(b) - picks(a)))
}
