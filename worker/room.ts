import type {
  Block,
  Blocked,
  ChatAct,
  ChatActName,
  ChatNews,
  ChatOrder,
  ChatRefusal,
  Doorway,
  Face,
  Letter,
  Post,
  Reason,
  Reported,
  Ruling,
  ThreadOrder,
  Threads,
} from '../src/cfd/wire'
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
  // Najdłuższa przerwa w trybie wolnym i najdłuższe wyciszenie, jakie może ustawić moderator.
  ...{ slowest: 2 * MINUTE, longest: 14 * DAY },
}
// Prywatne wiadomości: przerwa, ile na minutę i na dobę, do ilu nowych osób dziennie, ile zostaje z jednej rozmowy
// i na jak długo, ile widać po otwarciu i ile wiadomości przyjmuje na dobę cały serwer.
export const POST_LIMITS = {
  ...{ pace: 1500, minute: 15, daily: 200, strangers: 10, kept: 200, age: 30 * DAY, shown: 80, all: 5000 },
}

// Zgłoszenia: ile może ich wysłać jeden gracz na dobę, ile razy i po jakiej przerwie pytamy agenta AI o to samo i ile
// pytań zadajemy mu na dobę. Jedno to najwyżej 75 jednostek z darmowych 10 000, więc ten limit nigdy się nie skończy.
export const CASE_LIMITS = { ...{ daily: 15, tries: 3, pause: 2 * MINUTE, all: 130, age: 30 * DAY } }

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
  // Role: 1 to moderator, a 2 właściciel czatu. Kolumna mute jest z dawnej wersji, dziś wyciszenia są w blocks.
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
  // Kto nie może pisać. Bez until to ban. until i t to chwile, a by to nick moderatora.
  `CREATE TABLE IF NOT EXISTS blocks (
    player INTEGER PRIMARY KEY,
    nick TEXT NOT NULL,
    platform TEXT NOT NULL,
    until INTEGER,
    by TEXT,
    t INTEGER NOT NULL
  )`,
  // Ustawienia pokoju: pace to przerwa między wpisami.
  `CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value INTEGER NOT NULL) WITHOUT ROWID`,
  // Prywatne wiadomości od a do b, z nickami z tamtej chwili.
  `CREATE TABLE IF NOT EXISTS letters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    a INTEGER NOT NULL,
    b INTEGER NOT NULL,
    text TEXT NOT NULL,
    t INTEGER NOT NULL,
    seen INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS letters_a ON letters (a, b, id)`,
  `CREATE INDEX IF NOT EXISTS letters_b ON letters (b, a, id)`,
  `CREATE TABLE IF NOT EXISTS faces (player INTEGER PRIMARY KEY, nick TEXT NOT NULL, platform TEXT NOT NULL)`,
  // Kto kogo zablokował. other = 0: gracz nie przyjmuje wiadomości od nikogo.
  `CREATE TABLE IF NOT EXISTS walls (
    player INTEGER NOT NULL,
    other INTEGER NOT NULL,
    PRIMARY KEY (player, other)
  ) WITHOUT ROWID`,
  // Zgłoszenia z dawnej wersji. Trafiały tylko do organizatora, więc agent AI ich nie dostanie.
  `CREATE TABLE IF NOT EXISTS complaints (
    letter INTEGER PRIMARY KEY,
    a INTEGER NOT NULL,
    b INTEGER NOT NULL,
    text TEXT NOT NULL,
    t INTEGER NOT NULL
  )`,
  // Zgłoszona wiadomość albo wpis: kopia treści, kto napisał i co z tym jest. tries i judged liczą pytania do agenta AI.
  `CREATE TABLE IF NOT EXISTS cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    thing INTEGER NOT NULL,
    who INTEGER NOT NULL,
    nick TEXT NOT NULL,
    platform TEXT NOT NULL,
    text TEXT NOT NULL,
    t INTEGER NOT NULL,
    made INTEGER NOT NULL,
    state TEXT NOT NULL,
    rule TEXT,
    tries INTEGER NOT NULL DEFAULT 0,
    judged INTEGER NOT NULL DEFAULT 0,
    UNIQUE (kind, thing)
  )`,
  // Kto zgłosił i z jakim powodem.
  `CREATE TABLE IF NOT EXISTS voices (
    id INTEGER NOT NULL,
    player INTEGER NOT NULL,
    reason TEXT NOT NULL,
    t INTEGER NOT NULL,
    PRIMARY KEY (id, player)
  ) WITHOUT ROWID`,
  // Za co jest ban od agenta AI i kiedy gracz poprosił, żeby sprawdził to człowiek.
  `CREATE TABLE IF NOT EXISTS grounds (
    player INTEGER PRIMARY KEY,
    rule TEXT NOT NULL,
    text TEXT NOT NULL,
    asked INTEGER NOT NULL DEFAULT 0
  )`,
  // Co gracz zrobił ze swoją rozmową: wyciszenie i numer ostatniej wiadomości, którą u siebie usunął.
  `CREATE TABLE IF NOT EXISTS marks (
    player INTEGER NOT NULL,
    other INTEGER NOT NULL,
    mute INTEGER NOT NULL DEFAULT 0,
    gone INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (player, other)
  ) WITHOUT ROWID`,
  `INSERT OR IGNORE INTO cases (kind, thing, who, nick, platform, text, t, made, state)
    SELECT 'list', letter, a, COALESCE((SELECT nick FROM faces WHERE player = a), 'Gracz ' || a),
    COALESCE((SELECT platform FROM faces WHERE player = a), ''), text, t, t, 'czlowiek' FROM complaints`,
  `INSERT OR IGNORE INTO voices SELECT cases.id, complaints.b, 'inne', complaints.t
    FROM complaints JOIN cases ON kind = 'list' AND thing = letter`,
  // Wyciszenia z dawnej wersji przechodzą do nowej tabeli.
  `INSERT OR IGNORE INTO blocks SELECT player,
    COALESCE((SELECT nick FROM posts WHERE posts.player = people.player ORDER BY id DESC LIMIT 1), 'Gracz ' || player),
    COALESCE((SELECT platform FROM posts WHERE posts.player = people.player ORDER BY id DESC LIMIT 1), ''),
    mute, NULL, 0 FROM people WHERE mute > 0`,
  `UPDATE people SET mute = 0 WHERE mute > 0`,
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
  ...(mod === 2 && { boss: true }),
  ...(row.goal && {
    re: { id: row.goal, who: row.goalPlayer, nick: row.goalNick, text: cut(row.goalText) },
  }),
})

