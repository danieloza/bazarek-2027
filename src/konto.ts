import { demo, VISITOR } from './demo'
import { load, platformNick, store, STORE } from './model'
import { GUEST, RULES, type Me } from './cfd/wire'

export { GUEST }

declare const __SERWER__: boolean
// Strona z serwerem gry (`npm run build:serwer`): prawdziwe logowanie, rachunek na serwerze i wspólny ranking.
// Bez tego przełącznika wszystko zostaje w przeglądarce i strona o nic serwera nie pyta.
export const served = typeof __SERWER__ !== 'undefined' && __SERWER__
// Gość z linku nie rozmawia z serwerem gry, więc nie dotknie konta, rankingu ani czatu.
export const live = served && !demo

// Adresy platform na serwerze i ich nazwy na stronie.
export const doors = { discord: 'Discord', twitch: 'Twitch', kick: 'Kick', youtube: 'YouTube', x: 'X' }
export type Door = keyof typeof doors
export type Session = {
  // undefined: jeszcze nie wiemy, null: nikt nie jest zalogowany.
  me?: Me | null
  platforms: Door[]
  // Serwer gry nie odpowiada.
  down: boolean
}

// Czy gracz wrócił z platformy i strona czeka pod zasłoną (index.html).
export const landing = live && !!document.documentElement.dataset.door
if (!landing) delete document.documentElement.dataset.door

const KEY = 'konto'
// Ostatnio zalogowany gracz jest widoczny od razu, a serwer zaraz to potwierdza albo prostuje.
let session: Session = live
  ? { me: load<Me | null>(KEY, null) ?? undefined, platforms: [], down: false }
  : { me: null, platforms: [], down: false }
const listeners = new Set<() => void>()
function set(part: Partial<Session>) {
  session = { ...session, ...part }
  listeners.forEach((notify) => notify())
}
export const konto = {
  view: () => session,
  subscribe(notify: () => void) {
    listeners.add(notify)
    return () => void listeners.delete(notify)
  },
}
// Każda odpowiedź serwera mówi, kim jest gracz. Sesja mogła wygasnąć albo skończyć się na innym urządzeniu.
export function recognize(me: Me | null) {
  if (JSON.stringify(me) === JSON.stringify(session.me)) return
  store(KEY, me)
  set({ me })
}
if (live)
  addEventListener('storage', (e) => {
    if (e.key === STORE + KEY) set({ me: load<Me | null>(KEY, null) })
  })

// Pytanie do serwera gry. Rzuca błąd, gdy serwer nie odpowiada albo odpowiada czymś, co nie jest od niego.
export async function ask<T>(path: string, method = 'GET', body?: object) {
  const answer = await fetch('/api/' + path, {
    method,
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
    ...(body && { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
  })
  if (answer.status >= 500) throw Error('Serwer gry: ' + answer.status)
  return { status: answer.status, data: (await answer.json()) as T }
}
export async function learn() {
  try {
    const { data } = await ask<{ ja: Me | null; platformy: Door[] }>('konto/')
    recognize(data.ja)
    set({ platforms: data.platformy, down: false })
  } catch {
    set({ me: session.me ?? null, down: true })
  }
}
// Zwraca gracza z nowym nickiem albo powód odmowy. Strona dowiaduje się o nim dopiero przez recognize, pod zasłoną.
export async function rename(nick: string): Promise<{ ja?: Me; powod?: string }> {
  try {
    const { data } = await ask<{ ja?: Me; powod?: string }>('konto/nick', 'POST', { nick })
    return data.ja ? data : { powod: data.powod ?? 'zly' }
  } catch {
    return { powod: 'cisza' }
  }
}
// Przyjęcie warunków gry. Strona dowiaduje się o nim dopiero przez recognize, gdy gra jest gotowa do pokazania.
export async function agree() {
  try {
    return (await ask<{ ja?: Me }>('konto/warunki', 'POST', { rules: RULES })).data.ja
  } catch {
    return undefined
  }
}
// Adres strony platformy, na której gracz zaloguje się kontem do podłączenia.
export async function attach(door: Door) {
  return (await ask<{ adres?: string; powod?: string }>('konto/polacz', 'POST', { platforma: door })).data
}
// Zwraca powód odmowy albo nic, gdy platforma jest już odłączona.
export async function detach(platform: string) {
  const { data } = await ask<{ ja?: Me; powod?: string }>('konto/odlacz', 'POST', { platforma: platform })
  if (!data.ja) return data.powod ?? 'cisza'
  recognize(data.ja)
}
export async function quit() {
  try {
    const { status } = await ask('konto/wyjscie', 'POST', {})
    if (status !== 200 && status !== 401) return false
    recognize(null)
    return true
  } catch {
    return false
  }
}
// Usuwa konto z serwera, a z przeglądarki alarmy, notatki i powiadomienia tego konta.
export async function remove() {
  try {
    const { me } = session
    if (!me || (await ask('konto/', 'DELETE')).status !== 200) return false
    recognize(null)
    for (const key of [serverKey(me.id), `powiadomienia.${me.nick}`]) localStorage.removeItem(STORE + key)
    return true
  } catch {
    return false
  }
}
// Nick gracza zalogowanego przez platformę.
export const nickAt = (provider: string) =>
  live ? (session.me?.nick ?? GUEST) : demo ? VISITOR : platformNick(provider)
// Miejsce w pamięci przeglądarki na to, czego serwer nie trzyma.
export const serverKey = (id: number) => 'cfd.konto.' + id

// Z czym gracz wrócił ze strony platformy. Adres od razu wraca do zwykłej postaci.
export type Returned =
  '' | 'ok' | 'wygaslo' | 'przerwane' | 'usuniete' | 'odlaczone' | 'masz' | 'mail' | 'blad'
function takeReturn(): { why: Returned; twin?: Door; joined?: { why: string; door: Door } } {
  if (!live) return { why: '' }
  const from = new URLSearchParams(location.search),
    found = from.get('logowanie') ?? '',
    added = from.get('polaczenie'),
    doorAt = (key: string) => {
      const door = from.get(key) ?? ''
      return Object.hasOwn(doors, door) ? (door as Door) : undefined
    },
    door = doorAt('przez')
  if (found || added) history.replaceState(history.state, '', location.pathname + location.hash)
  return {
    why: found as Returned,
    twin: doorAt('konto'),
    joined: added && door ? { why: added, door } : undefined,
  }
}
// twin: platforma, przez którą ta osoba ma już konto. joined: jak skończyło się podłączanie nowej platformy.
export const { why: returned, twin, joined } = takeReturn()
