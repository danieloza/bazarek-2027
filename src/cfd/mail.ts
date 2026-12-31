import { ask, konto } from '../konto'
import type { ChatNews, ChatRefusal, Face, Letter, Thread, Threads } from './wire'

// Prywatne wiadomości gracza. Listę rozmów i samą rozmowę strona bierze dopiero, gdy gracz do nich zajrzy, a nowe
// wiadomości przychodzą tym samym łączem co czat.
export type Pal = { nick: string; id?: number; platform?: string }
type Box = {
  unread: number
  threads?: Thread[]
  // Kogo gracz zablokował. closed: nie przyjmuje wiadomości od nikogo.
  walls: Face[]
  closed: boolean
  // Otwarta rozmowa i jej wiadomości.
  pal?: Pal
  letters?: Letter[]
  // Serwer nie oddał listy albo rozmowy.
  failed: boolean
}
let box: Box = { unread: 0, walls: [], closed: false, failed: false }
// Czy gracz ma tę rozmowę przed oczami. Tylko wtedy wiadomość jest od razu przeczytana.
let awake = false
const listeners = new Set<() => void>()
function set(part: Partial<Box>) {
  box = { ...box, ...part }
  listeners.forEach((notify) => notify())
}
const own = () => konto.view().me?.id
const sum = (threads: Thread[]) => threads.reduce((n, { unread }) => n + unread, 0)

async function load() {
  try {
    const { status, data } = await ask<Threads>('czat/listy')
    if (status !== 200) throw Error('Lista rozmów: ' + status)
    set({
      ...{ threads: data.rozmowy, unread: sum(data.rozmowy), walls: data.mury, closed: data.zamkniete },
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
    fresh = +(!mine && !reads)
  set({
    unread: box.unread + fresh,
    threads: box.threads && [
      { who, last: letter, unread: (old?.unread ?? 0) + fresh },
      ...box.threads.filter((one) => one !== old),
    ],
  })
  if (here && !mine && reads) void fetchLetters()
}
export function hearMail(news: ChatNews) {
  if (news.k === 'start') {
    set({ unread: news.unread ?? 0, closed: !!news.closed })
    // Po zerwanym łączu lista i rozmowa mogły się zmienić.
    if (box.threads) void load()
    if (awake) void fetchLetters()
  } else if (news.k === 'letter') add(news.letter)
  else if (news.k === 'read') {
    void load()
    if (box.pal?.id === news.who) void fetchLetters()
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
async function wall(gracz: number, jest: boolean) {
  const done = await tell('mur', { gracz, jest })
  if (done) await load()
  return done
}

// Następny gracz w tej przeglądarce nie zobaczy cudzych rozmów.
let whose = own()
konto.subscribe(() => {
  if (own() === whose) return
  whose = own()
  set({ unread: 0, threads: undefined, walls: [], closed: false, pal: undefined, letters: undefined })
})

export const mail = {
  view: () => box,
  subscribe(notify: () => void) {
    listeners.add(notify)
    return () => void listeners.delete(notify)
  },
  ...{ load, send, write, wall },
  open(pal?: Pal) {
    set({ pal, letters: undefined, failed: false })
    if (pal && awake) void fetchLetters()
  },
  // Okno rozmów jest na ekranie albo już nie.
  watch(on: boolean) {
    awake = on
    if (on) void Promise.all([load(), fetchLetters()])
  },
  complain: (id: number) => tell('skarga', { id }),
}
