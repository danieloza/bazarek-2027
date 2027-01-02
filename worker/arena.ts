import { socialUrl } from '../src/cfd/social'
import { instant, isOpen, lagOf, nights, quick, stretch } from '../src/cfd/hours'
import {
  again,
  closePosition,
  dayOfEnd,
  ENTRY,
  freeOf,
  fresh,
  lackOf,
  nearest,
  returnOf,
  roundAt,
  roundOf,
  triesOf,
  wholes,
  type Closed,
  type Entry,
  type Mid,
} from '../src/cfd/ledger'
import { assetOf, type Asset } from '../src/cfd/market'
import {
  GUEST,
  PATH,
  RULES,
  SETTLE,
  isDeal,
  type Card,
  type Command,
  type Link,
  type Me,
  type Mine,
  type PublicMove,
  type Refusal,
  type Standing,
  type Table,
} from '../src/cfd/wire'
import { fold } from '../src/names'
import { reserved } from '../src/reserved'
import {
  billed,
  HASTY,
  hasty,
  linesOf,
  seen,
  seenClosed,
  writer,
  type Book,
  type Line,
  type State,
} from './book'
import {
  awake,
  pathOf,
  timely,
  type Bar,
  type Last,
  type Look,
  type Middle,
  type Path,
  type Price,
  type Source,
} from './prices'
import { platforms } from './platforms'
import { assetIn, fairPrice, fitted } from './steps'
import { tables, type Sql } from './tables'
import { cruel } from './words'

const MINUTE = 60_000
const DAY = 1440 * MINUTE
// Ile jeden gracz może mieć naraz pozycji i zleceń, poleceń w kolejce i poleceń na minutę.
const LIMITS = { items: 60, wait: 20, pace: 40 }
// Jak często i jak długo serwer zagląda po najbliższą transakcję dla świeżego polecenia. Potem wystarczy co minutę.
const HURRY = { every: 4000, until: 10 * MINUTE }
// Nick streamera i nazwa gracza bez konta należą tylko do nich.
const taken = (nick: string) => reserved(nick) || fold(nick) === fold(GUEST) || cruel(nick)
// Tabele, w których kolumna player to numer gracza. Znikają razem z jego kontem.
const OWN = ['profiles', 'links', 'parted', 'accounts', 'positions', 'trades', 'entries', 'feed', 'seals']
// Skróty potwierdzonych adresów: z platformy głównej i z podłączonych.
const MAILS = ['mail', ...Object.values(platforms).map(({ name }) => 'mail.' + name)]
  .map((kind) => `'${kind}'`)
  .join(', ')
// Ślady osoby przy wejściu: skróty adresu e-mail i łącza oraz konto, którym ktoś grał już na tym urządzeniu.
// strict: platforma podaje tylko potwierdzone adresy i bez takiego nie ma nowego konta.
export type Marks = { mail?: string; net?: string; device?: number; strict?: boolean }
// Konto na platformie, którym ktoś właśnie się tam zalogował.
type Visitor = { channel?: string; platform: string; subject: string; nick?: string; born?: number }
// Pierwsza runda, w której działał serwer. Dalej wstecz nie ma czego szukać.
const FIRST = '2026-12'

// Nick bez niewidocznych znaków i podwójnych spacji. Zwraca undefined, gdy nic z niego nie zostaje.
export function nickOf(text: unknown) {
  if (typeof text !== 'string') return
  const plain = text
      .normalize('NFKC')
      .replace(/[\p{C}\p{M}]/gu, '')
      .replace(/\p{Z}+/gu, ' '),
    nick = [...plain.trim()]
  const made = nick.slice(0, 24).join('').trim()
  return nick.length > 1 && /[\p{L}\p{N}]/u.test(made) ? made : undefined
}

// Nazwa kanału, którą platforma podaje sama. undefined: nie podaje, więc nie ruszamy tej, którą znamy.
const channelOf = ({ platform, channel }: Visitor) =>
  ['Twitch', 'Kick', 'X'].includes(platform)
    ? channel && socialUrl(platform, channel)
      ? channel
      : null
    : undefined

// Numer gracza i numer jego sesji, z podpisanego ciasteczka.
export type Ticket = [id: number, session: number]
type Player = {
  id: number
  platform: string
  subject: string
  nick: string | null
  wanted: string | null
  born: number | null
  joined: number
  seen: number
  rules: number
  session: number
  hidden: number
}
type Linked = Omit<Link, 'visible' | 'channel'> & {
  player: number
  subject: string
  hash: string
  channel: string | null
  visible: number
}

// Cała gra: gracze, rachunki, kursy i ranking. Nie wie, gdzie działa, więc te same testy sprawdzają ją na komputerze
// i w Cloudflare. Czas i kursy dostaje z zewnątrz.
export class Arena {
  private line: Promise<unknown> = Promise.resolve()
  private known = new Map<string, Price>()
  private pace = new Map<number, { minute: number; count: number }>()

  constructor(
    private sql: Sql,
    private source: Source,
    private middle: Middle,
    private last: Last,
    private clock: () => number = Date.now,
  ) {
    for (const table of tables) sql.all(table)
    for (const { asset, ...price } of sql.all<Price & { asset: string }>('SELECT * FROM prices'))
      this.known.set(asset, price)
  }

  // Wszystko, co zmienia rachunki i czeka przy tym na kursy, idzie jedno po drugim.
  private inLine<T>(job: () => Promise<T>): Promise<T> {
    const run = this.line.then(job, job)
    this.line = run.catch(() => {})
    return run
  }

  // --- Konta ---

