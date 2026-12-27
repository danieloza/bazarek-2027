import { DurableObject } from 'cloudflare:workers'
import { Arena } from './arena'
import { middleFrom, sourceFrom } from './prices'
import { handle, type Settings } from './router'
import type { Value } from './tables'

type Env = Cloudflare.Env & Settings
const MINUTE = 60_000

// Cała gra mieszka w jednym obiekcie trwałym: jeden rynek, jeden zegar i jedna kolejka poleceń.
export class Gra extends DurableObject<Env> {
  private arena: Arena
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    const { storage } = ctx
    this.arena = new Arena(
      {
        all: <T>(query: string, ...values: Value[]) => storage.sql.exec(query, ...values).toArray() as T[],
        atomic: (job) => storage.transactionSync(job),
      },
      sourceFrom(env.DANE + 'market-prices', env.KRAKEN),
      middleFrom(env.KRAKEN),
    )
  }
  // Router woła metody gry po nazwie. Listę dozwolonych nazw pilnuje typ Game.
  async call(name: string, ...values: unknown[]): Promise<unknown> {
    const job = this.arena[name as keyof Arena] as (...values: unknown[]) => unknown
    const answer = await job.apply(this.arena, values)
    // Zegar chodzi tylko wtedy, gdy ktoś ma otwartą pozycję, zlecenie albo polecenie w kolejce.
    if (/^(move|tick)$/.test(name) && answer !== false && (await this.ctx.storage.getAlarm()) === null)
      await this.ctx.storage.setAlarm(Date.now() + MINUTE)
    return answer
  }
  async alarm() {
    let more = true
    try {
      more = await this.arena.tick()
    } catch (error) {
      console.error(JSON.stringify({ zegar: String(error) }))
    }
    if (more) await this.ctx.storage.setAlarm(Date.now() + MINUTE)
  }
}

// Dane graczy zostają w Unii. Próbny serwer na komputerze tego nie umie, więc tam jest to wyłączone.
function gameOf({ GRA, UNIA }: Env) {
  const space = UNIA === 'nie' ? GRA : GRA.jurisdiction('eu')
  return space.get(space.idFromName('gra'))
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith('/api/')) return env.STRONA.fetch(request)
    const stub = gameOf(env)
    const game = new Proxy({} as Parameters<typeof handle>[2], {
      get:
        (_, name: string) =>
        (...values: unknown[]) =>
          stub.call(name, ...values),
    })
    try {
      return await handle(request, env as unknown as Parameters<typeof handle>[1], game)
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
    await gameOf(env).call('tick')
  },
} satisfies ExportedHandler<Env>
