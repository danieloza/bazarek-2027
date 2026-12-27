import type { Arena } from './arena'
import { nickOf } from './arena'
import { keysOf, loginUrl, platforms, whoIs } from './platforms'
import { cookie, cookieOf, random, seal, sha256, stamp, unseal } from './session'
import { stepOf } from './steps'

// Gra po drugiej stronie: w Cloudflare to obiekt trwały, więc każda odpowiedź przychodzi z opóźnieniem.
type Later<T> = {
  [K in keyof T]: T[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never
}
export type Game = Later<
  Pick<
    Arena,
    | 'enter'
    | 'me'
    | 'name'
    | 'accept'
    | 'quit'
    | 'dossier'
    | 'leave'
    | 'mine'
    | 'command'
    | 'table'
    | 'card'
    | 'hide'
    | 'review'
  >
>
export type Settings = {
  // Losowy ciąg do podpisywania ciasteczek.
  SESJA: string
  // Hasło do przeglądu czołówki. Bez niego tej drogi nie ma.
  NADZOR?: string
  // Adres funkcji z kursami na Vercelu.
  DANE: string
}

const DAY = 864e5
const MONTH = 30 * DAY
const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
}
const say = (body: unknown, status = 200, more: HeadersInit = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { ...headers, ...more },
  })
