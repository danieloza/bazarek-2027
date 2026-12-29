import type { Stock } from './model'
import { later, tr } from './lang'

const metal = (symbol: string, name: string, alias: string) => ({
  ...{ symbol, name, alias },
  ...{ country: 'metal', market: 'Kruszce' },
})
const named = (country: string, market: string, names: string[]) =>
  names.map((name) => ({ symbol: name, name, country, market }))

export const wildTabs = later([
  'Krypto',
  'Kruszce',
  'Penny stocks',
  'Mieszkania',
  'Karty TCG',
  'Skórki CS2',
] as const)
export type WildTab = (typeof wildTabs)[number]
// W tych kategoriach liczy się konkretny egzemplarz, więc można dopisać własny.
export const openTabs: WildTab[] = ['Karty TCG', 'Skórki CS2']
// Karty i skórki są w katalogu, razem z cenami i ikonkami (catalog.ts).
export const wildLists: Partial<Record<WildTab, Stock[]>> = {
  Kruszce: [
    metal('Au', later('Złoto'), 'gold'),
    metal('Ag', later('Srebro'), 'silver'),
    metal('Pt', later('Platyna'), 'platinum'),
    metal('Pd', later('Pallad'), 'palladium'),
    metal('Rh', later('Rod'), 'rhodium'),
    metal('Cu', later('Miedź'), 'copper'),
  ],
  Mieszkania: named(
    'city',
    'Mieszkania',
    [
      later('Warszawa'),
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
    ].map((city) => `${city} · zł/m²`),
  ),
}
// Zapis w składzie, taki sam jak w starszych wersjach: „Bitcoin (BTC)”, „Złoto”.
export const wildName = (s: Stock) =>
  s.country === 'metal' || unnamed(s) ? s.name : `${s.name} (${s.symbol})`
// Miasta, karty i skórki nie mają tickera, więc na liście widać samą nazwę.
export const unnamed = (s: Stock) => ['city', 'card', 'skin'].includes(s.country)
// Jednostkę miasta pokazuje cena obok, więc na liście i w podglądzie wystarczy nazwa.
export const shortName = (name: string) => tr(name.replace(/ · zł\/m²$/, ''))
// Dzika karta z zapisanego składu, w języku strony.
export const wildLabel = (name: string) =>
  name.endsWith(' · zł/m²') ? tr`${shortName(name)} · zł/m²` : tr(name)
