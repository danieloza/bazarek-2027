import { closing, demo, DEMO_STORE } from './demo'
import { entriesOpen, now } from './stage'
import { later, point, tr } from './lang'
import { guestCrews } from './mascots'
import { crews as streamers } from './names'

export { channel, fold } from './names'
export const crews = demo ? guestCrews : streamers

// kind to numer branży z kinds.ts, a alias druga nazwa, po której też można szukać.
export type Stock = {
  symbol: string
  name: string
  country: string
  market: string
  kind?: number
  alias?: string
}
export type Entry = {
  picks: Stock[]
  wild: string
  category: string
  // „kraj:symbol” wybranej pozycji, potrzebny tylko do ikonki.
  wildId?: string
  nick: string
  team: string
  reason: string
  accepted: boolean
  // Brak daty oznacza skład zapisany, zanim wybór stał się ostateczny. Też jest zatwierdzony.
  lockedAt?: string
  // Konto, z którego pochodzi nick. Starsze składy go nie mają.
  provider?: string
  // Skład streamera, który wszedł przez swój adres e-mail. Nick to nazwa jego teamu.
  streamer?: boolean
}
export const empty: Entry = {
  picks: [],
  wild: '',
  category: '',
  nick: '',
  team: '',
  reason: '',
  accepted: false,
}
export const stockId = (s: Stock) => s.country + ':' + s.symbol
// Puste pole, czyli miejsce bez spółki. Leży w nim gotówka: waży 25% i przez cały rok daje 0%.
export const CASH = later('Puste pole')
export const cash = (polish: boolean): Stock => ({
  symbol: '',
  name: CASH,
  country: polish ? 'PL' : '',
  market: '',
})
export const isCash = (s: { symbol: string }) => !s.symbol
// X jest ukryte (Daniel, 1 stycznia 2027), bo logowanie przez nie jest płatne. Na liście widzi je tylko ktoś, kto
// zdążył założyć przez nie konto w tej przeglądarce.
const hidden = ['X']
export const platforms = ['Discord', 'Twitch', 'Kick', 'YouTube', ...hidden]
export const offeredTo = (own = '') => platforms.filter((name) => name === own || !hidden.includes(name))
// Nick pochodzi z konta na platformie. Dopóki strona nie łączy się z platformami, stoi w jego miejscu taki.
// To nazwa, a nie tekst, bo pod nią zapisuje się rachunek. Zostaje więc taka sama w każdym języku.
export const platformNick = (platform: string) => 'Gracz_' + platform
export const info = later(
  'To darmowa gra edukacyjna. Nie wpłacam pieniędzy ani nie kupuję akcji. Składy graczy i twórców nie są rekomendacjami inwestycyjnymi. Historyczne wyniki nie gwarantują przyszłych zysków.',
)
// Wersja pokazowa zapisywała się pod „bazarek.27.”. Nowa nazwa sprawia, że próbne konta i składy nie wracają.
// Gość z linku ma osobną pamięć, tylko w swojej karcie.
export const STORE = demo ? DEMO_STORE : 'bazarek.2027.'
const memory = () => (demo ? sessionStorage : localStorage)
export function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(memory().getItem(STORE + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function store(key: string, value: unknown) {
  if (closing()) return false
  try {
    memory().setItem(STORE + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
// Zatwierdzenie składu, a do końca zapisów także każda jego zmiana (change). Nowy skład nie nadpisze
// tego, który inna karta zatwierdziła wcześniej. Zmiana nie rusza konta ani nicka.
export async function lockEntry(draft: Entry, change = false): Promise<Entry | null> {
  const commit = () => {
    const existing = load<Entry | null>('entry', null)
    if (existing && !change) return existing
    // Oczekiwanie na inną kartę mogło skończyć się już po zamknięciu zapisów.
    if (!entriesOpen()) return null
    const owner = existing && {
      nick: existing.nick,
      provider: existing.provider,
      streamer: existing.streamer,
    }
    // Data mówi, kiedy zatwierdzono obecną wersję składu.
    const entry = { ...draft, ...owner, lockedAt: new Date(now()).toISOString() }
    return store('entry', entry) ? entry : null
  }
  try {
    return navigator.locks ? await navigator.locks.request(`${STORE}entry`, commit) : commit()
  } catch {
    return null
  }
}
export const percent = (n: number) => (n > 0 ? '+' : '') + point(n.toFixed(2)) + '%'
export const delta = (n: number) => percent(n).replace('%', tr(' p.p.'))