const no = (powod: string, status: number) => say({ powod }, status)
const go = (to: string, cookies: string[]) => {
  const answer = new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store' } })
  for (const one of cookies) answer.headers.append('Set-Cookie', one)
  return answer
}
// Najwyżej 4 KB. Większe zapytanie nie jest z naszej strony.
async function bodyOf(request: Request) {
  if (Number(request.headers.get('Content-Length') ?? 0) > 4096) return
  const text = await request.text()
  if (text.length > 4096) return
  try {
    const value = JSON.parse(text) as unknown
    return typeof value === 'object' && value ? (value as Record<string, unknown>) : undefined
  } catch {
    return
  }
}
const same = async (a: string, b: string) => (await sha256(a)) === (await sha256(b))
// Powrót po logowaniu tylko na naszą stronę i tylko pod kotwicę.
const placeOf = (value: string | null) => (value && /^#[\w-]{0,40}$/.test(value) ? value : '')

export async function handle(
  request: Request,
  env: Settings & Record<string, unknown>,
  game: Game,
  ask: typeof fetch = (...a) => fetch(...a),
  now = Date.now(),
): Promise<Response> {
  const url = new URL(request.url),
    path = url.pathname.replace(/^\/api\//, ''),
    [area, what = '', more, ...rest] = path.split('/'),
    { method } = request,
    route = `${method} ${area}/${what}`,
    safe = url.protocol === 'https:',
    [pass, trip] = safe ? ['__Host-gra', '__Host-droga'] : ['gra', 'droga']
  if (rest.length) return no('nie-ma', 404)
  // Kursy z Yahoo i ceny skórek dla przeglądarki. Pytanie idzie dalej bez żadnych danych gracza.
  if ((area === 'market-prices' || area === 'skin-prices') && !what) {
    if (method !== 'GET') return no('metoda', 405)
    const answer = await ask(env.DANE + area + url.search, { signal: AbortSignal.timeout(12_000) })
    return new Response(answer.body, {
      status: answer.status,
      headers: { ...headers, 'Cache-Control': 'public, max-age=5' },
    })
  }
  if (area === 'nadzor') return watch(request, env, game, what, more)
  // Zmiany przyjmujemy tylko z własnej strony. Obca strona nie ustawi tego nagłówka na nasz adres.
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin) return no('obca-strona', 403)

  const keys = keysOf(env)
  if (route === 'GET wejscie/' + what) {
    if (!keys[what] || more) return no('nie-ma', 404)
    const state = random(),
      verifier = random(48),
      back = `${url.origin}/api/powrot/${what}`,
      note = { platform: what, state, verifier, place: placeOf(url.searchParams.get('dalej')) }
    return go(await loginUrl(what, keys[what].id, back, state, verifier), [
      cookie(trip, await seal(env.SESJA, 'droga', note, now + 600_000), 600, safe),
    ])
  }
  if (route === 'GET powrot/' + what) {
    if (!keys[what] || more) return no('nie-ma', 404)
    const note = await unseal<{ platform: string; state: string; verifier: string; place: string }>(
      ...([env.SESJA, 'droga', cookieOf(request, trip), now] as const),
    )
    const clear = cookie(trip, '', 0, safe),
      home = (why: string) => go(`/?logowanie=${why}${note?.place ?? ''}`, [clear])
    const { code, state, error } = Object.fromEntries(url.searchParams)
    if (!note || note.platform !== what || !state || !(await same(state, note.state))) return home('wygaslo')
    // Gracz nacisnął „Anuluj” na stronie platformy.
    if (error || !code) return home('przerwane')
    try {
      const back = `${url.origin}/api/powrot/${what}`,
        who = await whoIs(what, keys[what], { code, back, verifier: note.verifier }, ask),
        found = await game.enter(
          { platform: platforms[what].name, ...who },
          await stamp(env.SESJA, what + who.subject),
        )
      if (found === 'usuniete') return home('usuniete')
      const ticket = await seal(env.SESJA, 'gra', [found.id, found.session], now + MONTH)
      return go(`/?logowanie=ok${note.place}`, [clear, cookie(pass, ticket, MONTH / 1000, safe)])
    } catch (error) {
      console.error(JSON.stringify({ logowanie: what, blad: String(error) }))
      return home('blad')
    }
  }

  // Ranking i karty graczy widzi każdy.
  if (route === 'GET cfd/ranking' && !more) {
    const round = url.searchParams.get('runda')
    if (round && !/^20\d\d-(0[1-9]|1[0-2])$/.test(round)) return no('bledne', 400)
    const table = await game.table(round ?? undefined)
    return table ? say(table) : no('nie-ma', 404)
  }
  if (route === 'GET cfd/gracz' && /^\d{1,12}$/.test(more ?? '')) {
    const card = await game.card(Number(more))
    return card ? say(card) : no('nie-ma', 404)
  }

  const [id, session] = (await unseal<[number, number]>(env.SESJA, 'gra', cookieOf(request, pass), now)) ?? []
  const me = id && session ? await game.me(id, session) : undefined
  if (route === 'GET konto/' && !more) return say({ ja: me ?? null, platformy: Object.keys(keys) })
  if (!me) return no('zaloguj', 401)

  if (route === 'GET cfd/rachunek' && !more) {
    if (!me.nick || !me.rules) return no('warunki', 409)
    const [version, closed] = ['v', 'n'].map((key) => Number(url.searchParams.get(key) ?? NaN))
    const mine = await game.mine(me.id, ...(version >= 0 && closed >= 0 ? [version, closed] : []))
    return say(mine ?? { same: true })
  }
  if (route === 'GET konto/dane' && !more)
    return say(JSON.stringify(await game.dossier(me.id), null, 2), 200, {
      'Content-Disposition': 'attachment; filename="moje-dane-z-gry.json"',
    })
  if (method === 'GET') return no('nie-ma', 404)

  if (route === 'DELETE konto/' && !more) {
    const subject = (await game.dossier(me.id)).konto.numer,
      key = Object.keys(platforms).find((key) => platforms[key].name === me.platform)!
    await game.leave(me.id, await stamp(env.SESJA, key + subject))
    return say({ ok: true }, 200, { 'Set-Cookie': cookie(pass, '', 0, safe) })
  }
  if (method !== 'POST' || more) return no('nie-ma', 404)
  if (what === 'wyjscie' && area === 'konto') {
    await game.quit(me.id)
    return say({ ok: true }, 200, { 'Set-Cookie': cookie(pass, '', 0, safe) })
  }
  const body = await bodyOf(request)
  if (!body) return no('bledne', 400)
  if (route === 'POST konto/nick') {
    const why = await game.name(me.id, nickOf(body.nick))
    return why ? no(why, 409) : say({ ja: await game.me(me.id, session!) })
  }
  if (route === 'POST konto/warunki')
    return (await game.accept(me.id, body.rules)) ? say({ ok: true }) : no('bledne', 409)
  if (route === 'POST cfd/ruch') {
    const n = body.n,
      step = body.kind === 'again' ? ({ kind: 'again' } as const) : stepOf(body)
    if (typeof n !== 'string' || !/^[\w-]{8,40}$/.test(n) || !step) return no('bledne', 400)
    if (!me.nick || !me.rules) return no('warunki', 409)
    const powod = await game.command(me.id, n, step),
      [version, closed] = [body.v, body.c].map(Number)
    const mine = await game.mine(me.id, ...(version >= 0 && closed >= 0 ? [version, closed] : []))
    return say({ powod, mine })
  }
  return no('nie-ma', 404)
}

// Przegląd czołówki i ukrywanie nicków. Działa tylko z hasłem, które zna komputer Daniela.
async function watch(request: Request, env: Settings, game: Game, what: string, more?: string) {
  const given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1]
  if (!env.NADZOR || !given || !(await same(given, env.NADZOR))) return no('nie-ma', 404)
  if (request.method === 'GET' && what === 'przeglad') return say(await game.review(more))
  if (request.method === 'POST' && /^(ukryj|pokaz)$/.test(what) && /^\d+$/.test(more ?? '')) {
    await game.hide(Number(more), what === 'ukryj')
    return say({ ok: true })
  }
  return no('nie-ma', 404)
}
