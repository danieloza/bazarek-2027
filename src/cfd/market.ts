import { coins } from './coins'
import type { Market } from './hours'

// Instrumenty w grze. Kursy są prawdziwe: krypto idzie prosto z giełdy, a reszta przez nasz serwer (feed.ts).
export type Group = 'Krypto' | 'Akcje' | 'Indeksy' | 'Surowce' | 'Waluty'
export const groups: Group[] = ['Krypto', 'Akcje', 'Indeksy', 'Surowce', 'Waluty']
export type Asset = {
  id: string
  name: string
  group: Group
  // „kraj:symbol” z katalogu ikon, „metal:Au” albo kody flag po przecinku.
  icon: string
  unit: string
  digits: number
  // Różnica między ceną kupna i sprzedaży, jako część kursu.
  spread: number
  // Para na giełdzie krypto. Gra bez przerwy.
  pair?: string
  // Wszystko inne ma swój rynek i jego godziny.
  market?: Market
}
const crypto = ([id, name, digits, spread = 0.06, pair = id + '/USD']: (typeof coins)[number]): Asset => ({
  ...{ id, name, digits, pair },
  group: 'Krypto',
  icon: 'crypto:' + id,
  unit: '$',
  spread: spread / 100,
})
const made =
  (group: Group, spread: number, market: Market) =>
  (id: string, name: string, icon: string, unit: string, digits: number): Asset => ({
    ...{ id, name, group, icon, unit, digits, spread, market },
  })
const polish = made('Akcje', 0.0008, 'gpw'),
  american = made('Akcje', 0.0008, 'usa'),
  good = made('Surowce', 0.0005, 'goods'),
  money = made('Waluty', 0.0002, 'money')
export const assets: Asset[] = [
  ...coins.map(crypto),
  polish('CDR', 'CD Projekt', 'PL:CDR', 'zł', 2),
  polish('PKN', 'Orlen', 'PL:PKN', 'zł', 2),
  polish('KGH', 'KGHM', 'PL:KGH', 'zł', 2),
  american('NVDA', 'NVIDIA', 'US:NVDA', '$', 2),
  american('TSLA', 'Tesla', 'US:TSLA', '$', 2),
  american('AAPL', 'Apple', 'US:AAPL', '$', 2),
  made('Indeksy', 0.0003, 'usa')('SPX', 'S&P 500', 'US', 'pkt', 1),
  made('Indeksy', 0.0003, 'gpw')('W20', 'WIG20', 'PL', 'pkt', 1),
  made('Indeksy', 0.0003, 'xetra')('DAX', 'DAX', 'DE', 'pkt', 1),
  good('XAU', 'Złoto', 'metal:Au', '$', 1),
  good('XAG', 'Srebro', 'metal:Ag', '$', 3),
  good('OIL', 'Ropa', 'oil', '$', 2),
  money('EURPLN', 'EUR/PLN', 'EU,PL', 'zł', 4),
  money('USDPLN', 'USD/PLN', 'US,PL', 'zł', 4),
]
const known = new Map(assets.map((a) => [a.id, a]))
export const assetOf = (id: string) => known.get(id)!
// Na tym grają wymyśleni rywale. Kolejność bierze udział w losowaniu, więc każda zmiana tej listy przeliczyłaby
// od nowa trwający ranking.
export const played =
  'BTC ETH SOL XRP DOGE ADA CDR PKN KGH NVDA TSLA AAPL SPX W20 DAX XAU XAG OIL EURPLN USDPLN'
    .split(' ')
    .map(assetOf)

export type Candle = { t: number; o: number; h: number; l: number; c: number }
// Zakres cen w jednym odcinku czasu. open to pierwsza cena po przerwie w handlu: zlecenie, które cena
// przeskoczyła, wykonuje się właśnie po niej. close to ostatnia cena odcinka, jeśli ją znamy.
export type Span = { t: number; high: number; low: number; open?: number; close?: number }

// Kupno jest trochę droższe, sprzedaż trochę tańsza. Tę różnicę płaci gracz.
export const entryPrice = (asset: Asset, mid: number, long: boolean) =>
  mid * (1 + ((long ? 1 : -1) * asset.spread) / 2)
export const exitPrice = (asset: Asset, mid: number, long: boolean) =>
  mid * (1 - ((long ? 1 : -1) * asset.spread) / 2)
