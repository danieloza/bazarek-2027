import { load, store, STORE } from '../model'
import { gain } from './format'
import { language, tr, words } from '../lang'

// Powiadomienia zalogowanego gracza. Dymek pokazuje się na chwilę, a lista trzyma ostatnie pięćdziesiąt.
export const topics = words({
  trade: 'Zlecenia i pozycje',
  risk: 'Blisko margin call i duże zyski',
  alert: 'Alarmy cenowe',
  market: 'Otwarcie i zamknięcie rynków',
  link: 'Połączenie z giełdą',
  rank: 'Ranking i rundy',
})
export type Topic = keyof typeof topics
export type Notice = {
  // Druga karta z tym samym kontem widzi to samo zdarzenie, więc id wynika ze zdarzenia.
  id: string
  // Kiedy się stało i kiedy przyszło. Po powrocie na stronę to dwie różne chwile.
  t: number
  got: number
  topic: Topic
  tone: 'good' | 'bad' | 'plain'
  title: string
  text: string
  asset?: string
  // Kierunek pozycji albo zlecenia, którego dotyczy.
  long?: boolean
  // Wynik zamkniętej pozycji. Na liście stoi osobno, a w dymku na końcu zdania.
  pnl?: number
}
export const textOf = ({ text, pnl }: Pick<Notice, 'text' | 'pnl'>) =>
  pnl === undefined ? text : tr`${text}, wynik ${gain(pnl, 2)}`
// far: czy gracz chce też powiadomień od systemu, gdy karta z Bazarkiem jest schowana.
type Kept = { on: boolean; off: Topic[]; list: Notice[]; read: number; far?: boolean }
// asked: instrument z powiadomienia, w które gracz kliknął. Gra pokaże go na wykresie.
export type Box = Kept & { shown: Notice[]; asked?: { asset: string } }
export const wants = ({ on, off }: Pick<Box, 'on' | 'off'>, topic: Topic) => on && !off.includes(topic)
export const unread = (box: Box) => box.list.filter((n) => n.got > box.read && wants(box, n.topic)).length
// Powiadomienie od systemu. Mówi, czy ta przeglądarka umie je pokazać.
export function announce(notice: Pick<Notice, 'id' | 'title' | 'text' | 'pnl'>, go = () => {}) {
  try {
    const { id, title } = notice
    const note = new Notification(title, {
      body: textOf(notice),
      tag: id,
      icon: './znak.svg',
      lang: language.view(),
    })
    note.onclick = () => {
      focus()
      note.close()
      go()
    }
    return true
  } catch {
    return false
  }
}

function create(nick: string) {
  const key = `powiadomienia.${nick}`
  const listeners = new Set<() => void>()
  const read = (): Kept => ({ on: true, off: [], list: [], read: 0, ...load<Partial<Kept>>(key, {}) })
  let box: Box = { ...read(), shown: [] }
  const set = (part: Partial<Box>) => {
    box = { ...box, ...part }
    const { on, off, list, read, far } = box
    store(key, { on, off, list, read, far } satisfies Kept)
    listeners.forEach((notify) => notify())
  }
  if (typeof addEventListener === 'function')
    addEventListener('storage', (e) => {
      if (e.key !== STORE + key) return
      box = { ...box, ...read() }
      listeners.forEach((notify) => notify())
    })
  return {
    view: () => box,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => void listeners.delete(notify)
    },
    // quiet: tylko na listę, bez dymka.
    push(notice: Omit<Notice, 't' | 'got'> & { t?: number }, quiet = false) {
      if (box.list.some((other) => other.id === notice.id)) return
      const got = Date.now(),
        full: Notice = { t: got, ...notice, got }
      set({
        list: [full, ...box.list].slice(0, 50),
        shown: quiet || !wants(box, notice.topic) ? box.shown : [full, ...box.shown].slice(0, 6),
      })
    },
    visit: (asset?: string) => set({ asked: asset ? { asset } : undefined, shown: [] }),
    hide: (id: string) => set({ shown: box.shown.filter((n) => n.id !== id) }),
    read: () => set({ read: Date.now(), shown: [] }),
    clear: () => set({ list: [], shown: [] }),
    reach: (far: boolean) => set({ far }),
    // Bez tematu włącza i wyłącza wszystkie.
    flip(topic?: Topic) {
      if (!topic) set({ on: !box.on, shown: [] })
      else
        set({
          off: box.off.includes(topic) ? box.off.filter((t) => t !== topic) : [...box.off, topic],
          shown: box.shown.filter((n) => n.topic !== topic),
        })
    },
  }
}
export type Notices = ReturnType<typeof create>
const made = new Map<string, Notices>()
export function noticesOf(nick: string) {
  let own = made.get(nick)
  if (!own) made.set(nick, (own = create(nick)))
  return own
}
