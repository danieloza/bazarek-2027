import type { Stock } from './model'
import { locale, tr } from './lang'

// Kolejność w pliku to kolejność na liście: najpierw najbardziej znane.
// Ostatnia liczba wskazuje ikonkę w arkuszach ikony/*.webp, po 16 na plik.
type Raw = {
  markets: [country: string, market: string][]
  stocks: [market: number, symbol: string, name: string, icon: number, small?: 1][]
  crypto: [symbol: string, name: string, icon: number][]
  // Jeden znak na spółkę, w kolejności „stocks”. Numer branży zapisany w systemie o podstawie 36.
  kinds?: string
}
// Ceny i ikonki dzikich kart z dzikie.json, plik składa research/katalog/dzikie.mjs.
// Ikonka liczona od 1, zero albo brak oznacza, że obrazka albo ceny nie ma.
type Cities = { period: string; list: [city: string, price: number][] }
type RawWild = {
  date: string
  cities: Cities & { other: Cities }
  cards: [name: string, price?: number, icon?: number][]
  skins: [name: string, price?: number, icon?: number, wear?: string | 0, alias?: string][]
}
// note to stan skórki, np. FN.
export type Price = { value: number; unit: string; note?: string }
export type Catalog = {
  stocks: Stock[]
  crypto: Stock[]
  penny: Stock[]
  icons: Map<string, number>
  cards: Stock[]
  skins: Stock[]
  prices: Map<string, Price>
  // Z kiedy są ceny. Brak, gdy pliku z cenami nie udało się wczytać.
  wild: { date: string; cities: string; others: string } | null
}
// Arkusze dzikich kart mają własny folder, więc ich ikonki liczymy od dużej liczby.
export const WILD_ICONS = 1_600_000
export const money = ({ value, unit }: Price) =>
  value.toLocaleString(locale(), value < 100 ? { minimumFractionDigits: 2 } : undefined) + ' ' + tr(unit)

function unpackWild(raw: RawWild | null) {
  const icons: [string, number][] = []
  const prices = new Map<string, Price>()
  for (const [city, value] of raw ? [...raw.cities.list, ...raw.cities.other.list] : [])
    prices.set(`city:${city} · zł/m²`, { value, unit: 'zł/m²' })
  const list = (country: string, market: string, rows: RawWild['skins'] = []) =>
    rows.map(([name, value, icon, wear, alias]) => {
      const id = country + ':' + name
      if (icon) icons.push([id, WILD_ICONS + icon - 1])
      if (value) prices.set(id, { value, unit: 'zł', note: wear || undefined })
      return { symbol: name, name, country, market, alias }
    })
  return {
    cards: list('card', 'Karty TCG', raw?.cards),
    skins: list('skin', 'Skórki CS2', raw?.skins),
    icons,
    prices,
    wild: raw && { date: raw.date, cities: raw.cities.period, others: raw.cities.other.period },
  }
}

let cache: Promise<Catalog> | undefined
function unpack(raw: Raw, wild: RawWild | null): Catalog {
  const icons = new Map<string, number>()
  const stocks: Stock[] = []
  const alternative: Stock[] = []
  const small: Stock[] = []
  for (const [i, [m, symbol, name, icon, tiny]] of raw.stocks.entries()) {
    const [country, market] = raw.markets[m]
    const item = { symbol, name, country, market, kind: parseInt(raw.kinds?.[i] ?? '0', 36) }
    icons.set(country + ':' + symbol, icon)
    // NewConnect nie jest głównym rynkiem GPW, więc gra tylko jako dzika karta.
    if (market === 'NewConnect') alternative.push(item)
    else {
      stocks.push(item)
      if (tiny) small.push(item)
    }
  }
  const crypto = raw.crypto.map(([symbol, name, icon]) => {
    icons.set(`crypto:${symbol}`, icon)
    return { symbol, name, country: 'crypto', market: 'Krypto' }
  })
  const { icons: wildIcons, ...extra } = unpackWild(wild)
  for (const [id, icon] of wildIcons) icons.set(id, icon)
  return { stocks, crypto, penny: [...alternative, ...small], icons, ...extra }
}
// Wersja w jednym pliku ma dane w środku.
async function load(file: string, inlined: string) {
  const inline = document.getElementById(inlined)
  if (inline) return JSON.parse(inline.textContent || 'null')
  const res = await fetch(file)
  if (!res.ok) throw Error()
  return res.json()
}
export function getCatalog() {
  cache ??= Promise.all([
    load('./stocks.json', 'local-stocks'),
    // Bez cen kreator dalej działa, tylko mówi, że ich nie ma.
    load('./dzikie.json', 'local-wild').catch(() => null),
  ])
    .then(([raw, wild]) => unpack(raw, wild))
    .catch((e) => {
      cache = undefined
      throw e
    })
  return cache
}