  private player = (id: number) =>
    this.sql.all<Player>('SELECT * FROM players WHERE id = ?', id)[0] as Player | undefined
  private free(nick: string, own = 0) {
    if (taken(nick)) return false
    return !this.sql.all('SELECT 1 FROM players WHERE handle = ? AND id <> ?', fold(nick), own).length
  }
  private sealed(id: number, kind: string, hash?: string) {
    if (hash) this.sql.all('INSERT OR REPLACE INTO seals VALUES (?, ?, ?, ?)', id, kind, hash, this.clock())
  }
  private wipe(id: number) {
    for (const table of OWN) this.sql.all(`DELETE FROM ${table} WHERE player = ?`, id)
    this.sql.all('DELETE FROM players WHERE id = ?', id)
  }
  // Konto, które ta osoba już ma. Takie bez przyjętych warunków nigdy nie zagrało, więc ustępuje nowemu. Niepewny
  // adres nie jest dowodem, że to ta sama osoba, więc nic nie kasuje.
  private twin({ mail, device = 0, strict }: Marks) {
    const found = this.sql.all<Player>(
      `SELECT * FROM players WHERE id IN (SELECT player FROM seals WHERE kind IN (${MAILS}) AND hash = ?)
       OR (id = ? AND id NOT IN (SELECT player FROM seals WHERE kind = 'wspolny')) ORDER BY id`,
      ...[mail ?? '', device],
    )
    for (const { id, rules } of found) if (!rules && (strict || id === device)) this.wipe(id)
    return found.find(({ rules }) => rules)
  }
  // Gracz po numerze albo po nicku, także z małpą na początku. Kto nie przyjął warunków, tego dla innych nie ma.
  named(who: number | string) {
    const [found] = this.sql.all<Player>(
      `SELECT * FROM players WHERE ${typeof who === 'number' ? 'id' : 'handle'} = ? AND nick IS NOT NULL AND rules > 0`,
      typeof who === 'number' ? who : fold(who.replace(/^\s*@/, '')),
    )
    return found && { id: found.id, nick: found.nick!, platform: found.platform }
  }
  // Organizator wpuszcza na to samo urządzenie drugą osobę, na przykład brata.
  shared(id: number, on: boolean) {
    if (on) this.sealed(id, 'wspolny', 'tak')
    else this.sql.all("DELETE FROM seals WHERE player = ? AND kind = 'wspolny'", id)
  }
  // Wejście z platformy. hash to skrót numeru konta, po którym poznajemy konta usunięte w tej rundzie. Jedna osoba ma
  // jedno konto: kto już gra, dostaje nazwę platformy, przez którą ma wejść.
  enter(
    who: Visitor,
    hash: string,
    marks: Marks = {},
  ): { id: number; session: number } | { masz?: string } | 'usuniete' | 'odlaczone' | 'mail' {
    const now = this.clock()
    if (this.gone(hash)) return 'usuniete'
    if (this.parted(hash)) return 'odlaczone'
    // Przez podłączoną platformę wchodzi się na to samo konto. Nick dalej pochodzi z głównej.
    const link = this.linked(who.platform, who.subject)
    if (link) {
      this.refresh(link.player, who, marks)
      this.sql.all('UPDATE players SET seen = ? WHERE id = ?', now, link.player)
      return { id: link.player, session: this.player(link.player)!.session }
    }
    const seal = (id: number) => {
      this.sealed(id, marks.strict ? 'mail' : 'mail-niepewny', marks.mail)
      this.sealed(id, 'siec', marks.net)
    }
    const nick = nickOf(who.nick),
      old = this.sql.all<Player>(
        'SELECT * FROM players WHERE platform = ? AND subject = ?',
        who.platform,
        who.subject,
      )[0]
    const remember = (id: number) => {
      const channel = channelOf(who)
      if (channel === undefined) return
      this.sql.all(
        'INSERT INTO profiles (player,channel) VALUES (?,?) ON CONFLICT(player) DO UPDATE SET channel=excluded.channel',
        id,
        channel,
      )
    }
    if (old) {
      remember(old.id)
      // Gracz zmienił nick na platformie. Wybranego u nas nie ruszamy.
      if (nick && nick !== old.nick && !old.wanted && this.free(nick, old.id))
        this.sql.all('UPDATE players SET nick = ?, handle = ? WHERE id = ?', nick, fold(nick), old.id)
      this.sql.all('UPDATE players SET seen = ? WHERE id = ?', now, old.id)
      seal(old.id)
      return { id: old.id, session: old.session }
    }
    if (marks.strict && !marks.mail) return 'mail'
    // Usunięte konto nie wraca do końca rundy także przez inną platformę.
    if (this.gone(marks.mail ?? '', 'gracz:' + marks.device)) return 'usuniete'
    if (this.parted(marks.mail)) return 'odlaczone'
    const twin = this.twin(marks)
    // Przy niepewnym adresie nie mówimy, gdzie jest tamto konto, bo pytać mógłby ktoś obcy.
    if (twin) return { masz: marks.strict || twin.id === marks.device ? twin.platform : undefined }
    const ok = nick && this.free(nick) ? nick : null
    const [made] = this.sql.all<{ id: number; session: number }>(
      `INSERT INTO players (platform, subject, nick, handle, wanted, born, joined, seen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id, session`,
      ...[
        who.platform,
        who.subject,
        ok,
        ok && fold(ok),
        ok ? null : (nick ?? null),
        who.born ?? null,
        now,
        now,
      ],
    )
    remember(made.id)
    seal(made.id)
    return made
  }
  private gone = (...hashes: string[]) =>
    hashes.some(
      (one) => this.sql.all('SELECT 1 FROM gone WHERE hash = ? AND until > ?', one, this.clock()).length,
    )
  // Od czyjego konta w grze odłączono to konto w tej rundzie.
  private parted = (hash = '') =>
    this.sql.all<{ player: number }>(
      'SELECT player FROM parted WHERE hash = ? AND until > ?',
      hash,
      this.clock(),
    )[0]?.player

  // --- Połączone konta ---

