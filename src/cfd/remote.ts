import { ask, recognize } from '../konto'
import type { Command, Mine, Refusal, State, Table } from './wire'
import type { Status } from './feed'

// Łącze z serwerem gry. Polecenia idą jedno po drugim, a między nimi strona pyta, co nowego. Darmowy serwer liczy
// każde pytanie, więc im mniej gracz patrzy, tym rzadziej pytamy.
export type Post = { n: string; step: Command; at: number; tries: number; sent?: boolean }
type Host = {
  mine: (mine: Mine) => void
  table: (table: Table) => void
  refused: (step: Command, why: Refusal | 'zaloguj' | 'cisza') => void
  changed: () => void
  // Czy ranking jest teraz na ekranie i czy na rachunku coś gra.
  ranked: () => boolean
  playing: () => boolean
  // Najbliższa chwila, w której serwer ma wykonać polecenie czekające na kurs.
  due: () => number | undefined
  // Czy serwer właśnie wypatruje najbliższej transakcji. To może być każda sekunda.
  soon: () => boolean
}
const MINUTE = 60_000

export function createRemote(host: Host) {
  let known: { version: number; closed: number } | undefined,
    board = 0,
    // Kiedy ostatnio pytaliśmy i od kiedy wolno zapytać po błędzie.
    last = 0,
    after = 0,
    busy: Promise<void> | undefined,
    misses = 0,
    status: Status = 'wait'
  let posts: Post[] = []
  // Kto od dziesięciu minut nie ruszył myszą ani klawiaturą, ten pewnie tylko zostawił otwartą kartę.
  let touched = Date.now()
  const touch = () => void (touched = Date.now())
  for (const name of ['pointermove', 'pointerdown', 'keydown'])
    addEventListener(name, touch, { passive: true })

  function pause(now: number) {
    const playing = host.playing()
    if (document.hidden) return playing ? 5 * MINUTE : Infinity
    const due = host.due()
    if (host.soon()) return 4000
    if (due !== undefined && due <= now) return 15_000
    return (host.ranked() ? 30_000 : playing ? MINUTE : 5 * MINUTE) * (now - touched > 10 * MINUTE ? 4 : 1)
  }
  function take({ mine, table }: Partial<State>) {
    if (mine) {
      known = { version: mine.version, closed: mine.closed }
      host.mine(mine)
    }
    if (table) {
      board = table.at
      host.table(table)
    }
  }
  const already = () => (known ? { v: known.version, c: known.closed } : {})
  async function deliver(post: Post) {
    post.sent = true
    post.tries++
    try {
      const body = { ...post.step, n: post.n, ...already() }
      const { data } = await ask<{ powod?: Refusal | 'zaloguj'; mine?: Mine }>('cfd/ruch', 'POST', body)
      posts = posts.filter((other) => other !== post)
      if (data.mine) take(data)
      if (data.powod) host.refused(post.step, data.powod)
      if (data.powod === 'zaloguj') recognize(null)
    } catch (error) {
      // To samo polecenie z tym samym numerem wykona się najwyżej raz, więc wolno je powtórzyć. Po kilku sekundach
      // cena jest już inna i gracz powinien zdecydować sam.
      if (post.tries > 1 || Date.now() - post.at > 6000) {
        posts = posts.filter((other) => other !== post)
        host.refused(post.step, 'cisza')
        known = undefined
      }
      throw error
    }
  }
  async function look() {
    last = Date.now()
    const query = new URLSearchParams(
      Object.entries({ ...already(), r: host.ranked() ? board : -1 }).map(([key, n]) => [key, String(n)]),
    )
    const { data } = await ask<State>('cfd/stan?' + query)
    recognize(data.ja)
    take(data)
  }
  async function work() {
    try {
      for (;;) {
        if (posts.length) await deliver(posts[0])
        else if (Date.now() - last >= pause(Date.now())) await look()
        else break
        status = 'on'
        misses = 0
        host.changed()
      }
    } catch {
      misses++
      if (misses > 1 || status === 'wait') status = 'off'
      after = Date.now() + Math.min(MINUTE, 1000 * 2 ** misses)
      host.changed()
    }
  }
  function wake() {
    if (busy) return busy
    if (Date.now() < after) return Promise.resolve()
    busy = work().finally(() => (busy = undefined))
    return busy
  }
  return {
    wake,
    status: () => status,
    posts: () => posts,
    // Najbliższe pytanie wyjdzie od razu, a z whole przyniesie cały rachunek, a nie tylko zmiany.
    hurry(whole = false) {
      if (whole) known = undefined
      last = 0
      return wake()
    },
    // Czekające przesunięcia tej samej linii zlewają się w jedno, bo liczy się tylko ostatnie.
    send(step: Command) {
      const twin = posts.find(
        ({ sent, step: old }) =>
          !sent && 'id' in old && 'id' in step && old.id === step.id && old.kind === step.kind,
      )
      if (twin) {
        const old = twin.step
        twin.step =
          step.kind === 'guard' && old.kind === 'guard'
            ? { ...step, change: { ...old.change, ...step.change } }
            : step
      } else posts = [...posts, { n: crypto.randomUUID(), step, at: Date.now(), tries: 0 }]
      host.changed()
      void wake()
    },
  }
}
export type Remote = ReturnType<typeof createRemote>
