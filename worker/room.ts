import type { ChatNews, ChatOrder, ChatRefusal, Post } from '../src/cfd/wire'
import { fold } from '../src/names'
import type { Sql } from './tables'
import { clean, cruel, linked } from './words'

const MINUTE = 60_000
const DAY = 1440 * MINUTE
// Przerwa między wpisami jednego gracza i ile ma ich na minutę, długość wpisu, ile wpisów widać po wejściu, ile
// zostaje w bazie i na jak długo, ile liter cytuje odpowiedź, ile zgłoszeń chowa wpis i ile wpisów przyjmuje cały pokój
// na dobę. Bez tej ostatniej granicy ktoś mógłby zużyć darmowy dzienny limit zapisów i zatrzymać także grę.
export const LIMITS = {
  ...{ pace: 3000, minute: 12, length: 300, shown: 60, kept: 200, quote: 120 },
  // Sprzątanie jest raz na dobę, więc żaden wpis nie dożyje siedmiu dni.
  ...{ age: 6 * DAY, reports: 3, daily: 5000 },
}

const tables = [
  `CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player INTEGER NOT NULL,
    nick TEXT NOT NULL,
    platform TEXT NOT NULL,
    text TEXT NOT NULL,
    t INTEGER NOT NULL,
    hidden INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS posts_player ON posts (player, id)`,
  // Moderatorzy i wyciszeni. mute to chwila, do której gracz milczy.
  `CREATE TABLE IF NOT EXISTS people (
    player INTEGER PRIMARY KEY,
    mod INTEGER NOT NULL DEFAULT 0,
    mute INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS reports (
    post INTEGER NOT NULL,
    player INTEGER NOT NULL,
    PRIMARY KEY (post, player)
  ) WITHOUT ROWID`,
  // Na który wpis odpowiada wpis. Sam cytat bierze się z tamtego wpisu, więc znika razem z nim.
  `CREATE TABLE IF NOT EXISTS replies (post INTEGER PRIMARY KEY, goal INTEGER NOT NULL)`,
  // Najwyżej jeden przypięty wpis.
  `CREATE TABLE IF NOT EXISTS pins (one INTEGER PRIMARY KEY CHECK (one = 1), post INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS days (day INTEGER PRIMARY KEY, n INTEGER NOT NULL)`,
]
type Row = {
  id: number
  player: number
  nick: string
  platform: string
  text: string
  t: number
  hidden: number
  mod: number | null
  goal: number | null
  goalPlayer: number
  goalNick: string
  goalText: string
}
const ALL = `SELECT posts.*, mod, goal.id goal, goal.player goalPlayer, goal.nick goalNick, goal.text goalText
  FROM posts LEFT JOIN people ON people.player = posts.player
  LEFT JOIN replies ON replies.post = posts.id
  LEFT JOIN posts goal ON goal.id = replies.goal AND goal.hidden = 0`
const cut = (text: string) => [...text].slice(0, LIMITS.quote).join('')
const postOf = ({ id, player, nick, platform, text, t, mod, ...row }: Row): Post => ({
  ...{ id, who: player, nick, platform, text, t },
  ...(mod && { mod: true }),
  ...(row.goal && {
    re: { id: row.goal, who: row.goalPlayer, nick: row.goalNick, text: cut(row.goalText) },
  }),
})

// Jeden wspólny czat dla wszystkich graczy. Tak jak gra nie wie, gdzie działa: bazę, zegar i drogę do otwartych okien
// (tell) dostaje z zewnątrz.
export class Room {
  constructor(
    private sql: Sql,
    private tell: (news: ChatNews) => void,
    private clock: () => number = Date.now,
  ) {
    for (const table of tables) sql.all(table)
  }

  private one = (id: number) => this.sql.all<Row>(`${ALL} WHERE posts.id = ?`, id)[0] as Row | undefined
  private person = (player: number) =>
    this.sql.all<{ mod: number; mute: number }>(
      'SELECT mod, mute FROM people WHERE player = ?',
      player,
    )[0] ?? {
      ...{ mod: 0, mute: 0 },
    }

  private pinned = () => this.sql.all<{ post: number }>('SELECT post FROM pins')[0]?.post ?? 0
  private unpin(id: number) {
    const [gone] = this.sql.all('DELETE FROM pins WHERE post = ? RETURNING post', id)
    if (gone) this.tell({ k: 'pin' })
    return !!gone
  }

