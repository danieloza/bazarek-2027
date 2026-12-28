import { ask, learn } from '../konto'
import { load, store } from '../model'
import type { ChatNews, ChatOrder, ChatRefusal, Post } from './wire'

// Okno na wspólny czat. Serwer sam przysyła wpisy przez łącze otwarte przez całą grę, a pisanie i zgłoszenia idą
// zwykłymi zapytaniami, bo tam za każdym razem sprawdza, kto pisze.
type Talk = {
  posts: Post[]
  pin?: Post
  // Od którego wpisu zaczyna się to, co przyszło na żywo.
  fresh: number
  online?: number
  mod: boolean
  link: 'wait' | 'on' | 'off'
  // Ostatni wpis, który gracz już widział.
  seen: number
}
const KEY = 'czat.widziane'
const KEPT = 200
const PING = 45_000
const PAUSES = [1000, 2000, 5000, 10_000, 20_000, 40_000]

let talk: Talk = { posts: [], fresh: 0, mod: false, link: 'wait', seen: load(KEY, -1) }
const listeners = new Set<() => void>()
function set(part: Partial<Talk>) {
  talk = { ...talk, ...part }
  listeners.forEach((notify) => notify())
}
const last = () => talk.posts.at(-1)?.id ?? 0

function hear(news: ChatNews) {
  if (news.k === 'start') {
    set({
      ...{ posts: news.posts, pin: news.pin },
      online: news.online,
      mod: !!news.mod,
      link: 'on',
      fresh: news.posts.at(-1)?.id ?? 0,
    })
    // Przy pierwszej wizycie nic nie jest nowe.
    if (talk.seen < 0) seenAll()
  } else if (news.k === 'post') add(news.post)
  else if (news.k === 'gone') drop(news.ids)
  else if (news.k === 'pin') set({ pin: news.pin })
  else if (news.k === 'online') set({ online: news.n })
}
// Schowany wpis znika też z odpowiedzi, które go cytują.
function drop(ids: number[]) {
  const { posts, pin } = talk
  set({
    posts: posts
      .filter(({ id }) => !ids.includes(id))
      .map((post) => (post.re && ids.includes(post.re.id) ? { ...post, re: undefined } : post)),
    pin: pin && !ids.includes(pin.id) ? pin : undefined,
  })
}
// Własny wpis przychodzi dwiema drogami: w odpowiedzi serwera i przez łącze.
function add(post: Post) {
  if (talk.posts.some(({ id }) => id === post.id)) return
  set({ posts: [...talk.posts, post].sort((a, b) => a.id - b.id).slice(-KEPT) })
}
function seenAll() {
  if (talk.seen >= last() && talk.seen >= 0) return
  set({ seen: last() })
  store(KEY, talk.seen)
}

// Trzyma łącze, dopóki gra jest otwarta. Zerwane otwiera od nowa, za każdym razem z dłuższą przerwą.
function run() {
  let socket: WebSocket | undefined,
    timer = 0,
    beat = 0,
    tries = 0,
    over = false
  const open = () => {
    clearTimeout(timer)
    const mine = (socket = new WebSocket(location.origin.replace(/^http/, 'ws') + '/api/czat/'))
    let alive = true
    const lost = () => {
      if (socket !== mine) return
      socket = undefined
      clearInterval(beat)
      mine.close()
      if (over) return
      set({ link: 'off', online: undefined })
      // Wszyscy nie wracają w tej samej chwili.
      timer = window.setTimeout(
        open,
        PAUSES[Math.min(tries++, PAUSES.length - 1)] * (0.7 + Math.random() * 0.6),
      )
    }
    mine.onmessage = ({ data }) => {
      alive = true
      if (socket !== mine || data === '.') return
      tries = 0
      hear(JSON.parse(String(data)) as ChatNews)
    }
    mine.onclose = mine.onerror = lost
    // Łącze, które nie odpowiedziało na poprzednie pytanie, już nie działa.
    clearInterval(beat)
    beat = window.setInterval(() => {
      if (!alive) return lost()
      if (mine.readyState !== WebSocket.OPEN) return
      alive = false
      mine.send('.')
    }, PING)
  }
  const back = () => {
    if (socket) return
    tries = 0
    open()
  }
  addEventListener('online', back)
  open()
  return () => {
    over = true
    clearTimeout(timer)
    clearInterval(beat)
    removeEventListener('online', back)
    const old = socket
    socket = undefined
    old?.close()
  }
}

// Zwraca, dlaczego wpis nie przeszedł i ile trzeba poczekać.
async function say(
  text: string,
  // Na który wpis to jest odpowiedź.
  na?: number,
): Promise<{ powod?: ChatRefusal | 'cisza-serwera'; za?: number }> {
  try {
    const { data } = await ask<{ post?: Post; powod?: ChatRefusal; za?: number }>('czat/wpis', 'POST', {
      ...{ text, na },
    })
    if (data.post) add(data.post)
    if (data.powod === 'zaloguj') void learn()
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

export const chat = {
  view: () => talk,
  subscribe(notify: () => void) {
    listeners.add(notify)
    return () => void listeners.delete(notify)
  },
  ...{ run, say, seenAll },
  report: (id: number) => tell('zgloszenie', { id }),
  order: (id: number, co: ChatOrder) => tell('porzadek', { id, co }),
}
// Ile wpisów przybyło, odkąd gracz ostatnio miał czat otwarty.
export const unseen = ({ posts, seen }: Talk, own?: number) =>
  seen < 0 ? 0 : posts.filter(({ id, who }) => id > seen && who !== own).length