  private linked = (platform: string, subject: string) =>
    this.sql.all<Linked>('SELECT * FROM links WHERE platform = ? AND subject = ?', platform, subject)[0] as
      Linked | undefined
  // Od najdawniej podłączonego.
  private links = (id: number) =>
    this.sql
      .all<Linked>('SELECT * FROM links WHERE player = ? ORDER BY at, platform', id)
      .map((link) => ({ ...link, visible: !!link.visible }))
  // Świeża nazwa kanału i skróty z logowania przez podłączoną platformę.
  private refresh(id: number, who: Visitor, { mail, net, strict }: Marks) {
    const channel = channelOf(who)
    if (channel !== undefined)
      this.sql.all(
        'UPDATE links SET channel = ? WHERE player = ? AND platform = ?',
        channel,
        id,
        who.platform,
      )
    this.sealed(id, (strict ? 'mail.' : 'mail-niepewny.') + who.platform, mail)
    this.sealed(id, 'siec', net)
  }
  // Podłącza konto, którym gracz właśnie zalogował się na innej platformie. Dwóch kont w grze nie łączymy w jedno, bo
  // gracz mógłby wybrać sobie lepszy rachunek.
  attach(
    id: number,
    who: Visitor,
    hash: string,
    marks: Marks = {},
  ): 'polaczone' | 'zajete' | 'druga' | 'usuniete' | 'odlaczone' {
    if (this.gone(hash)) return 'usuniete'
    const left = this.parted(hash)
    if (left && left !== id) return 'odlaczone'
    const main = this.sql.all<Player>(
        'SELECT * FROM players WHERE platform = ? AND subject = ?',
        who.platform,
        who.subject,
      )[0] as Player | undefined,
      link = this.linked(who.platform, who.subject)
    if (main?.id === id) return 'polaczone'
    if (link?.player === id) {
      this.refresh(id, who, marks)
      return 'polaczone'
    }
    // Konto bez przyjętych warunków nigdy nie zagrało, więc ustępuje, tak samo jak przy logowaniu.
    if (link || main?.rules) return 'zajete'
    if ([this.player(id)!, ...this.links(id)].some(({ platform }) => platform === who.platform))
      return 'druga'
    return this.sql.atomic(() => {
      if (main) this.wipe(main.id)
      this.sql.all('DELETE FROM parted WHERE player = ? AND hash IN (?, ?)', id, hash, marks.mail ?? '')
      this.sql.all(
        'INSERT INTO links (platform, subject, player, hash, at) VALUES (?, ?, ?, ?, ?)',
        ...[who.platform, who.subject, id, hash, this.clock()],
      )
      this.refresh(id, who, marks)
      return 'polaczone' as const
    })
  }
  // Odłącza platformę. Zawsze zostaje choć jedna, a gdy znika główna, zastępuje ją podłączona najdawniej. Nick się nie
  // zmienia. Stare sesje gasną, bo mógł je zacząć ktoś, kto wszedł przez tę platformę, więc zwraca numer nowej.
  // own to skrót numeru konta z platformy głównej, bo zna go tylko router.
  detach(
    id: number,
    platform: string,
    own: string,
    banned = false,
  ): { session: number } | 'brak' | 'ostatnia' | 'za-wczesnie' {
    const now = this.clock(),
      links = this.links(id),
      main = this.player(id)!.platform === platform,
      link = links.find((one) => one.platform === platform)
    if (!main && !link) return 'brak'
    if (main && !links.length) return 'ostatnia'
    const heir = main ? links.find(({ at }) => at <= now - SETTLE) : undefined
    if (main && !heir) return 'za-wczesnie'
    const sure = main ? 'mail' : 'mail.' + platform,
      unsure = main ? 'mail-niepewny' : 'mail-niepewny.' + platform,
      [mail] = this.sql.all<{ hash: string }>(
        'SELECT hash FROM seals WHERE player = ? AND kind = ?',
        id,
        sure,
      )
    return this.sql.atomic(() => {
      for (const one of [main ? own : link!.hash, mail?.hash])
        if (one)
          this.sql.all(
            'INSERT OR REPLACE INTO parted VALUES (?, ?, ?)',
            ...[one, id, banned ? now + 365 * DAY : roundAt(now).to],
          )
      this.sql.all('DELETE FROM seals WHERE player = ? AND kind IN (?, ?)', id, sure, unsure)
      if (heir) {
        // Nick zostaje, więc od teraz liczy się jak wybrany u nas.
        this.sql.all(
          'UPDATE players SET platform = ?, subject = ?, born = NULL, wanted = COALESCE(wanted, nick) WHERE id = ?',
          ...[heir.platform, heir.subject, id],
        )
        this.sql.all(
          'INSERT OR REPLACE INTO profiles (player, channel, visible) VALUES (?, ?, ?)',
          ...[id, heir.channel ?? null, +heir.visible],
        )
        for (const kind of ['mail', 'mail-niepewny'])
          this.sql.all(
            'UPDATE seals SET kind = ? WHERE player = ? AND kind = ?',
            ...[kind, id, `${kind}.${heir.platform}`],
          )
        // Znak dawnej platformy stał też w gotowych rankingach.
        this.sql.all('DELETE FROM boards')
      }
      this.sql.all('DELETE FROM links WHERE player = ? AND platform = ?', id, heir ? heir.platform : platform)
      return this.sql.all<{ session: number }>(
        'UPDATE players SET session = session + 1 WHERE id = ? RETURNING session',
        id,
      )[0]
    })
  }
  me(id: number, session: number): Me | undefined {
    const player = this.player(id)
    if (!player || player.session !== session) return
    const now = this.clock()
    if (now - player.seen > DAY) this.sql.all('UPDATE players SET seen = ? WHERE id = ?', now, id)
    const { nick, platform, wanted, rules, joined, hidden } = player
    const { visible, channel } = this.details(player),
      links = this.links(id).map(({ platform, channel, visible, at }) => ({
        ...{ platform, channel: channel ?? undefined, visible, at },
      }))
    return {
      profile: { visible, channel: platform === 'Discord' ? undefined : channel },
      links: links.length ? links : undefined,
      id,
      nick,
      platform,
      wanted: wanted ?? undefined,
      rules,
      joined,
      hidden: !!hidden || undefined,
    }
  }
  private details(player: Player) {
    const [row] = this.sql.all<{ channel: string | null; visible: number }>(
      'SELECT channel,visible FROM profiles WHERE player=?',
      player.id,
    )
    const channel = player.platform === 'Discord' ? player.subject : row?.channel
    return { visible: !!row?.visible, channel: channel ?? undefined }
  }
  // Profile, które gracz pokazuje na swojej karcie.
  profile(id: number) {
    const player = this.player(id)
    if (!player?.nick || player.hidden || !player.rules) return []
    return [
      { platform: player.platform, ...this.details(player) },
      ...this.links(id).map(({ platform, subject, channel, visible }) => ({
        ...{ platform, channel: platform === 'Discord' ? subject : channel, visible },
      })),
    ].flatMap(({ platform, channel, visible }) =>
      visible && channel && socialUrl(platform, channel) ? [{ platform, channel }] : [],
    )
  }
  share(id: number, visible: unknown, handle: unknown, platform: unknown = this.player(id)?.platform) {
    const player = this.player(id)
    if (!player || typeof visible !== 'boolean') return false
    const link = this.links(id).find((one) => one.platform === platform)
    if (!link && platform !== player.platform) return false
    const name = link ? link.platform : player.platform,
      known = link ? (name === 'Discord' ? link.subject : link.channel) : this.details(player).channel
    const channel =
      name === 'YouTube' ? (typeof handle === 'string' ? handle.trim().replace(/^@/, '') : '') : known
    if (visible && (!channel || !socialUrl(name, channel))) return false
    const save = name === 'Discord' || (name === 'YouTube' && !visible) ? null : (channel ?? null)
    if (link)
      this.sql.all(
        'UPDATE links SET channel = ?, visible = ? WHERE player = ? AND platform = ?',
        ...[save, +visible, id, name],
      )
    else
      this.sql.all(
        'INSERT OR REPLACE INTO profiles (player,channel,visible) VALUES (?,?,?)',
        id,
        save,
        +visible,
      )
    return true
  }
  // Nick wybiera się raz: na YouTube zawsze, a na innych platformach tylko wtedy, gdy ten z platformy jest zajęty.
  name(id: number, text: unknown): 'zly' | 'zajety' | 'zastrzezony' | undefined {
    const nick = nickOf(text)
    if (!nick || this.player(id)?.nick !== null) return 'zly'
    if (taken(nick)) return 'zastrzezony'
    if (!this.free(nick, id)) return 'zajety'
    this.sql.all(
      'UPDATE players SET nick = ?, handle = ?, wanted = COALESCE(wanted, ?) WHERE id = ?',
      nick,
      fold(nick),
      nick,
      id,
    )
  }
  accept(id: number, rules: unknown) {
    if (rules !== RULES || !this.player(id)?.nick) return false
    this.sql.all('UPDATE players SET rules = ? WHERE id = ?', RULES, id)
    this.current(id)
    return true
  }
  // Wylogowanie unieważnia ciasteczka na wszystkich urządzeniach.
  quit = (id: number) => void this.sql.all('UPDATE players SET session = session + 1 WHERE id = ?', id)
  // Wszystko, co wiemy o graczu.
  dossier(id: number) {
    const { subject, ...player } = this.player(id)!
    return {
      konto: { ...player, numer: subject, profil: this.details(this.player(id)!) },
      polaczone: this.links(id).map(({ platform, subject, channel, visible, at }) => ({
        ...{ platforma: platform, numer: subject, kanal: channel, widoczny: visible, chwila: at },
      })),
      rachunki: this.sql
        .all<{ round: string; state: string }>('SELECT round, state FROM accounts WHERE player = ?', id)
        .map(({ round, state }) => ({ runda: round, ...(JSON.parse(state) as State) })),
      ruchy: this.sql
        .all<{ trade: string }>('SELECT trade FROM trades WHERE player = ? ORDER BY round, number', id)
        .map(({ trade }) => JSON.parse(trade) as Closed),
      droga: this.sql
        .all<{ round: string } & Entry>('SELECT round, closed, days FROM entries WHERE player = ?', id)
        .map(({ round, closed, days }) => ({ runda: round, zamkniete: closed, dni: days })),
      // Skróty, z których nie da się odczytać ani adresu e-mail, ani adresu łącza.
      skroty: this.sql
        .all<{ kind: string; hash: string; at: number }>(
          'SELECT kind, hash, at FROM seals WHERE player = ? ORDER BY kind',
          id,
        )
        .map(({ kind, hash, at }) => ({ rodzaj: kind, skrot: hash, chwila: at })),
    }
  }
  // Usuwa konto od razu. Do końca rundy zostają same skróty, żeby nikt nie wrócił z czystym rachunkiem, a po banie na
  // czacie zostają na rok, żeby usunięcie konta go nie zdejmowało.
  leave = (id: number, hash: string, banned = false) =>
    this.inLine(async () => {
      const now = this.clock(),
        until = banned ? now + 365 * DAY : roundAt(now).to
      this.sql.atomic(() => {
        // Także podłączone i odłączone platformy, żeby żadna nie była bocznym wejściem.
        const marks = this.sql
          .all<{ hash: string }>(
            `SELECT hash FROM seals WHERE player = ? AND kind IN (${MAILS})
             UNION SELECT hash FROM links WHERE player = ? UNION SELECT hash FROM parted WHERE player = ?`,
            ...[id, id, id],
          )
          .map((one) => one.hash)
        this.wipe(id)
        // Nick stał też w gotowych rankingach.
        this.sql.all('DELETE FROM boards')
        for (const one of [hash, 'gracz:' + id, ...marks])
          this.sql.all('INSERT OR REPLACE INTO gone VALUES (?, ?)', one, until)
      })
    })