  // Od czego zaczyna okno czatu.
  start(player?: number) {
    const rows = this.sql.all<Row>(
        `${ALL} WHERE posts.hidden = 0 ORDER BY posts.id DESC LIMIT ?`,
        LIMITS.shown,
      ),
      pin = this.one(this.pinned())
    return {
      k: 'start' as const,
      posts: rows.reverse().map(postOf),
      pin: pin && postOf(pin),
      mod: (player !== undefined && !!this.person(player).mod) || undefined,
    }
  }

  say(
    who: { id: number; nick: string; platform: string },
    words: unknown,
    // Na który wpis gracz odpowiada.
    goal = 0,
  ): { post?: Post; powod?: ChatRefusal; za?: number } {
    const now = this.clock(),
      { mute } = this.person(who.id)
    if (mute > now) return { powod: 'cisza', za: mute - now }
    const text = clean(words)
    if (!/[^\p{M}\p{Z}\u200d]/u.test(text)) return { powod: 'pusto' }
    if ([...text].length > LIMITS.length) return { powod: 'dlugie' }
    if (linked(text)) return { powod: 'linki' }
    if (cruel(text)) return { powod: 'slowa' }
    const last = this.sql.all<{ text: string; t: number }>(
        'SELECT text, t FROM posts WHERE player = ? ORDER BY id DESC LIMIT ?',
        ...[who.id, LIMITS.minute],
      ),
      wait = Math.max(
        last.length ? last[0].t + LIMITS.pace - now : 0,
        last.length === LIMITS.minute ? last.at(-1)!.t + MINUTE - now : 0,
      )
    if (wait > 0) return { powod: 'wolniej', za: wait }
    if (last.length && now - last[0].t < MINUTE / 2 && fold(last[0].text) === fold(text))
      return { powod: 'powtorka' }
    const day = Math.floor(now / DAY)
    const [{ n } = { n: 0 }] = this.sql.all<{ n: number }>('SELECT n FROM days WHERE day = ?', day)
    if (n >= LIMITS.daily) return { powod: 'pelny' }
    const id = this.sql.atomic(() => {
      this.sql.all('INSERT OR REPLACE INTO days VALUES (?, ?)', day, n + 1)
      const [made] = this.sql.all<{ id: number }>(
        'INSERT INTO posts (player, nick, platform, text, t) VALUES (?, ?, ?, ?, ?) RETURNING id',
        ...[who.id, who.nick, who.platform, text, now],
      )
      // Gracz zmienił nick na platformie, więc starsze wpisy też są pod nowym.
      this.sql.all('UPDATE posts SET nick = ? WHERE player = ? AND nick <> ?', who.nick, who.id, who.nick)
      if (goal && this.one(goal)?.hidden === 0)
        this.sql.all('INSERT INTO replies VALUES (?, ?)', made.id, goal)
      this.drop('id <= ? AND id NOT IN (SELECT post FROM pins)', made.id - LIMITS.kept)
      return made.id
    })
    const post = postOf(this.one(id)!)
    this.tell({ k: 'post', post })
    return { post }
  }

  private drop(which: string, value: number) {
    for (const { id } of this.sql.all<{ id: number }>(`SELECT id FROM posts WHERE ${which}`, value)) {
      this.unpin(id)
      this.sql.all('DELETE FROM reports WHERE post = ?', id)
      this.sql.all('DELETE FROM replies WHERE post = ?', id)
      this.sql.all('DELETE FROM posts WHERE id = ?', id)
    }
  }
  // Raz dziennie: stare wpisy, liczniki dni i wyciszenia, które już minęły.
  tidy() {
    const now = this.clock()
    this.drop('t < ?', now - LIMITS.age)
    this.sql.all('DELETE FROM days WHERE day < ?', Math.floor(now / DAY))
    this.sql.all('DELETE FROM people WHERE mod = 0 AND mute < ?', now)
  }

  // --- Porządek ---

