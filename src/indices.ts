import { sample } from './stage'
import { later } from './lang'

// Indeksy, z którymi porównujemy graczy. Czwarta kolumna to wynik z wymyślonego sezonu, tylko dla trybu pokazowego.
// „tv” to symbol, który TradingView pozwala osadzić na stronie. Część indeksów jest tam zablokowana,
// więc wskazujemy kontrakt CFD albo fundusz ETF na ten sam rynek (sprawdzone 14 grudnia 2026 r.).
const table = [
  ['WIG20', 'PL', 'Polska', 6.84, 'GPW:WIG20'],
  ['mWIG40', 'PL', 'Polska', 8.12, 'GPW:MWIG40'],
  ['sWIG80', 'PL', 'Polska', 3.27, 'GPW:SWIG80'],
  ['WIG', 'PL', 'Polska', 6.31, 'GPW:WIG'],
  ['S&P 500', 'US', 'Ameryki', 9.43, 'FOREXCOM:SPXUSD', 'CFD'],
  ['Nasdaq-100', 'US', 'Ameryki', 13.16, 'FOREXCOM:NSXUSD', 'CFD'],
  ['Dow Jones', 'US', 'Ameryki', 5.86, 'FOREXCOM:DJI', 'CFD'],
  ['Russell 2000', 'US', 'Ameryki', 2.74, 'CAPITALCOM:RTY', 'CFD'],
  ['S&P/TSX', 'CA', 'Ameryki', 4.91, 'TSX:TSX'],
  ['Bovespa', 'BR', 'Ameryki', 11.38, 'BMFBOVESPA:IBOV'],
  ['S&P/BMV IPC', 'MX', 'Ameryki', -1.62, 'AMEX:EWW', 'ETF'],
  ['Euro Stoxx 50', 'EU', 'Europa', 5.22, 'CAPITALCOM:EU50', 'CFD'],
  ['DAX', 'DE', 'Europa', 7.65, 'XETR:DAX'],
  ['FTSE 100', 'GB', 'Europa', 3.94, 'FOREXCOM:UKXGBP', 'CFD'],
  ['CAC 40', 'FR', 'Europa', 1.87, 'EURONEXT:PX1'],
  ['FTSE MIB', 'IT', 'Europa', 8.73, 'INDEX:FTSEMIB'],
  ['IBEX 35', 'ES', 'Europa', 10.26, 'BME:IBC'],
  ['AEX', 'NL', 'Europa', 4.48, 'EURONEXT:AEX'],
  ['SMI', 'CH', 'Europa', 2.15, 'SIX:SMI'],
  ['BEL 20', 'BE', 'Europa', 0.64, 'EURONEXT:BEL20'],
  ['ATX', 'AT', 'Europa', 6.07, 'VIE:ATX'],
  ['OMX Stockholm 30', 'SE', 'Europa', 3.51, 'OMXSTO:OMXS30'],
  ['OMX Copenhagen 25', 'DK', 'Europa', -2.83, 'OMXCOP:OMXC25'],
  ['OMX Helsinki 25', 'FI', 'Europa', 1.29, 'OMXHEX:OMXH25'],
  ['OBX', 'NO', 'Europa', 5.43, 'OSL:OBX'],
  ['PX', 'CZ', 'Europa', 7.18, 'PSECZ:PX'],
  ['BUX', 'HU', 'Europa', 12.04, 'BET:BUX'],
  ['Nikkei 225', 'JP', 'Azja i Pacyfik', 8.96, 'INDEX:NKY'],
  ['Hang Seng', 'HK', 'Azja i Pacyfik', -3.47, 'HSI:HSI'],
  ['CSI 300', 'CN', 'Azja i Pacyfik', -0.92, 'SSE:000300'],
  ['KOSPI', 'KR', 'Azja i Pacyfik', 14.72, 'AMEX:EWY', 'ETF'],
  ['TAIEX', 'TW', 'Azja i Pacyfik', 15.31, 'AMEX:EWT', 'ETF'],
  ['Sensex', 'IN', 'Azja i Pacyfik', 6.55, 'BSE:SENSEX'],
  ['ASX 200', 'AU', 'Azja i Pacyfik', 2.98, 'CAPITALCOM:AU200', 'CFD'],
  ['IDX Composite', 'ID', 'Azja i Pacyfik', -4.16, 'IDX:COMPOSITE'],
  ['MSCI World', 'WORLD', 'Świat', 7.92, 'AMEX:URTH', 'ETF'],
  ['Tadawul', 'SA', 'Świat', 0.35, 'AMEX:KSA', 'ETF'],
  ['FTSE/JSE Top 40', 'ZA', 'Świat', 7.74, 'AMEX:EZA', 'ETF'],
] as const satisfies readonly (readonly [
  name: string,
  country: string,
  region: string,
  result: number,
  tv: string,
  proxy?: 'CFD' | 'ETF',
])[]

export type IndexName = (typeof table)[number][0]
export type Region = (typeof table)[number][2]
export type Benchmark = {
  name: IndexName
  country: string
  region: Region
  tv: string
  proxy?: 'CFD' | 'ETF'
  series: number[]
}
export const regions: Region[] = later(['Polska', 'Europa', 'Ameryki', 'Azja i Pacyfik', 'Świat'])

// Od tych dwóch przebiegów zależą wyniki wszystkich spółek w symulacji. Nie zmieniaj ich.
const fixed: Partial<Record<IndexName, number[]>> = {
  'S&P 500': [0, 2.1, 1.3, 4.7, 2.5, 4.5, 6.1, 5.2, 6.8, 4.4, 8.2, 7.7, 9.43],
  'Nasdaq-100': [0, 4.3, 2, 6.8, 4.8, 6.3, 4.9, 6.5, 8, 7.1, 12.42, 10.6, 13.16],
}
// Błądzenie losowe przypięte z obu stron: startuje od zera i kończy na podanym wyniku.
function bridge(name: string, result: number) {
  let seed = 271
  for (const char of name) seed = (seed * 31 + char.charCodeAt(0)) % 2147483647
  const walk = [0]
  for (let m = 1; m <= 12; m++) {
    seed = (seed * 16807) % 2147483647
    walk.push(walk[m - 1] + (seed / 2147483647 - 0.5) * 7.5)
  }
  return walk.map((v, m) => +(v + (m / 12) * (result - walk[12])).toFixed(2))
}
export const benchmarks: Benchmark[] = table.map(([name, country, region, result, tv, proxy]) => ({
  name,
  country,
  region,
  tv,
  proxy,
  series: sample ? (fixed[name] ?? bridge(name, result)) : [0],
}))
export const indices = Object.fromEntries(benchmarks.map((b) => [b.name, b.series])) as Record<
  IndexName,
  number[]
>
export const benchmark = (name: IndexName) => benchmarks.find((b) => b.name === name)!
// Spółkę zestawiamy z głównym indeksem jej giełdy, a gdy go nie mamy, z całym światem.
export const homeIndex = (country: string): IndexName =>
  country === 'US' ? 'S&P 500' : (benchmarks.find((b) => b.country === country)?.name ?? 'MSCI World')