  // --- Rachunki ---

  private book(player: number, round = roundAt(this.clock()).id): Book | undefined {
    const [row] = this.sql.all<{ state: string; version: number; closed: number }>(
      'SELECT state, version, closed FROM accounts WHERE round = ? AND player = ?',
      ...[round, player],
    )
    if (!row) return
    const state = JSON.parse(row.state) as State,
      { to } = roundOf(round)
    // Noce dolicza baza, a rachunek dogania ją dopiero przy wczytaniu.
    state.account = billed(state.account, (asset) => Math.min(to, this.known.get(asset)?.at ?? 0))
    return { player, round, state, version: row.version, closed: row.closed }
  }
  // Rachunek na tę rundę. Pierwszego dnia miesiąca powstaje nowy.
  private current(player: number): Book {
    const now = this.clock(),
      round = roundAt(now),
      found = this.book(player, round.id)
    if (found) return found
    const state: State = { account: fresh(round, now), wait: [], done: [], serial: 1, news: [] }
    const book: Book = { player, round: round.id, state, version: 0, closed: 0 }
    this.save(book)
    return book
  }
  // Ostatni rozliczony kurs instrumentu.
  private rate: Mid = ({ id }) => this.known.get(id)?.price
  // Do jakiej chwili baza doliczyła noce na instrumencie.
  private counted = (id: string) => this.known.get(id)?.at
  private save(
    book: Book,
    { shouts }: Pick<ReturnType<typeof writer>, 'shouts'> = { shouts: [] },
    mids = this.rate,
    since = this.counted,
  ) {
    const { player, round, state } = book,
      { account } = state
    for (const trade of [...account.closed].reverse())
      this.sql.all(
        'INSERT OR REPLACE INTO trades VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ...[round, player, book.closed++, trade.asset, +trade.long, trade.at, trade.end, trade.pnl],
        JSON.stringify(trade),
      )
    this.count(player, round, account.closed)
    state.account = { ...account, closed: [] }
    this.sql.all(
      'INSERT OR REPLACE INTO accounts VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ...[player, round, JSON.stringify(state), ++book.version, account.cash, triesOf(account)],
      ...[account.out ?? null, account.open.length + book.closed, book.closed],
    )
    // Do bazy idą tylko wiersze, które się zmieniły.
    const old = new Map(
      this.sql
        .all<Line>(
          'SELECT id, asset, a, b, night, shift, low, high, due FROM positions WHERE player = ? AND round = ?',
          ...[player, round],
        )
        .map((line) => [line.id, line]),
    )
    for (const line of linesOf(state, mids, since)) {
      const before = old.get(line.id)
      old.delete(line.id)
      if (before && (Object.keys(line) as (keyof Line)[]).every((key) => before[key] === line[key])) continue
      this.sql.all(
        'INSERT OR REPLACE INTO positions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ...[
          player,
          line.id,
          round,
          line.asset,
          line.a,
          line.b,
          line.night,
          line.shift,
          line.low,
          line.high,
          line.due,
        ],
      )
    }
    for (const id of old.keys()) this.sql.all('DELETE FROM positions WHERE player = ? AND id = ?', player, id)
    for (const { t, ...move } of shouts)
      this.sql.all('INSERT INTO feed (player, t, move) VALUES (?, ?, ?)', player, t, JSON.stringify(move))
  }

  // Droga do rankingu. Po wejściu do niego nie ma już czego liczyć.
  private entry(player: number, round: string): Entry & { dates: string } {
    const [found] = this.sql.all<Entry & { dates: string }>(
      'SELECT closed, days, dates FROM entries WHERE round = ? AND player = ?',
      ...[round, player],
    )
    return found ?? { closed: 0, days: 0, dates: '' }
  }
  private count(player: number, round: string, closed: Closed[]) {
    const whole = round >= ENTRY.from ? wholes(closed) : []
    if (!whole.length) return
    const old = this.entry(player, round)
    if (!lackOf(round, old)) return
    const dates = new Set([
      ...old.dates.split(' ').filter(Boolean),
      ...whole.map((one) => String(dayOfEnd(one))),
    ])
    this.sql.all(
      'INSERT OR REPLACE INTO entries VALUES (?, ?, ?, ?, ?)',
      ...[round, player, old.closed + whole.length, dates.size, [...dates].join(' ')],
    )
  }

  // Jedno pytanie strony: kim jestem, co nowego na rachunku i co nowego w rankingu. Jedno, bo darmowy serwer liczy
  // każde. Ujemne at znaczy, że ranking nie jest teraz potrzebny.
  state(ticket: Ticket | undefined, version: number, closed: number, at: number) {
    const me = ticket && this.me(...ticket),
      board = at < 0 ? undefined : this.board()
    return {
      me,
      mine: me?.nick && me.rules ? this.mine(me.id, version, closed) : undefined,
      table: board && board.at > at ? board.body : undefined,
    }
  }
  // Polecenie gracza i od razu rachunek po nim.
  async move(ticket: Ticket | undefined, n: string, step: Command, version: number, closed: number) {
    const me = ticket && this.me(...ticket)
    if (!me) return { powod: 'zaloguj' as const }
    const powod = await this.command(me.id, n, step)
    return { powod, mine: this.mine(me.id, version, closed) }
  }

  // Rachunek dla strony. version i closed mówią, co strona już ma. Bez zmian nie wraca nic.
  mine(player: number, version = -1, closed = 0): Mine | undefined {
    if (!this.player(player)?.rules) return
    const book = this.current(player)
    if (book.version === version) return
    const { round, state } = book
    const list = this.sql.all<{ trade: string }>(
      'SELECT trade FROM trades WHERE round = ? AND player = ? AND number >= ? ORDER BY number DESC LIMIT 1000',
      ...[round, player, closed > book.closed ? 0 : closed],
    )
    const before = roundAt(roundOf(round).from - DAY).id
    const [past] = this.sql.all<{ cash: number; trades: number; tries: number; out: number | null }>(
      `SELECT cash, trades, tries, out FROM accounts WHERE round = ? AND player = ?
       AND NOT EXISTS (SELECT 1 FROM positions WHERE player = ? AND round = ?)`,
      ...[before, player, player, before],
    )
    return {
      version: book.version,
      account: { ...state.account, closed: list.map(({ trade }) => JSON.parse(trade) as Closed) },
      ...{ closed: book.closed, wait: state.wait, news: state.news },
      past: past && {
        ...{ round: before, value: past.cash, trades: past.trades, tries: past.tries },
        out: past.out ?? undefined,
        ranked: past.trades > 0 && !lackOf(before, this.entry(player, before)),
      },
    }
  }

  command(player: number, n: string, step: Command): Promise<Refusal | undefined> {
    const now = this.clock(),
      minute = Math.floor(now / MINUTE),
      pace = this.pace.get(player)
    // Liczą się wszystkie polecenia, także odrzucone.
    if (pace?.minute !== minute) this.pace.set(player, { minute, count: 1 })
    else if (++pace.count > LIMITS.pace) return Promise.resolve('limit')
    return this.inLine(async () => {
      if (this.player(player)?.rules !== RULES) return 'warunki'
      let book = this.current(player)
      if (book.state.done.includes(n)) return
      const finish = (pen: ReturnType<typeof writer>): undefined => {
        book.state.done = [n, ...book.state.done].slice(0, 40)
        this.sql.atomic(() => this.save(book, pen))
      }
      if (step.kind === 'again') {
        const next = again(book.state.account, now)
        if (next === book.state.account) return 'brak'
        const pen = writer(book, this.rate)
        pen.set(next)
        pen.shouts.push({ kind: 'again', t: now, count: triesOf(next) })
        book.state.wait = []
        return finish(pen)
      }
      const id = assetIn(step, book.state.account)
      if (!id) return 'brak'
      const asset = assetOf(id)
      // Kurs bierzemy dopiero po otrzymaniu polecenia, więc nikt nie zagra po cenie, która już minęła.
      // Kto chce grać zyskiem, tego pozostałe pozycje też potrzebują świeżego kursu.
      const { open, cash } = book.state.account,
        bold = 'order' in step && step.order.stake > cash,
        held = bold ? open.map((p) => assetOf(p.asset)).filter((other) => awake(other, now)) : []
      // Na żywym rynku ostatnia transakcja przychodzi razem z minutami, które się skończyły, więc nikt nie zamknie ręcznie
      // pozycji, którą wcześniej zamknął stop loss.
      const look =
        quick(asset) && isOpen(asset, now) && (isDeal(step) || step.kind === 'check')
          ? await this.last(asset).catch(() => undefined)
          : undefined
      const moment = this.clock()
      const trade = instant(asset) && (step.kind === 'open' || step.kind === 'close') && step,
        [done, middle] = await Promise.all([
          this.roll([...new Set([asset, ...held])].slice(0, 12), new Map([[id, look?.candles]])),
          trade ? this.middle(asset).catch(() => undefined) : undefined,
        ])
      if (!done.has(id) || (trade && !middle)) return 'gielda'
      if (!this.player(player)) return 'brak'
      // Rozliczenie ceny już zrobiło wszystko, co było do zrobienia.
      if (step.kind === 'check') return
      book = this.current(player)
      const { state } = book,
        { account } = state,
        fresh = step.kind === 'open' || step.kind === 'place'
      if (fresh && account.open.length + account.orders.length + state.wait.length >= LIMITS.items)
        return 'limit'
      const { price, at } = this.known.get(id)!,
        pen = writer(book, this.rate)
      if (instant(asset)) {
        const fair = trade && middle ? fairPrice(trade, account, price, middle) : price
        // Pozycję wycenia ostatnia transakcja. Przy dużej różnicy nowa pozycja od razu straciłaby sporą część wkładu.
        if (step.kind === 'open' && Math.abs(fair / price - 1) * step.order.lever > 0.25) return 'stoi'
        return pen.carry(step, fair, at) ?? finish(pen)
      }
      if (look && timely(asset, look, moment) && isOpen(asset, moment)) {
        const live = writer(book, (other) => (other.id === id ? look.price : this.rate(other))),
          why = live.carry(step, look.price, moment)
        if (why) return why
        live.tidy()
        return finish(live)
      }
      // Kurs z giełdy dociera z opóźnieniem, a prawdziwy gracz mógłby go już znać. Polecenie czeka więc na pierwszą
      // cenę, która powstała po kliknięciu.
      const due = now + lagOf(asset),
        time = this.clock()
      if (isOpen(asset, due)) {
        if (state.wait.length >= LIMITS.wait) return 'limit'
        if (fresh && fitted(account, step.order, this.rate).stake > freeOf(account, this.rate))
          return 'srodki'
        state.wait = [...state.wait, { n, step, asset: id, at: now, due }]
        return finish(pen)
      }
      if (step.kind === 'open' || step.kind === 'close') return 'zamkniete'
      if (isOpen(asset, time) || time - stretch(asset.market!, time).to < 4 * MINUTE) return 'pozniej'
      return pen.carry(step, price, time) ?? finish(pen)
    })
  }

  // --- Kursy ---

  // Pobiera kursy i rozlicza wszystkie rachunki, których dotknęły. Zwraca instrumenty, które się udały.
  // whole to skończone minuty, które serwer już dostał razem z ostatnią transakcją.
  private async roll(list: Asset[], whole = new Map<string, Look['candles'] | undefined>()) {
    const done = new Set<string>(),
      line = list.values()
    const work = async () => {
      for (const asset of line) {
        // Na czym nikt nie gra, to nie ma historii do nadrabiania.
        const inPlay = this.sql.all('SELECT 1 FROM positions WHERE asset = ? LIMIT 1', asset.id).length > 0,
          last = inPlay ? this.known.get(asset.id) : undefined
        try {
          const path = await pathOf(this.source, asset, last, this.clock, whole.get(asset.id))
          this.sql.atomic(() => this.pass(asset, last, path))
          this.known.set(asset.id, path.next)
          done.add(asset.id)
        } catch (error) {
          console.error(JSON.stringify({ instrument: asset.id, blad: String(error) }))
        }
      }
    }
    // Po cztery naraz, żeby giełda nie wzięła tego za atak.
    await Promise.all(Array.from({ length: Math.min(4, list.length) }, work))
    return done
  }
  private pass(asset: Asset, last: Price | undefined, { bars, next }: Path) {
    const { id } = asset
    let from = last?.at ?? next.at,
      close = last?.price ?? next.price,
      round = roundAt(from),
      part: Bar[] = []
    const flush = () => {
      if (!part.length) return
      const low = Math.min(...part.map((bar) => bar.low)),
        high = Math.max(...part.map((bar) => bar.high)),
        touched = this.sql.all<{ player: number }>(
          `SELECT DISTINCT player FROM positions
           WHERE asset = ? AND round = ? AND (low >= ? OR high <= ? OR due <= ?)`,
          // Odrobina zapasu na zaokrąglenia. Zbędne zajrzenie do rachunku niczego nie zmienia.
          ...[id, round.id, low * (1 - 1e-9), high * (1 + 1e-9), part[part.length - 1].t],
        )
      for (const { player } of touched) {
        const book = this.book(player, round.id)!,
          { account, wait } = book.state,
          pen = writer(book, this.rate)
        pen.play(asset, part)
        // Rachunek grający zyskiem dostaje po każdym takim ruchu nowe poziomy, przy których trzeba do niego zajrzeć.
        if (book.state.account !== account || book.state.wait !== wait || account.cash < 0)
          this.save(
            ...([book, pen] as const),
            (other) => (other.id === id ? close : this.rate(other)),
            (other) => (other === id ? from : this.counted(other)),
          )
      }
      part = []
    }
    // Dolicza noce, które minęły do podanej chwili, i przesuwa poziomy wszystkich pozycji jednym zapytaniem.
    const bill = (to: number) => {
      const count = nights(from, to)
      if (count) flush()
      from = to
      if (!count) return
      this.sql.all(
        `UPDATE positions SET a = a - ? * night, low = low + ? * shift, high = high + ? * shift
         WHERE asset = ? AND round = ? AND b IS NOT NULL`,
        ...[count, count, count, id, round.id],
      )
    }
    for (const bar of bars) {
      if (bar.t >= round.to) {
        flush()
        this.sql.all('INSERT OR IGNORE INTO finals VALUES (?, ?, ?)', round.id, id, close)
        round = roundAt(bar.t)
      }
      bill(bar.t)
      part.push(bar)
      close = bar.close
    }
    flush()
    // Rachunki są teraz rozliczone do next.at i dokładnie do tej chwili muszą sięgać ich noce.
    bill(next.at)
    this.sql.all(
      'INSERT OR REPLACE INTO prices VALUES (?, ?, ?, ?, ?, ?)',
      ...[id, next.price, next.at, next.minute, next.high, next.low],
    )
  }

  // Świeże polecenia na żywych rynkach, którym zabrakło transakcji sprzed kilku sekund.
  private hurried = () =>
    this.sql.all<{ player: number; round: string; asset: string }>(
      `SELECT DISTINCT player, round, asset FROM positions WHERE id LIKE '${HASTY}%' AND due > ?`,
      this.clock() - HURRY.until,
    )
  // Za ile obudzić się znowu.
  pause = () => (this.hurried().length ? HURRY.every : MINUTE)
  // Każde wchodzi po pierwszej transakcji, która była po kliknięciu.
  private async hurry() {
    const line = this.hurried(),
      wanted = [...new Set(line.map(({ asset }) => asset))].slice(0, 8).map(assetOf),
      // Naraz, bo w tym czasie czekają polecenia innych graczy.
      looks = await Promise.all(wanted.map((asset) => this.last(asset).catch(() => undefined)))
    for (const [i, asset] of wanted.entries()) {
      const { id } = asset,
        look = looks[i],
        now = this.clock()
      if (!look || !timely(asset, look, now) || !isOpen(asset, now)) continue
      await this.roll([asset], new Map([[id, look.candles]]))
      for (const { player, round } of line.filter(
        (one) => one.asset === id && one.round === roundAt(now).id,
      )) {
        const book = this.book(player, round),
          ready = book?.state.wait.filter((one) => one.asset === id && hasty(one) && one.due <= look.t)
        if (!book || !ready?.length) continue
        const pen = writer(book, (other) => (other.id === id ? look.price : this.rate(other)))
        for (const wait of ready) pen.serve(wait, look.price, now)
        pen.tidy()
        this.sql.atomic(() => this.save(book, pen))
      }
    }
  }
  // Co minutę, a gdy ktoś czeka na transakcję, częściej. Odpowiada, czy jest po co budzić się znowu.
  private ticked = 0
  tick = () =>
    this.inLine(async () => {
      if (this.hurried().length) {
        await this.hurry()
        // Reszta rynku ma swój rytm.
        if (this.clock() - this.ticked < 50_000) return true
      }
      const now = (this.ticked = this.clock()),
        { id: current } = roundAt(now),
        inPlay = this.sql
          .all<{ asset: string }>('SELECT DISTINCT asset FROM positions')
          .map(({ asset }) => assetOf(asset))
      const at = ({ id }: Asset) => this.known.get(id)?.at ?? 0,
        due = inPlay.filter((asset) => awake(asset, now)).sort((a, b) => at(a) - at(b))
      // Darmowy serwer może zadać 50 pytań naraz. Reszta poczeka minutę, a historia i tak nadrobi przerwę.
      const done = await this.roll(due.slice(0, 40))
      this.close(current, now, done)
      this.sweep(now)
      return this.sql.all('SELECT 1 FROM positions LIMIT 1').length > 0
    })
  // Zamyka pozycje z poprzednich rund po ostatnim kursie tamtej rundy.
  private close(current: string, now: number, done: Set<string>) {
    const old = this.sql.all<{ round: string; asset: string }>(
      `SELECT DISTINCT round, asset FROM positions p WHERE round < ?
       AND NOT EXISTS (SELECT 1 FROM finals f WHERE f.round = p.round AND f.asset = p.asset)`,
      current,
    )
    for (const { round, asset } of old) {
      const price = this.known.get(asset)
      // Giełda nie miała kursu tuż po końcu rundy, więc liczy się ostatni znany.
      if (price && now - roundOf(round).to > 5 * MINUTE && (done.has(asset) || !awake(assetOf(asset), now)))
        this.sql.all('INSERT OR IGNORE INTO finals VALUES (?, ?, ?)', round, asset, price.price)
    }
    const left = this.sql.all<{ player: number; round: string }>(
      'SELECT DISTINCT player, round FROM positions WHERE round < ? LIMIT 40',
      current,
    )
    for (const { player, round } of left) {
      const book = this.book(player, round)
      if (!book) {
        this.sql.all('DELETE FROM positions WHERE player = ? AND round = ?', player, round)
        continue
      }
      const { state } = book,
        pen = writer(book, this.rate),
        finals = new Map(
          this.sql
            .all<{ asset: string; price: number }>('SELECT asset, price FROM finals WHERE round = ?', round)
            .map(({ asset, price }) => [asset, price]),
        )
      if (state.account.open.some(({ asset }) => !finals.has(asset))) continue
      for (const { id, asset } of state.account.open) {
        const next = closePosition(state.account, id, finals.get(asset)!, roundOf(round).to, 'round')
        pen.tell({ kind: 'close', trade: next.closed[0] })
        pen.set(next)
      }
      state.account = { ...state.account, orders: [] }
      state.wait = []
      this.sql.atomic(() => this.save(book, pen))
    }
  }
  private swept = 0
  private sweep(now: number) {
    // Raz na godzinę wystarczy.
    if (now - this.swept < 60 * MINUTE) return
    this.swept = now
    this.sql.all('DELETE FROM feed WHERE id <= (SELECT MAX(id) FROM feed) - 300')
    for (const table of ['gone', 'parted']) this.sql.all(`DELETE FROM ${table} WHERE until < ?`, now)
    // Łącza zmieniają się co kilka dni, więc stary skrót niczego już nie mówi.
    this.sql.all("DELETE FROM seals WHERE kind = 'siec' AND at < ?", now - 30 * DAY)
    // Kto nie zaglądał przez rok, tego dane znikają.
    const gone = this.sql.all<{ id: number }>(
      'SELECT id FROM players WHERE seen < ? LIMIT 20',
      now - 365 * DAY,
    )
    for (const { id } of gone)
      for (const [table, key] of [...OWN.map((name) => [name, 'player']), ['players', 'id']])
        this.sql.all(`DELETE FROM ${table} WHERE ${key} = ?`, id)
    // Nick stał też w gotowych rankingach. Policzą się od nowa, już bez niego.
    if (gone.length) this.sql.all('DELETE FROM boards')
  }

  // --- Ranking ---

  // Gotowa tabela jako JSON. Liczy się od nowa najwyżej co kilkanaście sekund, a przy wielu graczach rzadziej,
  // żeby odczyty zmieściły się w darmowym limicie.
  table = (id?: string) => this.board(id)?.body
  private board(id?: string): { at: number; body: string } | undefined {
    const now = this.clock(),
      round = id ?? roundAt(now).id,
      [kept] = this.sql.all<{ at: number; until: number; body: string }>(
        'SELECT at, until, body FROM boards WHERE round = ?',
        round,
      )
    if (kept && kept.until > now) return kept
    const old = round < roundAt(now).id
    const list = this.sql.all<{
      id: number
      nick: string
      platform: string
      cash: number
      tries: number
      out: number | null
      trades: number
      worth: number | null
      busy: number | null
      closed: number
      days: number
    }>(
      `SELECT p.id, p.nick, p.platform, a.cash, a.tries, a.out, a.trades, o.worth, o.busy,
       COALESCE(e.closed, 0) closed, COALESCE(e.days, 0) days
       FROM accounts a JOIN players p ON p.id = a.player
       LEFT JOIN entries e ON e.round = a.round AND e.player = a.player
       LEFT JOIN (
         SELECT s.player, SUM(ROUND(MAX(0, s.a + s.b * COALESCE(f.price, q.price)), 2)) worth, COUNT(*) busy
         FROM positions s LEFT JOIN prices q ON q.asset = s.asset
         LEFT JOIN finals f ON f.round = s.round AND f.asset = s.asset
         WHERE s.round = ? AND s.b IS NOT NULL GROUP BY s.player
       ) o ON o.player = a.player
       WHERE a.round = ? AND a.trades > 0 AND p.hidden = 0`,
      ...[round, round],
    )
    if (old && !list.length) return
    const everyone: Standing[] = list.map(({ out, worth, busy, cash, closed, days, ...row }) => {
      const value = Math.max(0, Math.round((cash + (worth ?? 0)) * 100) / 100)
      return {
        ...{ ...row, value, result: returnOf(value, row.tries), out: out ?? undefined, busy: !!busy },
        entry: { closed, days },
      }
    })
    const rows = everyone.filter(({ entry }) => !lackOf(round, entry)),
      waiting = nearest(everyone.filter(({ entry }) => lackOf(round, entry)))
    // Tak samo jak w przeglądarce: kto wyzerował rachunek, jest na dole, a im wcześniej, tym niżej.
    rows.sort((a, b) =>
      a.out || b.out ? (b.out ?? Infinity) - (a.out ?? Infinity) || b.result - a.result : b.result - a.result,
    )
    const pulse: Table['pulse'] = {}
    let reads = list.length * 5
    if (!old) {
      const sides = this.sql.all<{ asset: string; up: number; down: number; fresh: number }>(
        `SELECT asset, SUM(b > 0) up, SUM(b < 0) down, 0 fresh FROM positions WHERE round = ? AND b IS NOT NULL
         GROUP BY asset`,
        round,
      )
      for (const { asset, up, down } of sides) {
        pulse[asset] = [up, down, 0]
        reads += (up + down) * 3
      }
      for (const { trade } of this.moves(300, now - DAY)) (pulse[trade.asset] ??= [0, 0, 0])[2]++
    }
    const rounds: string[] = []
    for (let { id, from } = roundOf(round); id > FIRST;) {
      ;({ id, from } = roundAt(from - DAY))
      if (this.ranked(id)) rounds.push(id)
    }
    const table: Table = { round, at: now, rows, waiting, pulse, moves: old ? [] : this.shown(60), rounds }
    const body = JSON.stringify(table),
      still = old && !this.sql.all('SELECT 1 FROM positions WHERE round = ? LIMIT 1', round).length
    // Mniej więcej 3 mln odczytów na dobę przy ciągłym oglądaniu.
    const until = still ? Number.MAX_SAFE_INTEGER : now + Math.max(15_000, reads * 30)
    this.sql.all('INSERT OR REPLACE INTO boards VALUES (?, ?, ?, ?)', round, now, until, body)
    return { at: now, body }
  }
  // Czy w tej rundzie ktoś miał miejsce w rankingu.
  private ranked = (round: string) =>
    !!(
      round < ENTRY.from
        ? this.sql.all('SELECT 1 FROM accounts WHERE round = ? AND trades > 0 LIMIT 1', round)
        : this.sql.all(
            'SELECT 1 FROM entries WHERE round = ? AND closed >= ? AND days >= ? LIMIT 1',
            ...[round, ENTRY.closed, ENTRY.days],
          )
    ).length
  private moves = (count: number, since: number) =>
    this.sql
      .all<{ move: string }>('SELECT move FROM feed WHERE t > ? ORDER BY id DESC LIMIT ?', since, count)
      .map(({ move }) => JSON.parse(move) as { kind: string; trade: { asset: string } })
      .filter(({ kind }) => kind === 'open')
  private shown = (count: number): PublicMove[] =>
    this.sql
      .all<{ id: number; who: number; nick: string; platform: string; t: number; move: string }>(
        `SELECT f.id, f.player who, p.nick, p.platform, f.t, f.move FROM feed f JOIN players p ON p.id = f.player
         WHERE p.hidden = 0 ORDER BY f.id DESC LIMIT ?`,
        count,
      )
      .map(({ move, ...rest }) => ({ ...rest, ...(JSON.parse(move) as object) }) as PublicMove)
  // Karta gracza dla innych: pozycje i ruchy, bez jego stop lossów i take profitów.
  card(id: number): Card | undefined {
    const player = this.player(id),
      book = player?.nick && !player.hidden ? this.book(id) : undefined
    if (!player || !book) return
    const { account } = book.state
    return {
      ...{ id, nick: player.nick!, platform: player.platform, since: account.since, cash: account.cash },
      ...{ again: account.again, out: account.out, done: book.closed },
      wins: this.sql.all<{ n: number }>(
        'SELECT COUNT(*) n FROM trades WHERE round = ? AND player = ? AND pnl > 0',
        ...[book.round, id],
      )[0].n,
      open: account.open.map(seen),
      closed: this.sql
        .all<{ trade: string }>(
          'SELECT trade FROM trades WHERE round = ? AND player = ? ORDER BY number DESC LIMIT 40',
          ...[book.round, id],
        )
        .map(({ trade }) => seenClosed(JSON.parse(trade) as Closed)),
      path: this.sql
        .all<{ end: number; pnl: number }>(
          'SELECT end, pnl FROM trades WHERE round = ? AND player = ? ORDER BY number DESC LIMIT ?',
          ...[book.round, id, PATH],
        )
        .map(({ end, pnl }): [number, number] => [end, pnl])
        .reverse(),
    }
  }

  // --- Nadzór, tylko z komputera Daniela ---

  hide(id: number, hidden: boolean) {
    this.sql.all('UPDATE players SET hidden = ? WHERE id = ?', +hidden, id)
    this.sql.all('UPDATE boards SET until = 0')
  }
  // Pary kont, które w tej samej chwili grają przeciwnie na tym samym instrumencie. Jedno z nich zawsze wygrywa,
  // więc tak wygląda gracz z dwoma kontami. Do tego czołówka z wiekiem kont. Decyduje człowiek.
  review(round = roundAt(this.clock()).id) {
    const pairs = this.sql.all<{ a: number; b: number; count: number }>(
      `SELECT x.player a, y.player b, COUNT(*) count FROM trades x JOIN trades y
       ON y.round = x.round AND y.asset = x.asset AND y.long <> x.long AND y.player > x.player
       AND ABS(y.at - x.at) < 90000
       WHERE x.round = ? GROUP BY x.player, y.player HAVING count > 2 ORDER BY count DESC LIMIT 30`,
      round,
    )
    const table = JSON.parse(this.table(round) ?? '{"rows":[]}') as Table
    return {
      runda: round,
      gracze: this.sql.all<{ n: number }>('SELECT COUNT(*) n FROM players')[0].n,
      pary: pairs,
      // Konta, które mogą należeć do jednej osoby. Potwierdzony adres e-mail to pewność, a niepewny adres i to samo
      // łącze tylko poszlaka: tak samo wyglądają domownicy i sieci komórkowe.
      podobne: this.sql.all<{ a: number; b: number; nickA: string | null; nickB: string | null; po: string }>(
        `SELECT x.player a, y.player b, p.nick nickA, q.nick nickB, MAX(x.kind, y.kind) po FROM seals x
         JOIN seals y ON y.hash = x.hash AND y.player > x.player
         JOIN players p ON p.id = x.player JOIN players q ON q.id = y.player
         WHERE x.kind <> 'wspolny' AND y.kind <> 'wspolny' ORDER BY po, a LIMIT 50`,
      ),
      czolowka: table.rows.slice(0, 20).map((row) => {
        const { born, joined, platform } = this.player(row.id)!
        // Ile dni miało konto na platformie, gdy weszło do gry. Kick i YouTube tego nie podają.
        return { ...row, platform, wiekKonta: born ? Math.floor((joined - born) / DAY) : null }
      }),
      ukryci: this.sql.all('SELECT id, nick, platform FROM players WHERE hidden = 1'),
    }
  }
}