type Mail = { id: number; a: number; b: number; text: string; t: number; seen: number }
type Case = {
  id: number
  kind: Reported
  thing: number
  who: number
  nick: string
  platform: string
  text: string
  t: number
  made: number
  state: Ruling
  rule: Reason | null
  tries: number
  judged: number
}
// Numery w tabeli walls, które nie są graczami: 0 zamyka skrzynkę, a -1 zostawia ją tylko dla rozmówców.
const SHUT = 0
const KNOWN = -1

type Filed = { stan: Ruling } | { powod: ChatRefusal }

// Jeden wspólny czat dla wszystkich graczy. Tak jak gra nie wie, gdzie działa: bazę, zegar i drogę do otwartych okien
// (tell) dostaje z zewnątrz.
export class Room {
  constructor(
    private sql: Sql,
    // Bez listy graczy wiadomość idzie do wszystkich okien.
    private tell: (news: ChatNews, to?: number[]) => void,
    private clock: () => number = Date.now,
  ) {
    for (const table of tables) sql.all(table)
  }

  private one = (id: number) => this.sql.all<Row>(`${ALL} WHERE posts.id = ?`, id)[0] as Row | undefined
  private rank = (player: number) =>
    this.sql.all<{ mod: number }>('SELECT mod FROM people WHERE player = ?', player)[0]?.mod ?? 0
  private block(player: number): Block | undefined {
    const [found] = this.sql.all<{ until: number | null }>(
      'SELECT until FROM blocks WHERE player = ? AND (until IS NULL OR until > ?)',
      ...[player, this.clock()],
    )
    return found && (found.until === null ? {} : { until: found.until })
  }
  // Blokada razem z powodem, dla gracza, którego dotyczy.
  private plight(player: number): Block | undefined {
    const block = this.block(player)
    if (!block) return
    const [why] = this.sql.all<{ rule: Reason; text: string; asked: number }>(
      'SELECT rule, text, asked FROM grounds WHERE player = ?',
      player,
    )
    return { ...block, ...(why && { ...why, asked: !!why.asked }) }
  }
  // Dlaczego gracz nie może teraz pisać, ani na czacie, ani prywatnie.
  private silenced(player: number): { powod: ChatRefusal; za?: number } | undefined {
    const block = this.block(player)
    if (block) return block.until ? { powod: 'cisza', za: block.until - this.clock() } : { powod: 'ban' }
  }
  private pace = () =>
    this.sql.all<{ value: number }>("SELECT value FROM settings WHERE name = 'pace'")[0]?.value ?? LIMITS.pace
  // Wspólne zasady dla wpisu i prywatnej wiadomości.
  private wrong(text: string): ChatRefusal | undefined {
    if (!/[^\p{M}\p{Z}\u200d]/u.test(text)) return 'pusto'
    if ([...text].length > LIMITS.length) return 'dlugie'
    if (linked(text)) return 'linki'
    if (cruel(text)) return 'slowa'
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
      pin = this.one(this.pinned()),
      rank = player === undefined ? 0 : this.rank(player)
    return {
      k: 'start' as const,
      posts: rows.reverse().map(postOf),
      pin: pin && postOf(pin),
      mod: !!rank || undefined,
      boss: rank === 2 || undefined,
      pace: this.pace(),
      ...(player !== undefined && {
        block: this.plight(player),
        unread: this.sql.all<{ n: number }>(
          `SELECT COUNT(*) n FROM letters WHERE b = ? AND seen = 0
           AND a NOT IN (SELECT other FROM walls WHERE player = ?)
           AND a NOT IN (SELECT other FROM marks WHERE player = ? AND mute = 1)`,
          ...[player, player, player],
        )[0].n,
        walls: this.fence(player).walls,
        kto: this.fence(player).kto,
        mutes: this.muted(player),
      }),
    }
  }

