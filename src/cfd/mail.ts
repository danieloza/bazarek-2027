import { ask, konto } from '../konto'
import type {
  ChatNews,
  ChatRefusal,
  Doorway,
  Face,
  Letter,
  Reason,
  Ruling,
  Thread,
  ThreadOrder,
  Threads,
} from './wire'

// Prywatne wiadomości gracza. Listę rozmów i samą rozmowę strona bierze dopiero, gdy gracz do nich zajrzy, a nowe
// wiadomości przychodzą tym samym łączem co czat.
export type Pal = { nick: string; id?: number; platform?: string }
type Box = {
  // Nowe wiadomości, bez wyciszonych rozmów.
  unread: number
  threads?: Thread[]
  // Kogo gracz zablokował i kto w ogóle może do niego pisać.
  walls: Face[]
  kto: Doorway
  // Wyciszone rozmowy. Same numery przychodzą od razu, a nicki dopiero z listą.
  mutes: number[]
  muted: Face[]
  // W miejscu rozmowy stoją ustawienia skrzynki.
  setup: boolean
  // Otwarta rozmowa i jej wiadomości.
  pal?: Pal
  letters?: Letter[]
  // Serwer nie oddał listy albo rozmowy.
  failed: boolean
}
const empty: Box = {
  ...{ unread: 0, walls: [], kto: 'wszyscy', mutes: [], muted: [], setup: false, failed: false },
}
let box = empty
// Czy gracz ma tę rozmowę przed oczami. Tylko wtedy wiadomość jest od razu przeczytana.
let awake = false
const listeners = new Set<() => void>()
function set(part: Partial<Box>) {
  box = { ...box, ...part }
  listeners.forEach((notify) => notify())
}
const own = () => konto.view().me?.id
const sum = (threads: Thread[]) => threads.reduce((n, { unread, mute }) => n + (mute ? 0 : unread), 0)

async function load() {
  try {
    const { status, data } = await ask<Threads>('czat/listy')
    if (status !== 200) throw Error('Lista rozmów: ' + status)
    set({
      ...{ threads: data.rozmowy, unread: sum(data.rozmowy), walls: data.mury, kto: data.kto },
      ...{ muted: data.wyciszone, mutes: data.wyciszone.map(({ id }) => id) },
      failed: false,
    })
  } catch {
    set({ failed: true })
  }
}
// Pobranie rozmowy oznacza ją na serwerze jako przeczytaną.
async function fetchLetters() {
  const id = box.pal?.id
  if (!id) return
  try {
    const { status, data } = await ask<{ listy: Letter[] }>('czat/listy/' + id)
    if (status !== 200) throw Error('Rozmowa: ' + status)
    if (box.pal?.id !== id) return
    set({ letters: data.listy, failed: false })
    calm(id)
  } catch {
    if (box.pal?.id === id) set({ failed: true })
  }
}
function calm(id: number) {
  const threads = box.threads?.map((one) => (one.who.id === id ? { ...one, unread: 0 } : one))
  if (threads) set({ threads, unread: sum(threads) })
}
function add(letter: Letter) {
  const mine = letter.from.id === own(),
    who = mine ? letter.to : letter.from,
    here = box.pal?.id === who.id
  if (here && box.letters && !box.letters.some(({ id }) => id === letter.id))
    set({ letters: [...box.letters, letter].sort((a, b) => a.id - b.id) })
  const old = box.threads?.find((one) => one.who.id === who.id)
  if (old?.last.id === letter.id) return
  const reads = here && awake && !document.hidden,
    fresh = +(!mine && !reads),
    mute = box.mutes.includes(who.id)
  set({
    unread: box.unread + (mute ? 0 : fresh),
    threads: box.threads && [
      { who, last: letter, unread: (old?.unread ?? 0) + fresh, mute },
      ...box.threads.filter((one) => one !== old),
    ],
  })
  if (here && !mine && reads) void fetchLetters()
}
export function hearMail(news: ChatNews) {
  if (news.k === 'start') {
    set({ unread: news.unread ?? 0, kto: news.kto ?? 'wszyscy', mutes: news.mutes ?? [] })
    // Po zerwanym łączu lista i rozmowa mogły się zmienić.
    if (box.threads) void load()
    if (awake) void fetchLetters()
  } else if (news.k === 'letter') add(news.letter)
  else if (news.k === 'case' && news.kind === 'list') ruled(news.id, news.state)
  else if (news.k === 'read') {
    void load()
    if (box.pal?.id === news.who) void fetchLetters()
  }
}

