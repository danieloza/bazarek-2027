import catalog from '../../api/instruments.json' with { type: 'json' }
import { coins } from './coins'
import type { Market } from './hours'
import { later, words } from '../lang'

// Instrumenty w grze. Kursy są prawdziwe: krypto idzie prosto z giełdy, a reszta przez nasz serwer (feed.ts).
export type Group = 'Krypto' | 'Akcje' | 'Indeksy' | 'Surowce' | 'Waluty'
export const groups: Group[] = later(['Krypto', 'Akcje', 'Indeksy', 'Surowce', 'Waluty'])
export type Asset = {
  id: string
  name: string
  group: Group
  // „kraj:symbol” z katalogu ikon, „metal:Au”, „glyph:wheat” albo kody flag po przecinku.
  icon: string
  unit: string
  digits: number
  // Różnica między ceną kupna i sprzedaży, jako część kursu.
  spread: number
  // Para na giełdzie krypto. Gra bez przerwy.
  pair?: string
  // Wszystko inne ma swój rynek i jego godziny.
  market?: Market
  // Kraj spółki, gdy jest inny niż Polska i Stany. Widać go po fladze.
  land?: string
  // Fundusz notowany na giełdzie. Kupuje cały koszyk, więc nie ma jednej branży ani własnych raportów.
  fund?: true
  // Wycofany z gry. Dawne pozycje dalej mają kurs i nazwę, ale nowych nie da się otworzyć.
  old?: true
}
const crypto = ([id, name, digits, spread = 0.06, pair = id + '/USD']: (typeof coins)[number]): Asset => ({
  ...{ id, name, digits, pair },
  group: 'Krypto',
  icon: `crypto:${id}`,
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
  // Trzy grupy walut, od najczęściej handlowanych. Spread jest szerszy od szumu, jaki dana para ma w źródle, więc nie
  // da się zarabiać na samym szumie. Nie ma tu par, których kurs w źródle skacze sam z siebie (GBP/PLN, EUR/CZK
  // i pary z jenem poza USD/JPY), ani liry, która traci tak równo, że zysk byłby pewny. Pomiary: docs/cfd-liga.md.
  money = made('Waluty', 0.0002, 'money'),
  cross = made('Waluty', 0.0004, 'money'),
  exotic = made('Waluty', 0.0008, 'money')
const contracts = made('Surowce', 0.0008, 'xyz')
// Spread w procentach tam, gdzie kurs w źródle skacze szerzej, niż wynosi spread całej grupy. Inaczej na samym
// odbijaniu między kupnem a sprzedażą dałoby się zarabiać. Pomiary: docs/cfd-liga.md.
const wider: Record<string, number | undefined> = catalog.spreads
// Te indeksy liczy się z całej Europy.
const index = (market: Market, flag: string, names: Record<string, string>) =>
  Object.entries(names).map(([id, name]) =>
    made('Indeksy', 0.0003, market)(id, name, id.startsWith('STOXX') ? 'EU' : flag, 'pkt', 1),
  )
// Skrót na giełdzie i w katalogu ikon. W grze jest inny, gdy taki sam ma już kryptowaluta albo spółka z innego kraju.
const twins: Record<string, string | undefined> = catalog.twins
const tickerOf = (id: string) => twins[id] ?? id
// Tańsze akcje zmieniają w Europie cenę o ułamek centa.
const finer: Record<string, number | undefined> = catalog.digits
const digitsOf = (id: string) => finer[id] ?? 2
const european = (market: Market, land: string, names: Record<string, string>) =>
  Object.entries(names).map(([id, name]) => ({
    ...made('Akcje', 0.0008, market)(id, name, `${land}:${tickerOf(id)}`, '€', digitsOf(id)),
    land,
  }))
const fund =
  (group: Group) =>
  ([id, [name, icon]]: [string, string[]]): Asset => ({
    ...made(group, 0.0008, 'usa')(id, name, icon, '$', 2),
    fund: true,
  })
const every: Asset[] = [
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
  ...index('paris', 'FR', catalog.indexes.paris),
  ...index('milan', 'IT', catalog.indexes.milan),
  ...index('madrid', 'ES', catalog.indexes.madrid),
  ...index('hongkong', 'HK', catalog.indexes.hongkong),
  ...Object.entries(catalog.xyz).map(([id, [name, icon, digits]]) =>
    contracts('HL' + id, String(name), String(icon), '$', Number(digits)),
  ),
  // Kontrakty z CME, opóźnione o 10 minut. Zastąpiły je te z góry, z kursem na żywo.
  { ...good('XAU', later('Złoto CME'), 'metal:Au', '$', 1), old: true },
  { ...good('XAG', later('Srebro CME'), 'metal:Ag', '$', 3), old: true },
  { ...good('OIL', later('Ropa CME'), 'oil', '$', 2), old: true },
  money('EURPLN', 'EUR/PLN', 'EU,PL', 'zł', 4),
  money('USDPLN', 'USD/PLN', 'US,PL', 'zł', 4),
  cross('CHFPLN', 'CHF/PLN', 'CH,PL', 'zł', 4),
  money('EURUSD', 'EUR/USD', 'EU,US', '$', 4),
  money('GBPUSD', 'GBP/USD', 'GB,US', '$', 4),
  money('USDJPY', 'USD/JPY', 'US,JP', '¥', 2),
  money('AUDUSD', 'AUD/USD', 'AU,US', '$', 4),
  cross('USDCHF', 'USD/CHF', 'US,CH', 'CHF', 4),
  cross('USDCAD', 'USD/CAD', 'US,CA', 'CAD', 4),
  cross('NZDUSD', 'NZD/USD', 'NZ,US', '$', 4),
  cross('EURGBP', 'EUR/GBP', 'EU,GB', '£', 4),
  cross('EURCHF', 'EUR/CHF', 'EU,CH', 'CHF', 4),
  cross('GBPCHF', 'GBP/CHF', 'GB,CH', 'CHF', 4),
  cross('EURAUD', 'EUR/AUD', 'EU,AU', 'AUD', 4),
  cross('EURCAD', 'EUR/CAD', 'EU,CA', 'CAD', 4),
  exotic('EURHUF', 'EUR/HUF', 'EU,HU', 'Ft', 2),
  exotic('EURSEK', 'EUR/SEK', 'EU,SE', 'SEK', 3),
  exotic('EURNOK', 'EUR/NOK', 'EU,NO', 'NOK', 3),
  exotic('USDMXN', 'USD/MXN', 'US,MX', 'MXN', 3),
  exotic('USDZAR', 'USD/ZAR', 'US,ZA', 'ZAR', 3),
  ...Object.entries(catalog.pl).map(([id, name]) =>
    polish(id, name, 'PL:' + tickerOf(id), 'zł', digitsOf(id)),
  ),
  ...Object.entries(catalog.us).map(([id, name]) => american(id, name, 'US:' + tickerOf(id), '$', 2)),
  // Spółki z całego świata, których akcje są też na giełdzie w Nowym Jorku. Mają więc kurs na żywo i raporty w SEC.
  ...Object.entries(catalog.world).flatMap(([land, names]) =>
    Object.entries(names).map(([id, name]) => ({
      ...american(id, name, 'US:' + tickerOf(id), '$', 2),
      land,
    })),
  ),
  ...european('xetra', 'DE', catalog.de),
  ...european('paris', 'FR', catalog.europe.paris),
  ...european('amsterdam', 'NL', catalog.europe.amsterdam),
  ...european('milan', 'IT', catalog.europe.milan),
  ...european('madrid', 'ES', catalog.europe.madrid),
  // W Hongkongu skrótem spółki jest numer, a w grze stoi przed nim HK.
  ...Object.entries(catalog.hongkong).map(([id, name]) => ({
    ...made('Akcje', 0.0008, 'hongkong')(id, name, 'HK:' + id.slice(2), 'HK$', digitsOf(id)),
    land: 'HK',
  })),
  ...index('usa', 'US', catalog.indexes.usa),
  ...index('gpw', 'PL', catalog.indexes.gpw),
  ...index('xetra', 'DE', catalog.indexes.xetra),
  ...index('amsterdam', 'NL', catalog.indexes.amsterdam),
  ...index('london', 'GB', catalog.indexes.london),
  ...Object.entries(catalog.futures).map(([id, [name, flag]]) =>
    made('Indeksy', 0.0008, 'xyz')('HL' + id, name, flag, 'pkt', 1),
  ),
  // Spółki, których akcji nie ma w Nowym Jorku, za to kontrakt na nie działa przez całą dobę.
  ...Object.entries(catalog.perpetual).map(([id, [name, icon]]) => ({
    ...made('Akcje', 0.0008, 'xyz')('HL' + id, name, icon, '$', 2),
    land: icon.slice(0, 2),
  })),
  // Fundusze z Nowego Jorku mają kurs na żywo. To one dają w grze rynki, których sam indeks albo towar jest w źródle
  // opóźniony albo skacze przy zmianie kontraktu.
  ...Object.entries(catalog.etf).map(fund('Indeksy')),
  ...Object.entries(catalog.funds).map(fund('Surowce')),
  // Waluty dołożone 2 stycznia 2027. Są za szumne na węższy spread.
  exotic('GBPAUD', 'GBP/AUD', 'GB,AU', 'AUD', 4),
  exotic('GBPCAD', 'GBP/CAD', 'GB,CA', 'CAD', 4),
  exotic('GBPNZD', 'GBP/NZD', 'GB,NZ', 'NZD', 4),
  exotic('EURNZD', 'EUR/NZD', 'EU,NZ', 'NZD', 4),
  exotic('USDSGD', 'USD/SGD', 'US,SG', 'SGD', 4),
  exotic('USDCNH', 'USD/CNH', 'US,CN', 'CNH', 4),
  exotic('EURCNH', 'EUR/CNH', 'EU,CN', 'CNH', 4),
  exotic('USDDKK', 'USD/DKK', 'US,DK', 'DKK', 4),
  exotic('USDHUF', 'USD/HUF', 'US,HU', 'Ft', 2),
  exotic('EURMXN', 'EUR/MXN', 'EU,MX', 'MXN', 3),
  exotic('GBPSEK', 'GBP/SEK', 'GB,SE', 'SEK', 3),
  exotic('GBPNOK', 'GBP/NOK', 'GB,NO', 'NOK', 3),
]
// Nazwę po polsku mają surowce i fundusze, więc każda tłumaczy się dopiero przy czytaniu.
export const assets = every.map((asset) => {
  const own = wider[asset.id]
  return words({ ...asset, spread: own ? own / 100 : asset.spread }, 'name')
})
// Kraj, z którego jest spółka. Reszta instrumentów nie ma jednego kraju.
export const homeOf = ({ group, market, land }: Asset) =>
  group === 'Akcje' ? (land ?? (market === 'gpw' ? 'PL' : 'US')) : undefined
// Czym można grać.
export const offered = assets.filter(({ old }) => !old)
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
