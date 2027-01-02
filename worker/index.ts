import { DurableObject } from 'cloudflare:workers'
import { Arena } from './arena'
import { lastFrom, middleFrom, sourceFrom } from './prices'
import type { ChatNews } from '../src/cfd/wire'
import { sift } from './judge'
import { Room } from './room'
import { handle, type Chat, type Game, type Settings } from './router'
import type { Sql, Value } from './tables'

type Env = Cloudflare.Env & Settings
const MINUTE = 60_000
const sqlOf = (storage: DurableObjectStorage): Sql => ({
  all: <T>(query: string, ...values: Value[]) => storage.sql.exec(query, ...values).toArray() as T[],
  atomic: (job) => storage.transactionSync(job),
})

// Cała gra mieszka w jednym obiekcie trwałym: jeden rynek, jeden zegar i jedna kolejka poleceń.
export class Gra extends DurableObject<Env> {
  private arena: Arena
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.arena = new Arena(
      sqlOf(ctx.storage),
      sourceFrom(env.DANE + 'market-prices', env.KRAKEN),
      middleFrom(env.DANE + 'market-prices', env.KRAKEN),
      lastFrom(env.DANE + 'market-prices'),
    )
  }
  // Router woła metody gry po nazwie. Listę dozwolonych nazw pilnuje typ Game.
  async call(name: string, ...values: unknown[]): Promise<unknown> {
    const job = this.arena[name as keyof Arena] as (...values: unknown[]) => unknown
    const answer = await job.apply(this.arena, values)
    // Zegar chodzi tylko wtedy, gdy ktoś ma otwartą pozycję, zlecenie albo polecenie w kolejce.
    if (/^(move|tick)$/.test(name) && answer !== false) {
      const next = Date.now() + this.arena.pause(),
        set = await this.ctx.storage.getAlarm()
      // Pospieszne polecenie przysuwa budzik.
      if (set === null || set > next) await this.ctx.storage.setAlarm(next)
    }
    return answer
  }
  async alarm() {
    let more = true
    try {
      more = await this.arena.tick()
    } catch (error) {
      console.error(JSON.stringify({ zegar: String(error) }))
    }
    if (more) await this.ctx.storage.setAlarm(Date.now() + this.arena.pause())
  }
}

// Najwięcej okien naraz. Więcej to już nie gracze.
const WINDOWS = 3000
// Wspólny czat. Okna słuchają przez łącza, które nie budzą obiektu, więc pusty czat nic nie kosztuje. Pisanie idzie
// zwykłą drogą, przez router, bo tam za każdym razem sprawdza się, kto pisze.
export class Czat extends DurableObject<Env> {
  private room: Room
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.room = new Room(sqlOf(ctx.storage), (news, to) => this.tell(news, undefined, to))
    // Okno co jakiś czas pyta, czy łącze żyje. Na to odpowiada sam Cloudflare.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('.', '.'))
  }
  async call(name: string, ...values: unknown[]): Promise<unknown> {
    const answer = (this.room[name as keyof Room] as (...values: unknown[]) => unknown)(...values)
    // Zgłoszenie rozpatruje budzik, więc gracz nie czeka na agenta AI, a przerwana praca sama się powtórzy.
    const wait = /^(complain|report|tidy)$/.test(name) ? this.room.pause() : undefined
    if (wait !== undefined) {
      const next = Date.now() + wait,
        set = await this.ctx.storage.getAlarm()
      // Nowe zgłoszenie przysuwa budzik, który czekał na powtórkę poprzedniego.
      if (set === null || set > next) await this.ctx.storage.setAlarm(next)
    }
    return answer
  }
  async alarm() {
    const wait = await sift(this.room, (model, input) =>
      // Model wybiera lista w judge.ts, a nie typ z Cloudflare.
      this.env.AI.run(model as keyof AiModels, input as never),
    )
    if (wait !== undefined) await this.ctx.storage.setAlarm(Date.now() + wait)
  }
  // to: numery graczy, do których idzie prywatna wiadomość. Bez nich słyszą wszystkie okna.
  private tell(news: ChatNews, except?: WebSocket, to?: number[]) {
    const text = JSON.stringify(news)
    for (const window of this.ctx.getWebSockets())
      if (window !== except && (!to || to.includes((window.deserializeAttachment() as number | null) ?? 0)))
        try {
          window.send(text)
        } catch {
          // Okno zamknęło się w tej samej chwili.
        }
  }
  // Ten sam gracz w dwóch oknach to jedna osoba, a każdy gość jest osobno.
  private online(except?: WebSocket) {
    const people = new Set<unknown>()
    for (const window of this.ctx.getWebSockets())
      if (window !== except) people.add((window.deserializeAttachment() as number | null) ?? window)
    return people.size
  }
  async fetch(request: Request) {
    if (this.ctx.getWebSockets().length >= WINDOWS) return new Response(null, { status: 503 })
    const { 0: theirs, 1: ours } = new WebSocketPair(),
      player = Number(request.headers.get('X-Gracz')) || undefined
    this.ctx.acceptWebSocket(ours)
    ours.serializeAttachment(player ?? null)
    const n = this.online()
    ours.send(JSON.stringify({ ...this.room.start(player), online: n } satisfies ChatNews))
    this.tell({ k: 'online', n }, ours)
    return new Response(null, { status: 101, webSocket: theirs })
  }
  // Okno niczego tą drogą nie wysyła.
  async webSocketMessage(window: WebSocket) {
    window.close(1008, 'tylko do słuchania')
  }
  async webSocketClose(window: WebSocket) {
    this.tell({ k: 'online', n: this.online(window) }, window)
  }
  async webSocketError(window: WebSocket) {
    await this.webSocketClose(window)
  }
}

// Dane graczy zostają w Unii. Próbny serwer na komputerze tego nie umie, więc tam jest to wyłączone.
function gameOf({ GRA, UNIA }: Env) {
  const space = UNIA === 'nie' ? GRA : GRA.jurisdiction('eu')
  return space.get(space.idFromName('gra'))
}
function chatOf({ CZAT, UNIA }: Env) {
  const space = UNIA === 'nie' ? CZAT : CZAT.jurisdiction('eu')
  return space.get(space.idFromName('czat'))
}
// Router woła metody po nazwie, a wywołanie idzie do obiektu trwałego.
const far = <T extends object>(
  stub: { call: (name: string, ...values: unknown[]) => Promise<unknown> },
  own?: Partial<T>,
) =>
  new Proxy({} as T, {
    get: (_, name: string) =>
      own?.[name as keyof T] ?? ((...values: unknown[]) => stub.call(name, ...values)),
  })
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith('/api/')) return env.STRONA.fetch(request)
    const room = chatOf(env)
    const chat = far<Chat>(room, {
      // Nagłówki z przeglądarki tu nie dochodzą, więc nikt nie poda się za innego gracza.
      join: (player) =>
        room.fetch('https://czat/', {
          headers: { Upgrade: 'websocket', ...(player && { 'X-Gracz': String(player) }) },
        }) as Promise<Response>,
    })
    try {
      return await handle(
        request,
        env as unknown as Parameters<typeof handle>[1],
        far<Game>(gameOf(env)),
        chat,
      )
    } catch (error) {
      console.error(JSON.stringify({ adres: pathname, blad: String(error) }))
      return new Response('{"powod":"blad"}', {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })
    }
  },
  // Raz dziennie, także gdy nikt nie gra: porządki i pewność, że zegar chodzi.
  async scheduled(_: ScheduledController, env: Env) {
    await Promise.all([gameOf(env).call('tick'), chatOf(env).call('tidy')])
  },
} satisfies ExportedHandler<Env>