// Zgłoszona wiadomość mówi pod spodem, co się z nią dzieje.
function ruled(id: number, report: Ruling) {
  // Odpowiedź „czeka” na zgłoszenie może dojść później niż sama decyzja, więc jej nie nadpisze.
  set({
    letters: box.letters?.map((one) =>
      one.id === id ? { ...one, report: report === 'czeka' ? (one.report ?? report) : report } : one,
    ),
  })
}
async function complain(
  id: number,
  powod: Reason,
): Promise<{ stan?: Ruling; powod?: ChatRefusal | 'cisza-serwera' }> {
  try {
    const { status, data } = await ask<{ stan?: Ruling; powod?: ChatRefusal }>('czat/skarga', 'POST', {
      id,
      powod,
    })
    if (status !== 200) return { powod: 'cisza-serwera' }
    if (data.stan) ruled(id, data.stan)
    return data
  } catch {
    return { powod: 'cisza-serwera' }
  }
}

async function send(text: string): Promise<{ powod?: ChatRefusal | 'cisza-serwera'; za?: number }> {
  const { pal } = box
  if (!pal) return { powod: 'nie-ma' }
  const answer = await write(pal.id ? { gracz: pal.id } : { nick: pal.nick }, text)
  // Rozmowa zaczęta od samego nicka: dopiero serwer powiedział, kto to jest.
  if (answer.letter && box.pal === pal && !pal.id) {
    set({ pal: answer.letter.to, letters: undefined })
    void fetchLetters()
  }
  return answer
}
type Answer = { letter?: Letter; powod?: ChatRefusal | 'cisza-serwera'; za?: number }
async function write(who: { gracz: number } | { nick: string }, text: string): Promise<Answer> {
  try {
    const { data } = await ask<Answer>('czat/list', 'POST', {
      ...{ ...who, text },
    })
    if (data.letter) add(data.letter)
    return data
  } catch {
    return { powod: 'cisza-serwera' }
  }
}
const tell = async (path: string, body: object) => {
  try {
    return (await ask('czat/' + path, 'POST', body)).status === 200
  } catch {
    return false
  }
}
// Zmiana na serwerze i od razu świeża lista.
async function change(path: string, body: object) {
  const done = await tell(path, body)
  if (done) await load()
  return done
}
const wall = (gracz: number, jest: boolean) => change('mur', { gracz, jest })
const door = (kto: Doorway) => change('drzwi', { kto })
const keep = (gracz: number, co: ThreadOrder) => change('rozmowa', { gracz, co })

// Następny gracz w tej przeglądarce nie zobaczy cudzych rozmów.
let whose = own()
konto.subscribe(() => {
  if (own() === whose) return
  whose = own()
  set({ ...empty, threads: undefined, pal: undefined, letters: undefined })
})

export const mail = {
  view: () => box,
  subscribe(notify: () => void) {
    listeners.add(notify)
    return () => void listeners.delete(notify)
  },
  ...{ load, send, write, wall, door, keep, complain },
  // Prośba, żeby bana od agenta AI sprawdził człowiek.
  appeal: () => tell('odwolanie', {}),
  tune: (setup: boolean) => set({ setup, pal: undefined, letters: undefined }),
  open(pal?: Pal) {
    set({ pal, setup: false, letters: undefined, failed: false })
    if (pal && awake) void fetchLetters()
  },
  // Okno rozmów jest na ekranie albo już nie.
  watch(on: boolean) {
    awake = on
    if (on) void Promise.all([load(), fetchLetters()])
  },
}
