import type { Stock } from './model'

const metal = (symbol: string, name: string) => ({ symbol, name, country: 'metal', market: 'Kruszce' })
const named = (country: string, market: string, names: string[]) =>
  names.map((name) => ({ symbol: name, name, country, market }))

export const wildTabs = [
  'Krypto',
  'Kruszce',
  'Penny stocks',
  'Mieszkania',
  'Karty TCG',
  'Skórki CS2',
] as const
export type WildTab = (typeof wildTabs)[number]
// W tych kategoriach liczy się konkretny egzemplarz, więc można dopisać własny.
export const openTabs: WildTab[] = ['Karty TCG', 'Skórki CS2']
// Karty i skórki są w katalogu, razem z cenami i ikonkami (catalog.ts).
export const wildLists: Partial<Record<WildTab, Stock[]>> = {
  Kruszce: [
    metal('Au', 'Złoto'),
    metal('Ag', 'Srebro'),
    metal('Pt', 'Platyna'),
    metal('Pd', 'Pallad'),
    metal('Rh', 'Rod'),
    metal('Cu', 'Miedź'),
  ],
  Mieszkania: named(
    'city',
    'Mieszkania',
    [
      'Warszawa',
      'Kraków',
      'Wrocław',
      'Gdańsk',
      'Poznań',
      'Łódź',
      'Katowice',
      'Gdynia',
      'Sopot',
      'Szczecin',
      'Lublin',
      'Białystok',
      'Rzeszów',
      'Bydgoszcz',
      'Toruń',
      'Olsztyn',
      'Kielce',
      'Opole',
      'Zielona Góra',
      'Gorzów Wielkopolski',
    ].map((city) => city + ' · zł/m²'),
  ),
}
// Zapis w składzie, taki sam jak w starszych wersjach: „Bitcoin (BTC)”, „Złoto”.
export const wildName = (s: Stock) =>
  s.country === 'metal' || unnamed(s) ? s.name : `${s.name} (${s.symbol})`
// Miasta, karty i skórki nie mają tickera, więc na liście widać samą nazwę.
export const unnamed = (s: Stock) => ['city', 'card', 'skin'].includes(s.country)
// Jednostkę miasta pokazuje cena obok, więc na liście i w podglądzie wystarczy nazwa.
export const shortName = (name: string) => name.replace(/ · zł\/m²$/, '')