  say(
    who: { id: number; nick: string; platform: string },
    words: unknown,
    // Na który wpis gracz odpowiada.
    goal = 0,
  ): { post?: Post; powod?: ChatRefusal; za?: number } {
    const now = this.clock(),
      quiet = this.silenced(who.id)
    if (quiet) return quiet
    const text = clean(words),
      powod = this.wrong(text.replace(/^\/me\s/i, ''))
    if (powod) return { powod }
    // Moderatorów tryb wolny nie dotyczy, tak jak na Twitchu. Zwykła przerwa obowiązuje każdego.
    const pace = this.rank(who.id) ? LIMITS.pace : this.pace()
    const last = this.sql.all<{ text: string; t: number }>(
        'SELECT text, t FROM posts WHERE player = ? ORDER BY id DESC LIMIT ?',
        ...[who.id, LIMITS.minute],
      ),
      wait = Math.max(
        last.length ? last[0].t + pace - now : 0,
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
    this.sql.all('DELETE FROM people WHERE mod = 0')
    this.sql.all('DELETE FROM blocks WHERE until < ?', now)
    this.sql.all('DELETE FROM letters WHERE t < ?', now - POST_LIMITS.age)
    // Rozmowa usunięta po obu stronach znika naprawdę. Z ostatniej doby zostaje, bo liczą się z niej limity pisania.
    this.sql.all(
      `DELETE FROM letters WHERE t < ?
       AND id <= (SELECT gone FROM marks WHERE player = a AND other = b)
       AND id <= (SELECT gone FROM marks WHERE player = b AND other = a)`,
      now - DAY,
    )
    this.sql.all('DELETE FROM marks WHERE mute = 0 AND gone < (SELECT COALESCE(MIN(id), 1e15) FROM letters)')
    this.sql.all('DELETE FROM complaints WHERE t < ?', now - POST_LIMITS.age)
    this.sql.all('DELETE FROM cases WHERE made < ?', now - CASE_LIMITS.age)
    this.sql.all('DELETE FROM voices WHERE id NOT IN (SELECT id FROM cases)')
    this.sql.all('DELETE FROM grounds WHERE player NOT IN (SELECT player FROM blocks)')
    this.sql.all(
      `DELETE FROM faces WHERE player NOT IN (SELECT a FROM letters UNION SELECT b FROM letters
       UNION SELECT other FROM walls UNION SELECT other FROM marks)`,
    )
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
  // 0 gracz, 1 moderator, 2 właściciel czatu. Awans zdejmuje blokadę, bo moderator ma móc pisać.
  trust(player: number, rank: number) {
    this.sql.all(
      'INSERT INTO people (player, mod) VALUES (?, ?) ON CONFLICT (player) DO UPDATE SET mod = excluded.mod',
      ...[player, rank],
    )
    if (rank) this.release(player)
  }
  // Zdejmuje bana albo wyciszenie.
  private release(player: number) {
    const [gone] = this.sql.all('DELETE FROM blocks WHERE player = ? RETURNING player', player)
    if (!gone) return false
    this.sql.all('DELETE FROM grounds WHERE player = ?', player)
    this.tell({ k: 'block' }, [player])
    // Cofnięty ban zmienia też odpowiedź dla osób, które zgłosiły tego gracza.
    this.close(player, ['ban'], 'czysto')
    return true
  }
  // Bany, wyciszenia i reszta poleceń moderatora. Bez by to organizator z hasłem. ile to sekundy.
  act(by: Face | undefined, what: ChatActName, who?: Face, ile = 0): { powod?: ChatRefusal } {
    const now = this.clock(),
      rank = by ? this.rank(by.id) : 3
    if (!rank) return { powod: 'nie-wolno' }
    const news = (more: Partial<ChatAct> = {}) => {
      this.tell({
        ...{ k: 'act' },
        act: { what, t: now, by: by?.nick, ...(who && { who: who.id, nick: who.nick }), ...more },
      })
      return {}
    }
    if (what === 'czysc') {
      const ids = this.sql
        .all<{ id: number }>('UPDATE posts SET hidden = 1 WHERE hidden = 0 RETURNING id')
        .map(({ id }) => id)
      ids.forEach((id) => this.unpin(id))
      if (ids.length) this.tell({ k: 'gone', ids })
      return news()
    }
    if (what === 'wolno') {
      const pace = Math.min(Math.max(ile * 1000, LIMITS.pace), LIMITS.slowest)
      this.sql.all("INSERT OR REPLACE INTO settings VALUES ('pace', ?)", pace)
      return news({ pace })
    }
    if (!who) return { powod: 'nie-ma' }
    if (who.id === by?.id) return { powod: 'sam' }
    if (what === 'mod' || what === 'odmod') {
      if (rank < 2) return { powod: 'nie-wolno' }
      if (this.rank(who.id) === (what === 'mod' ? 1 : 0)) return { powod: 'bez-zmian' }
      this.trust(who.id, +(what === 'mod'))
      return news()
    }
    // Moderator nie rusza innych moderatorów. Może to właściciel czatu i organizator.
    if (this.rank(who.id) >= rank) return { powod: 'nie-wolno' }
    if (what === 'odban' || what === 'glos') {
      return this.release(who.id) ? news() : { powod: 'bez-zmian' }
    }
    const longest = by ? LIMITS.longest : 365 * DAY,
      until = what === 'ban' ? undefined : now + Math.min(Math.max(ile, 1) * 1000, longest)
    this.sql.all(
      'INSERT OR REPLACE INTO blocks VALUES (?, ?, ?, ?, ?, ?)',
      ...[who.id, who.nick, who.platform, until ?? null, by?.nick ?? null, now],
    )
    this.sql.all('DELETE FROM grounds WHERE player = ?', who.id)
    this.sweep(who.id)
    if (what === 'ban') this.close(who.id, ['czeka', 'czlowiek'], 'ban')
    return news({ until })
  }
  // Lista zablokowanych dla moderatora.
  blocked(by: number): Blocked[] | undefined {
    if (this.rank(by)) return this.blocks()
  }
  private blocks = (): Blocked[] =>
    this.sql
      .all<{
        player: number
        nick: string
        platform: string
        until: number | null
        by: string | null
        t: number
        asked: number | null
      }>(
        `SELECT blocks.*, asked FROM blocks LEFT JOIN grounds USING (player)
         WHERE until IS NULL OR until > ? ORDER BY t DESC`,
        this.clock(),
      )
      .map(({ player, until, by, asked, ...row }) => ({
        ...{ id: player, ...row },
        ...(until !== null && { until }),
        ...(by && { by }),
        ...(asked !== null && { ai: true }),
        ...(asked && { asked: true }),
      }))
  // Każdy gracz zgłasza wpis raz. Swojego nie zgłosi, a wpis moderatora nie znika od samych zgłoszeń.
  report(player: number, id: number, reason: Reason): Filed {
    const post = this.one(id)
    if (!post || post.hidden || post.player === player) return { powod: 'nie-ma' }
    const filed = this.file('wpis', { ...post, who: post.player }, player, reason)
    if ('powod' in filed) return filed
    this.sql.all('INSERT OR IGNORE INTO reports VALUES (?, ?)', id, player)
    const [{ n }] = this.sql.all<{ n: number }>('SELECT COUNT(*) n FROM reports WHERE post = ?', id)
    if (n >= LIMITS.reports && !post.mod) this.hide(id)
    return filed
  }

  // --- Zgłoszenia i agent AI ---

  private file(
    kind: Reported,
    { id, who, nick, platform, text, t }: Pick<Case, 'id' | 'who' | 'nick' | 'platform' | 'text' | 't'>,
    player: number,
    reason: Reason,
  ): Filed {
    const now = this.clock(),
      find = () => this.sql.all<Case>('SELECT * FROM cases WHERE kind = ? AND thing = ?', kind, id)[0]
    const old = find() as Case | undefined,
      [{ n }] = this.sql.all<{ n: number }>(
        'SELECT COUNT(*) n FROM voices WHERE player = ? AND t > ? AND id <> ?',
        ...[player, now - DAY, old?.id ?? 0],
      )
    if (n >= CASE_LIMITS.daily) return { powod: 'pelny' }
    // O moderatorze decyduje tylko człowiek.
    const state: Ruling = this.rank(who) ? 'czlowiek' : 'czeka'
    if (!old)
      this.sql.all(
        `INSERT INTO cases (kind, thing, who, nick, platform, text, t, made, state)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ...[kind, id, who, nick, platform, text, t, now, state],
      )
    const one = old ?? find()
    this.sql.all('INSERT OR IGNORE INTO voices VALUES (?, ?, ?, ?)', one.id, player, reason, now)
    return { stan: one.state }
  }
  // Następne zgłoszenie dla agenta AI. Próba liczy się od razu, więc przerwana praca nie powtarza się bez końca.
  docket(): { id: number; kind: Reported; text: string; reasons: Reason[] } | undefined {
    const now = this.clock(),
      today = now - (now % DAY)
    for (;;) {
      const [one] = this.sql.all<Case>(
        `SELECT * FROM cases WHERE state = 'czeka' AND (tries = 0 OR judged + ? <= ?) ORDER BY id LIMIT 1`,
        ...[CASE_LIMITS.pause, now],
      )
      if (!one) return
      const [{ n }] = this.sql.all<{ n: number }>(
        'SELECT COALESCE(SUM(tries), 0) n FROM cases WHERE judged >= ?',
        today,
      )
      if (one.tries < CASE_LIMITS.tries && n < CASE_LIMITS.all) {
        this.sql.all('UPDATE cases SET tries = tries + 1, judged = ? WHERE id = ?', now, one.id)
        const voices = this.sql.all<{ reason: Reason }>(
          'SELECT DISTINCT reason FROM voices WHERE id = ? ORDER BY reason',
          one.id,
        )
        return { id: one.id, kind: one.kind, text: one.text, reasons: voices.map(({ reason }) => reason) }
      }
      this.settle(one.id, 'czlowiek')
    }
  }
  // Ile milisekund do następnej próby. Gdy nic nie czeka, nie ma na co.
  pause(): number | undefined {
    const [{ t }] = this.sql.all<{ t: number | null }>(
      `SELECT MIN(CASE tries WHEN 0 THEN 0 ELSE judged + ? END) t FROM cases WHERE state = 'czeka'`,
      CASE_LIMITS.pause,
    )
    return t === null ? undefined : Math.max(0, t - this.clock())
  }
  // Co postanowił agent AI. Ban dotyczy tylko pisania, a znika jeden zgłoszony wpis, nie wszystkie.
  rule(id: number, state: Exclude<Ruling, 'czeka'>, rule?: Reason) {
    const [one] = this.sql.all<Case>("SELECT * FROM cases WHERE id = ? AND state = 'czeka'", id)
    if (!one) return
    if (state !== 'ban' || !rule || this.rank(one.who)) {
      this.settle(id, state === 'czysto' ? 'czysto' : 'czlowiek')
      return
    }
    const { who, nick, platform, text, kind } = one,
      now = this.clock()
    if (!this.banned(who)) {
      this.sql.all('INSERT OR REPLACE INTO blocks VALUES (?, ?, ?, NULL, NULL, ?)', who, nick, platform, now)
      this.sql.all('INSERT OR REPLACE INTO grounds VALUES (?, ?, ?, 0)', who, rule, text)
      const mods = this.sql
        .all<{ player: number }>('SELECT player FROM people WHERE mod > 0')
        .map(({ player }) => player)
      // O banie za prywatną wiadomość wiedzą tylko ten gracz i moderatorzy.
      this.tell(
        { k: 'act', act: { ...({ what: 'ban', t: now, ai: true } as const), who, nick } },
        kind === 'list' ? [who, ...mods] : undefined,
      )
      this.tell({ k: 'block', block: this.plight(who) }, [who])
    }
    if (kind === 'wpis') this.hide(one.thing)
    this.sql.all('UPDATE cases SET rule = ? WHERE id = ?', rule, id)
    this.close(who, ['czeka', 'czlowiek'], 'ban')
  }
  // Organizator kończy zgłoszenie bez bana. Bana, który już jest, cofa osobnym poleceniem.
  dismiss(id: number) {
    const [one] = this.sql.all<Case>(
      "SELECT * FROM cases WHERE id = ? AND state IN ('czeka', 'czlowiek')",
      id,
    )
    return !!one && this.settle(id, 'czysto')
  }
  // Zamyka jedno zgłoszenie i mówi o tym osobom, które je wysłały.
  private settle(id: number, state: Exclude<Ruling, 'czeka'>) {
    const [one] = this.sql.all<Case>(
      'UPDATE cases SET state = ? WHERE id = ? AND state <> ? RETURNING *',
      ...[state, id, state],
    )
    if (!one) return false
    const voices = this.sql.all<{ player: number }>('SELECT player FROM voices WHERE id = ?', id)
    this.tell(
      { k: 'case', kind: one.kind, id: one.thing, state },
      voices.map(({ player }) => player),
    )
    return true
  }
  private close(who: number, from: Ruling[], state: Exclude<Ruling, 'czeka'>) {
    for (const one of this.sql.all<Case>('SELECT * FROM cases WHERE who = ? ORDER BY id', who))
      if (from.includes(one.state)) this.settle(one.id, state)
  }
  // Gracz prosi, żeby bana od agenta AI sprawdził człowiek.
  appeal(player: number) {
    const [done] = this.sql.all(
      'UPDATE grounds SET asked = ? WHERE player = ? AND asked = 0 RETURNING player',
      ...[this.clock(), player],
    )
    if (done) this.tell({ k: 'block', block: this.plight(player) }, [player])
    return !!done
  }
  // Polecenie z okna czatu. Każdy usunie swój wpis, a moderator schowa cudzy, wyciszy jego autora na godzinę albo
  // przypnie wpis na górze.
  order(by: number, id: number, what: ChatOrder) {
    const post = this.one(id)
    if (!post) return false
    const own = post.player === by,
      rank = this.rank(by),
      boss = !!rank
    if (what === 'odepnij') return boss && this.unpin(id)
    if (what === 'przypnij') {
      if (!boss || post.hidden) return false
      this.sql.all('INSERT OR REPLACE INTO pins VALUES (1, ?)', id)
      this.tell({ k: 'pin', pin: postOf(post) })
      return true
    }
    if (own ? what !== 'ukryj' : !boss || (post.mod ?? 0) >= rank || (rank < 2 && post.mod)) return false
    if (what === 'ukryj') this.hide(id)
    else
      this.act(this.faceOf(by), 'cisza', { id: post.player, nick: post.nick, platform: post.platform }, 3600)
    return true
  }
  private faceOf(id: number): Face {
    const [found] = this.sql.all<{ nick: string; platform: string }>(
      'SELECT nick, platform FROM posts WHERE player = ? ORDER BY id DESC LIMIT 1',
      id,
    )
    return { id, nick: found?.nick ?? 'moderator', platform: found?.platform ?? '' }
  }

  // --- Prywatne wiadomości ---

  private fence(player: number) {
    const list = this.sql
      .all<{ other: number }>('SELECT other FROM walls WHERE player = ? ORDER BY other', player)
      .map(({ other }) => other)
    const kto: Doorway = list.includes(SHUT) ? 'nikt' : list.includes(KNOWN) ? 'znajomi' : 'wszyscy'
    return { walls: list.filter((other) => other > 0), kto }
  }
  private muted = (player: number) =>
    this.sql
      .all<{ other: number }>('SELECT other FROM marks WHERE player = ? AND mute = 1 ORDER BY other', player)
      .map(({ other }) => other)
  private face = (player: number): Face => {
    const [found] = this.sql.all<{ nick: string; platform: string }>(
      'SELECT nick, platform FROM faces WHERE player = ?',
      player,
    )
    return { id: player, nick: found?.nick ?? 'Gracz ' + player, platform: found?.platform ?? '' }
  }
  private letterOf = ({ id, a, b, text, t }: Mail): Letter => ({
    ...{ id, from: this.face(a), to: this.face(b), text, t },
  })
  write(from: Face, to: Face, words: unknown): { letter?: Letter; powod?: ChatRefusal; za?: number } {
    const now = this.clock(),
      quiet = this.silenced(from.id)
    if (quiet) return quiet
    if (from.id === to.id) return { powod: 'sam' }
    const walls = this.sql.all<{ player: number }>(
      'SELECT player FROM walls WHERE (player = ? AND other IN (0, ?)) OR (player = ? AND other = ?)',
      ...[to.id, from.id, from.id, to.id],
    )
    if (walls.length) return { powod: walls.some(({ player }) => player === from.id) ? 'twoj-mur' : 'mur' }
    if (
      this.fence(to.id).kto === 'znajomi' &&
      !this.sql.all('SELECT 1 FROM letters WHERE a = ? AND b = ? LIMIT 1', to.id, from.id).length
    )
      return { powod: 'mur' }
    const text = clean(words),
      powod = this.wrong(text)
    if (powod) return { powod }
    const last = this.sql.all<{ b: number; text: string; t: number }>(
        'SELECT b, text, t FROM letters WHERE a = ? AND t > ? ORDER BY id DESC',
        ...[from.id, now - DAY],
      ),
      { pace, minute, daily, strangers, kept } = POST_LIMITS,
      wait = Math.max(
        last.length ? last[0].t + pace - now : 0,
        last.length >= minute ? last[minute - 1].t + MINUTE - now : 0,
      )
    if (wait > 0) return { powod: 'wolniej', za: wait }
    if (last.length >= daily) return { powod: 'pelny' }
    // Rozmowa jest nowa, dopóki druga osoba nic nie odpisała. To ogranicza rozsyłanie tego samego do wszystkich.
    const answered = new Set(
      this.sql.all<{ a: number }>('SELECT DISTINCT a FROM letters WHERE b = ?', from.id).map(({ a }) => a),
    )
    const fresh = new Set(last.map(({ b }) => b).filter((b) => !answered.has(b)))
    if (!answered.has(to.id) && !fresh.has(to.id) && fresh.size >= strangers) return { powod: 'nowe-osoby' }
    const day = -Math.floor(now / DAY)
    const [{ n } = { n: 0 }] = this.sql.all<{ n: number }>('SELECT n FROM days WHERE day = ?', day)
    if (n >= POST_LIMITS.all) return { powod: 'pelny' }
    const made = this.sql.atomic(() => {
      this.sql.all('INSERT OR REPLACE INTO days VALUES (?, ?)', day, n + 1)
      for (const { id, nick, platform } of [from, to])
        this.sql.all('INSERT OR REPLACE INTO faces VALUES (?, ?, ?)', id, nick, platform)
      const [mail] = this.sql.all<Mail>(
        'INSERT INTO letters (a, b, text, t) VALUES (?, ?, ?, ?) RETURNING *',
        ...[from.id, to.id, text, now],
      )
      this.sql.all(
        `DELETE FROM letters WHERE id IN (SELECT id FROM letters WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)
         ORDER BY id DESC LIMIT -1 OFFSET ?)`,
        ...[from.id, to.id, to.id, from.id, kept],
      )
      return mail
    })
    const letter = this.letterOf(made)
    this.tell({ k: 'letter', letter }, [from.id, to.id])
    return { letter }
  }
  // Lista rozmów, od najświeższej. Rozmów z zablokowanymi i tego, co gracz u siebie usunął, nie widać.
  threads(player: number): Threads {
    const { walls, kto } = this.fence(player),
      mutes = this.muted(player),
      rows = this.sql.all<{ pal: number; id: number; unread: number }>(
        `SELECT pal, MAX(id) id, SUM(b = ? AND seen = 0) unread
         FROM (SELECT id, b, seen, CASE WHEN a = ? THEN b ELSE a END pal FROM letters WHERE a = ? OR b = ?)
         LEFT JOIN marks ON marks.player = ? AND marks.other = pal
         WHERE id > COALESCE(gone, 0) GROUP BY pal ORDER BY MAX(id) DESC LIMIT 100`,
        ...[player, player, player, player, player],
      )
    return {
      rozmowy: rows
        .filter(({ pal }) => !walls.includes(pal))
        .map(({ pal, id, unread }) => ({
          who: this.face(pal),
          last: this.letterOf(this.sql.all<Mail>('SELECT * FROM letters WHERE id = ?', id)[0]),
          unread,
          ...(mutes.includes(pal) && { mute: true }),
        })),
      kto,
      mury: walls.map(this.face),
      wyciszone: mutes.map(this.face),
    }
  }
  // Jedna rozmowa. Otwarcie oznacza ją jako przeczytaną, także w innych oknach gracza.
  thread(player: number, other: number) {
    const read = this.sql.all(
      'UPDATE letters SET seen = 1 WHERE a = ? AND b = ? AND seen = 0 RETURNING id',
      other,
      player,
    )
    if (read.length) this.tell({ k: 'read', who: other }, [player])
    return {
      listy: this.sql
        .all<Mail & { state: Ruling | null }>(
          `SELECT letters.*, (SELECT state FROM cases WHERE kind = 'list' AND thing = letters.id AND b = ?) state
           FROM letters WHERE ((a = ? AND b = ?) OR (a = ? AND b = ?))
           AND id > COALESCE((SELECT gone FROM marks WHERE player = ? AND other = ?), 0)
           ORDER BY id DESC LIMIT ?`,
          ...[player, player, other, other, player, player, other, POST_LIMITS.shown],
        )
        .reverse()
        .map(({ state, ...mail }) => ({ ...this.letterOf(mail), ...(state && { report: state }) })),
    }
  }
  // Wyciszenie i usunięcie rozmowy. Jedno i drugie dotyczy tylko skrzynki tego gracza.
  keep(player: number, other: number, what: ThreadOrder) {
    if (player === other) return false
    const [{ id }] = this.sql.all<{ id: number | null }>(
      'SELECT MAX(id) id FROM letters WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)',
      ...[player, other, other, player],
    )
    // Wyciszyć i usunąć da się tylko rozmowę, która jest. Cofnąć wyciszenie można zawsze.
    if (id === null && what !== 'glos') return false
    this.sql.atomic(() => {
      this.sql.all('INSERT OR IGNORE INTO marks (player, other) VALUES (?, ?)', player, other)
      if (what === 'usun') {
        this.sql.all('UPDATE marks SET gone = ? WHERE player = ? AND other = ?', id!, player, other)
        this.sql.all('UPDATE letters SET seen = 1 WHERE a = ? AND b = ? AND seen = 0', other, player)
      } else
        this.sql.all(
          'UPDATE marks SET mute = ? WHERE player = ? AND other = ?',
          ...[+(what === 'wycisz'), player, other],
        )
    })
    this.tell({ k: 'read', who: other }, [player])
    return true
  }
  // Kto może pisać do gracza.
  door(player: number, kto: Doorway) {
    this.sql.atomic(() => {
      this.sql.all('DELETE FROM walls WHERE player = ? AND other <= 0', player)
      if (kto !== 'wszyscy')
        this.sql.all('INSERT INTO walls VALUES (?, ?)', player, kto === 'nikt' ? SHUT : KNOWN)
    })
    return true
  }
  // Blokada osoby. Nick zostaje, żeby było widać, kogo można odblokować.
  wall(player: number, other: number, on: boolean, face?: Face) {
    if (player === other || other < 1) return
    if (!on) return void this.sql.all('DELETE FROM walls WHERE player = ? AND other = ?', player, other)
    const [{ n }] = this.sql.all<{ n: number }>('SELECT COUNT(*) n FROM walls WHERE player = ?', player)
    if (n >= 500) return
    this.sql.all('INSERT OR IGNORE INTO walls VALUES (?, ?)', player, other)
    if (face) this.sql.all('INSERT OR REPLACE INTO faces VALUES (?, ?, ?)', other, face.nick, face.platform)
  }
  // Zgłosić można tylko wiadomość, którą się dostało. Kopia trafia do zgłoszeń, a reszty rozmowy nikt nie widzi.
  complain(player: number, id: number, reason: Reason): Filed {
    const [mail] = this.sql.all<Mail>('SELECT * FROM letters WHERE id = ? AND b = ?', id, player)
    if (!mail) return { powod: 'nie-ma' }
    const { nick, platform } = this.face(mail.a)
    return this.file('list', { ...mail, who: mail.a, nick, platform }, player, reason)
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
        .all<{ player: number }>('SELECT player FROM people WHERE mod > 0')
        .map((p) => p.player),
      zablokowani: this.blocks(),
      // Przy banie od agenta AI: za co jest i czy gracz prosi, żeby sprawdził to człowiek.
      bany: this.sql
        .all<{ player: number; rule: Reason; text: string; asked: number }>(
          'SELECT * FROM grounds ORDER BY asked DESC, player LIMIT 50',
        )
        .map(({ player, rule, text, asked }) => ({
          ...{ gracz: player, zasada: rule, tekst: text, odwolanie: asked || undefined },
        })),
      zgloszenia: this.sql.all<Case>('SELECT * FROM cases ORDER BY id DESC LIMIT 50').map((one) => ({
        ...{ id: one.id, co: one.kind, chwila: one.made, stan: one.state, zasada: one.rule ?? undefined },
        ...{ od: { id: one.who, nick: one.nick, platform: one.platform }, tekst: one.text },
        glosy: this.sql
          .all<{ player: number; reason: Reason }>('SELECT player, reason FROM voices WHERE id = ?', one.id)
          .map(({ player, reason }) => ({ gracz: player, powod: reason })),
      })),
    }
  }

  // --- Dane gracza ---

  dossier(player: number) {
    return {
      wpisy: this.sql
        .all<Row>('SELECT * FROM posts WHERE player = ? ORDER BY id', player)
        .map(({ t, text, hidden }) => ({ chwila: t, tekst: text, schowany: !!hidden })),
      zgloszoneWpisy: this.sql
        .all<{ post: number }>('SELECT post FROM reports WHERE player = ? ORDER BY post', player)
        .map(({ post }) => post),
      zgloszenia: this.sql
        .all<Case & { reason: Reason }>(
          `SELECT cases.*, reason, voices.t made FROM voices JOIN cases USING (id)
           WHERE player = ? ORDER BY cases.id`,
          player,
        )
        .map(({ kind, text, reason, state, made }) => ({
          ...{ chwila: made, co: kind, tekst: text, powod: reason, stan: state },
        })),
      blokada: this.plight(player) ?? null,
      moderator: !!this.rank(player),
      prywatne: this.sql
        .all<Mail>('SELECT * FROM letters WHERE a = ? OR b = ? ORDER BY id', player, player)
        .map(this.letterOf)
        .map(({ from, to, text, t }) => ({ od: from.nick, do: to.nick, tekst: text, chwila: t })),
      zablokowane: this.fence(player).walls,
      wyciszone: this.muted(player),
      ktoMozePisac: this.fence(player).kto,
    }
  }
  banned(player: number) {
    const block = this.block(player)
    return !!block && !block.until
  }
  // Zwraca, czy gracz miał bana. Usunięcie konta go nie zdejmuje.
  forget(player: number): boolean {
    const banned = this.banned(player),
      pals = this.sql
        .all<{ other: number }>(
          'SELECT DISTINCT CASE WHEN a = ? THEN b ELSE a END other FROM letters WHERE a = ? OR b = ?',
          ...[player, player, player],
        )
        .map(({ other }) => other)
    const ids = this.sql
      .all<{ id: number }>('SELECT id FROM posts WHERE player = ? ORDER BY id', player)
      .map(({ id }) => id)
    this.sql.atomic(() => {
      this.drop('player = ?', player)
      this.sql.all('DELETE FROM reports WHERE player = ?', player)
      this.sql.all('DELETE FROM people WHERE player = ?', player)
      this.sql.all('DELETE FROM blocks WHERE player = ?', player)
      for (const table of ['walls', 'marks'])
        this.sql.all(`DELETE FROM ${table} WHERE player = ? OR other = ?`, player, player)
      for (const table of ['grounds', 'voices']) this.sql.all(`DELETE FROM ${table} WHERE player = ?`, player)
      this.sql.all('DELETE FROM cases WHERE who = ? OR id NOT IN (SELECT id FROM voices)', player)
      this.sql.all('DELETE FROM voices WHERE id NOT IN (SELECT id FROM cases)')
      for (const table of ['letters', 'complaints'])
        this.sql.all(`DELETE FROM ${table} WHERE a = ? OR b = ?`, player, player)
      this.sql.all('DELETE FROM faces WHERE player = ?', player)
    })
    // Drugiej osobie rozmowa znika od razu, a nie dopiero po odświeżeniu.
    if (pals.length) this.tell({ k: 'read', who: player }, pals)
    if (ids.length) this.tell({ k: 'gone', ids })
    return banned
  }
}