  hide(id: number) {
    const [gone] = this.sql.all('UPDATE posts SET hidden = 1 WHERE id = ? AND hidden = 0 RETURNING id', id)
    if (!gone) return
    this.unpin(id)
    this.tell({ k: 'gone', ids: [id] })
  }
  // Przywrócony wpis zaczyna z czystą kartą. Okna zobaczą go po ponownym wejściu.
  show(id: number) {
    this.sql.all('DELETE FROM reports WHERE post = ?', id)
    this.sql.all('UPDATE posts SET hidden = 0 WHERE id = ?', id)
  }
  // Chowa wszystkie wpisy gracza.
  sweep(player: number) {
    const ids = this.sql
      .all<{ id: number }>('UPDATE posts SET hidden = 1 WHERE player = ? AND hidden = 0 RETURNING id', player)
      .map(({ id }) => id)
    ids.forEach((id) => this.unpin(id))
    if (ids.length) this.tell({ k: 'gone', ids })
  }
  mute(player: number, minutes: number) {
    this.sql.all(
      'INSERT INTO people (player, mute) VALUES (?, ?) ON CONFLICT (player) DO UPDATE SET mute = excluded.mute',
      ...[player, minutes ? this.clock() + minutes * MINUTE : 0],
    )
  }
  trust(player: number, mod: boolean) {
    this.sql.all(
      'INSERT INTO people (player, mod) VALUES (?, ?) ON CONFLICT (player) DO UPDATE SET mod = excluded.mod',
      ...[player, +mod],
    )
  }
  // Każdy gracz zgłasza wpis raz. Swojego nie zgłosi, a wpis moderatora nie znika od samych zgłoszeń.
  report(player: number, id: number) {
    const post = this.one(id)
    if (!post || post.hidden || post.player === player) return
    this.sql.all('INSERT OR IGNORE INTO reports VALUES (?, ?)', id, player)
    const [{ n }] = this.sql.all<{ n: number }>('SELECT COUNT(*) n FROM reports WHERE post = ?', id)
    if (n >= LIMITS.reports && !post.mod) this.hide(id)
  }
  // Polecenie z okna czatu. Każdy usunie swój wpis, a moderator schowa cudzy, wyciszy jego autora na godzinę albo
  // przypnie wpis na górze.
  order(by: number, id: number, what: ChatOrder) {
    const post = this.one(id)
    if (!post) return false
    const own = post.player === by,
      boss = !!this.person(by).mod
    if (what === 'odepnij') return boss && this.unpin(id)
    if (what === 'przypnij') {
      if (!boss || post.hidden) return false
      this.sql.all('INSERT OR REPLACE INTO pins VALUES (1, ?)', id)
      this.tell({ k: 'pin', pin: postOf(post) })
      return true
    }
    if (own ? what !== 'ukryj' : !boss || post.mod) return false
    if (what === 'ukryj') this.hide(id)
    else {
      this.mute(post.player, 60)
      this.sweep(post.player)
    }
    return true
  }
  // Wszystko, co jest w pokoju, dla organizatora.
  look() {
    return {
      wpisy: this.sql
        .all<Row & { reports: number }>(
          `SELECT posts.*, (SELECT COUNT(*) FROM reports WHERE post = posts.id) reports
           FROM posts ORDER BY id DESC LIMIT 100`,
        )
        .map(({ id, player, nick, platform, text, t, hidden, reports }) => ({
          ...{ id, gracz: player, nick, platform, tekst: text, chwila: t },
          ...{ zgloszenia: reports, schowany: !!hidden },
        })),
      moderatorzy: this.sql
        .all<{ player: number }>('SELECT player FROM people WHERE mod = 1')
        .map((p) => p.player),
      wyciszeni: this.sql.all<{ gracz: number; do: number }>(
        'SELECT player gracz, mute "do" FROM people WHERE mute > ?',
        this.clock(),
      ),
    }
  }

  // --- Dane gracza ---

  dossier(player: number) {
    const { mod, mute } = this.person(player)
    return {
      wpisy: this.sql
        .all<Row>('SELECT * FROM posts WHERE player = ? ORDER BY id', player)
        .map(({ t, text, hidden }) => ({ chwila: t, tekst: text, schowany: !!hidden })),
      zgloszoneWpisy: this.sql
        .all<{ post: number }>('SELECT post FROM reports WHERE player = ? ORDER BY post', player)
        .map(({ post }) => post),
      ciszaDo: mute > this.clock() ? mute : null,
      moderator: !!mod,
    }
  }
  forget(player: number): boolean {
    const ids = this.sql
      .all<{ id: number }>('SELECT id FROM posts WHERE player = ? ORDER BY id', player)
      .map(({ id }) => id)
    this.sql.atomic(() => {
      this.drop('player = ?', player)
      this.sql.all('DELETE FROM reports WHERE player = ?', player)
      this.sql.all('DELETE FROM people WHERE player = ?', player)
    })
    if (ids.length) this.tell({ k: 'gone', ids })
    return false
  }
}
