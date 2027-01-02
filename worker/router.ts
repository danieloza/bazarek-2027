import { chatActs, chatOrders, doorways, reasons, RULES, threadOrders } from '../src/cfd/wire'
import { nickOf, type Arena, type Ticket } from './arena'
import { keysOf, loginUrl, mailbox, netOf, platforms, whoIs } from './platforms'
import type { Room } from './room'
import { cookie, cookieOf, random, seal, sha256, stamp, unseal } from './session'
import { commandOf } from './steps'

// Gra po drugiej stronie: w Cloudflare to obiekt trwały, więc każda odpowiedź przychodzi z opóźnieniem.
type Later<T> = {
  [K in keyof T]: T[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never
}
export type Game = Later<
  Pick<
    Arena,
    | 'enter'
    | 'attach'
    | 'detach'
    | 'profile'
    | 'share'
    | 'me'
    | 'name'
    | 'accept'
    | 'quit'
    | 'dossier'
    | 'leave'
    | 'state'
    | 'move'
    | 'table'
    | 'card'
    | 'hide'
    | 'shared'
    | 'named'
    | 'review'
  >
>
// Pokój czatu to osobny obiekt trwały, więc tłok na czacie nie spowalnia gry.
export type Chat = Later<
  Pick<
    Room,
    | 'say'
    | 'report'
    | 'order'
    | 'act'
    | 'blocked'
    | 'write'
    | 'threads'
    | 'thread'
    | 'wall'
    | 'door'
    | 'keep'
    | 'complain'
    | 'appeal'
    | 'dismiss'
    | 'look'
    | 'hide'
    | 'show'
    | 'sweep'
    | 'trust'
    | 'dossier'
    | 'banned'
    | 'forget'
  >
> & {
  // Otwiera łącze dla jednego okna. Gość nie ma numeru.
  join: (player?: number) => Promise<Response>
}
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
const YEAR = 365 * DAY
const keyOf = (name: string) => Object.keys(platforms).find((key) => platforms[key].name === name)!
// Droga przez stronę platformy. link ma ją tylko wtedy, gdy gracz podłącza nową platformę do swojego konta.
type Trip = { platform: string; state: string; verifier: string; place: string; link?: Ticket }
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
const count = (value: unknown, usual: number) => {
  const n = value === null || value === undefined || value === '' ? NaN : Number(value)
  return Number.isSafeInteger(n) ? n : usual
}
// Co strona już ma: wersja rachunku i liczba zamkniętych ruchów. Bez obu dostaje całość.
function known(from: { get: (key: string) => unknown }): [version: number, closed: number] {
  const [version, closed] = ['v', 'c'].map((key) => count(from.get(key), -1))
  return version >= 0 && closed >= 0 ? [version, closed] : [-1, 0]
}
const same = async (a: string, b: string) => (await sha256(a)) === (await sha256(b))
// Którym kontem ktoś ostatnio grał na tym urządzeniu. Wylogowanie tego nie zmienia.
async function deviceOf({ SESJA }: Settings, request: Request, [known, pass]: string[], now: number) {
  const id = await unseal<number>(SESJA, 'kto', cookieOf(request, known), now)
  return id ?? (await unseal<Ticket>(SESJA, 'gra', cookieOf(request, pass), now))?.[0]
}
// Powrót po logowaniu tylko na naszą stronę i tylko pod kotwicę.
const placeOf = (value: string | null) => (value && /^#[\w-]{0,40}$/.test(value) ? value : '')

export async function handle(
  request: Request,
  env: Settings & Record<string, unknown>,
  game: Game,
  chat: Chat,
  ask: typeof fetch = (...a) => fetch(...a),
  now = Date.now(),
): Promise<Response> {
  const url = new URL(request.url),
    path = url.pathname.replace(/^\/api\//, ''),
    [area, what = '', more, ...rest] = path.split('/'),
    { method } = request,
    route = `${method} ${area}/${what}`,
    safe = url.protocol === 'https:',
    // Bilet gracza, droga przez platformę i konto, którym ktoś grał na tym urządzeniu.
    [pass, trip, kept] = safe ? ['__Host-gra', '__Host-droga', '__Host-kto'] : ['gra', 'droga', 'kto']
  if (rest.length) return no('nie-ma', 404)
  // Kursy z Yahoo, ceny skórek i raporty spółek dla przeglądarki. Pytanie idzie dalej bez żadnych danych gracza.
  if (['market-prices', 'skin-prices', 'company-facts'].includes(area) && !what) {
    if (method !== 'GET') return no('metoda', 405)
    const answer = await ask(env.DANE + area + url.search, { signal: AbortSignal.timeout(12_000) })
    return new Response(answer.body, {
      status: answer.status,
      // Raport spółki zmienia się raz na kwartał, a kurs co chwilę.
      headers: {
        ...headers,
        'Cache-Control': `public, max-age=${area === 'company-facts' && answer.ok ? 600 : 5}`,
      },
    })
  }
  if (area === 'nadzor') return watch(request, env, game, chat, what, more)
  // Zmiany przyjmujemy tylko z własnej strony. Obca strona nie ustawi tego nagłówka na nasz adres.
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin) return no('obca-strona', 403)

  const keys = keysOf(env)
  // Adres strony platformy i ciasteczko, po którym poznamy powrót.
  const trek = async (platform: string, place: string | null, link?: Ticket) => {
    const note: Trip = { platform, state: random(), verifier: random(48), place: placeOf(place), link }
    return {
      to: await loginUrl(platform, keys[platform].id, {
        ...{ ...note, back: `${url.origin}/api/powrot/${platform}` },
      }),
      mark: cookie(trip, await seal(env.SESJA, 'droga', note, now + 600_000), 600, safe),
    }
  }
  if (route === 'GET wejscie/' + what) {
    if (!keys[what] || more) return no('nie-ma', 404)
    const { to, mark } = await trek(what, url.searchParams.get('dalej'))
    return go(to, [mark])
  }
  if (route === 'GET powrot/' + what) {
    if (!keys[what] || more) return no('nie-ma', 404)
    const note = await unseal<Trip>(env.SESJA, 'droga', cookieOf(request, trip), now)
    const clear = cookie(trip, '', 0, safe),
      address = (why: string, more = '') =>
        `/?${note?.link ? 'polaczenie' : 'logowanie'}=${why}&przez=${what}${more}${note?.place ?? ''}`,
      home = (why: string, more?: string) => go(address(why, more), [clear])
    const { code, state, error } = Object.fromEntries(url.searchParams)
    if (!note || note.platform !== what || !state || !(await same(state, note.state))) return home('wygaslo')
    // Gracz nacisnął „Anuluj” na stronie platformy.
    if (error || !code) return home('przerwane')
    // Podłączyć platformę może tylko ten, kto zaczął, i tylko dopóki jest zalogowany.
    if (note.link) {
      const own = await unseal<Ticket>(env.SESJA, 'gra', cookieOf(request, pass), now)
      if (String(own) !== String(note.link) || !(await game.me(...note.link))) return home('wygaslo')
    }
    try {
      const back = `${url.origin}/api/powrot/${what}`,
        { mail, ...who } = await whoIs(what, keys[what], { code, back, verifier: note.verifier }, ask),
        // Dalej idą już tylko skróty. Bez sekretu serwera nie da się sprawdzić nawet, czy pasują do zgadywanego adresu.
        mark = async (kind: string, value?: string) =>
          value ? stamp(env.SESJA, kind + '.' + value) : undefined,
        visitor = { platform: platforms[what].name, ...who },
        hash = await stamp(env.SESJA, what + who.subject),
        marks = {
          mail: await mark('mail', mailbox(mail)),
          net: await mark('siec', netOf(request.headers.get('CF-Connecting-IP'))),
          device: await deviceOf(env, request, [kept, pass], now),
          strict: platforms[what].strict,
        }
      if (note.link) return home(await game.attach(note.link[0], visitor, hash, marks))
      const found = await game.enter(visitor, hash, marks)
      if (typeof found === 'string') return home(found)
      if (!('id' in found)) return home('masz', found.masz && '&konto=' + keyOf(found.masz))
      const ticket = await seal(env.SESJA, 'gra', [found.id, found.session], now + MONTH)
      return go(address('ok'), [
        ...[clear, cookie(pass, ticket, MONTH / 1000, safe)],
        cookie(kept, await seal(env.SESJA, 'kto', found.id, now + YEAR), YEAR / 1000, safe),
      ])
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
  if (route === 'GET cfd/profil' && /^\d{1,12}$/.test(more ?? ''))
    return say(await game.profile(Number(more)))
  if (route === 'GET cfd/gracz' && /^\d{1,12}$/.test(more ?? '')) {
    const card = await game.card(Number(more))
    return card ? say(card) : no('nie-ma', 404)
  }

  const ticket = await unseal<Ticket>(env.SESJA, 'gra', cookieOf(request, pass), now)
  // Najczęstsze zapytania idą do gry raz, bo darmowy serwer liczy każde.
  if (route === 'GET cfd/stan' && !more) {
    const { me, mine, table } = await game.state(
      ticket,
      ...known(url.searchParams),
      count(url.searchParams.get('r'), 0),
    )
    // Ranking jest już gotowym tekstem.
    const parts = [`"ja":${JSON.stringify(me ?? null)}`]
    if (mine) parts.push('"mine":' + JSON.stringify(mine))
    if (table) parts.push('"table":' + table)
    return say(`{${parts}}`)
  }
  if (route === 'POST cfd/ruch') {
    const body = await bodyOf(request),
      step = commandOf(body)
    if (!body || !step || typeof body.n !== 'string' || !/^[\w-]{8,40}$/.test(body.n))
      return no('bledne', 400)
    const done = await game.move(ticket, body.n, step, ...known(new Map(Object.entries(body))))
    return say(done, done.powod === 'zaloguj' ? 401 : 200)
  }
  // Przeglądarka nie pilnuje, z czyjej strony otwiera się łącze, więc pilnuje tego serwer.
  if (route === 'GET czat/' && !more) {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return no('lacze', 426)
    if (request.headers.get('Origin') !== url.origin) return no('obca-strona', 403)
    return chat.join((ticket && (await game.me(...ticket)))?.id)
  }
  const me = ticket && (await game.me(...ticket))
  if (route === 'GET konto/' && !more) {
    // Kto wszedł przed wprowadzeniem tego ciasteczka, dostaje je teraz.
    const mark = me && !cookieOf(request, kept) && (await seal(env.SESJA, 'kto', me.id, now + YEAR))
    return say(
      ...([{ ja: me ?? null, platformy: Object.keys(keys) }, 200] as const),
      mark ? { 'Set-Cookie': cookie(kept, mark, YEAR / 1000, safe) } : {},
    )
  }
  if (!me) return no('zaloguj', 401)

  if (route === 'GET konto/dane' && !more)
    return say(
      JSON.stringify({ ...(await game.dossier(me.id)), czat: await chat.dossier(me.id) }, null, 2),
      200,
      {
        'Content-Disposition': 'attachment; filename="moje-dane-z-gry.json"',
      },
    )
  // Prywatne wiadomości widzą tylko te dwie osoby, a listę zablokowanych tylko moderatorzy.
  if (route === 'GET czat/listy' && !more) return say(await chat.threads(me.id))
  if (route === 'GET czat/listy' && /^\d{1,12}$/.test(more ?? ''))
    return say(await chat.thread(me.id, Number(more)))
  if (route === 'GET czat/blokady' && !more) {
    const list = await chat.blocked(me.id)
    return list ? say({ blokady: list }) : no('nie-wolno', 403)
  }
  if (method === 'GET') return no('nie-ma', 404)

  // Skrót numeru konta z platformy głównej.
  const own = async () => stamp(env.SESJA, keyOf(me.platform) + (await game.dossier(me.id)).konto.numer)
  if (route === 'DELETE konto/' && !more) {
    const hash = await own()
    await game.leave(me.id, hash, await chat.forget(me.id))
    return say({ ok: true }, 200, { 'Set-Cookie': cookie(pass, '', 0, safe) })
  }
  if (method !== 'POST' || more) return no('nie-ma', 404)
  if (what === 'wyjscie' && area === 'konto') {
    await game.quit(me.id)
    return say({ ok: true }, 200, { 'Set-Cookie': cookie(pass, '', 0, safe) })
  }
  const body = await bodyOf(request)
  if (!body) return no('bledne', 400)
  if (area === 'czat' && /^(wpis|list|moderacja)$/.test(what)) {
    if (!me.nick || me.rules !== RULES) return say({ powod: 'warunki' })
    const own = { id: me.id, nick: me.nick, platform: me.platform }
    if (me.hidden) return say({ powod: 'cisza' })
    if (what === 'wpis') return say(await chat.say(own, body.text, count(body.na, 0)))
    // Do kogo albo o kim to jest: numer z karty gracza albo nick z komendy.
    const other =
      typeof body.nick === 'string' ? body.nick.slice(0, 80) : body.gracz ? count(body.gracz, 0) : undefined
    const face = other === undefined ? undefined : await game.named(other)
    if (what === 'list') return say(face ? await chat.write(own, face, body.text) : { powod: 'nie-ma' })
    const act = chatActs.find((one) => one === body.co)
    if (!act) return no('bledne', 400)
    if (other !== undefined && !face) return say({ powod: 'nie-ma' })
    return say(await chat.act(own, act, face, count(body.ile, 0)))
  }
  if (route === 'POST czat/mur') {
    const wall = count(body.gracz, -1)
    if (wall < 1 || typeof body.jest !== 'boolean') return no('bledne', 400)
    await chat.wall(me.id, wall, body.jest, await game.named(wall))
    return say({ ok: true })
  }
  // Skrzynka: kto może pisać, wyciszenie i usunięcie rozmowy u siebie oraz prośba, żeby bana sprawdził człowiek.
  if (route === 'POST czat/drzwi') {
    const kto = doorways.find((one) => one === body.kto)
    return kto && (await chat.door(me.id, kto)) ? say({ ok: true }) : no('bledne', 400)
  }
  if (route === 'POST czat/rozmowa') {
    const co = threadOrders.find((one) => one === body.co),
      other = count(body.gracz, 0)
    if (!co || other < 1) return no('bledne', 400)
    return (await chat.keep(me.id, other, co)) ? say({ ok: true }) : no('nie-ma', 404)
  }
  if (route === 'POST czat/odwolanie')
    return (await chat.appeal(me.id)) ? say({ ok: true }) : no('nie-ma', 404)
  if (area === 'czat') {
    const id = count(body.id, 0)
    if (id < 1) return no('bledne', 400)
    if (what === 'skarga' || what === 'zgloszenie') {
      const reason = reasons.find((one) => one === body.powod)
      if (!reason) return no('bledne', 400)
      return say(await (what === 'skarga' ? chat.complain : chat.report)(me.id, id, reason))
    }
    const co = chatOrders.find((one) => one === body.co)
    if (what === 'porzadek' && co)
      return (await chat.order(me.id, id, co)) ? say({ ok: true }) : no('nie-wolno', 403)
    return no('bledne', 400)
  }
  // Podłączanie zaczyna się zwykłym zapytaniem, a nie linkiem. Inaczej obca strona mogłaby podsunąć graczowi link i
  // podłączyć do jego gry cudze konto.
  if (route === 'POST konto/polacz') {
    const key = String(body.platforma)
    if (!Object.hasOwn(keys, key)) return no('nie-ma', 404)
    const { to, mark } = await trek(key, '#panel', ticket)
    return say({ adres: to }, 200, { 'Set-Cookie': mark })
  }
  if (route === 'POST konto/odlacz') {
    const platform = String(body.platforma),
      hash = platform === me.platform ? await own() : '',
      done = await game.detach(me.id, platform, hash, await chat.banned(me.id))
    if (typeof done === 'string') return no(done, 409)
    // To urządzenie zostaje zalogowane, a wszystkie inne nie.
    const next: Ticket = [me.id, done.session]
    return say({ ja: await game.me(...next) }, 200, {
      'Set-Cookie': cookie(pass, await seal(env.SESJA, 'gra', next, now + MONTH), MONTH / 1000, safe),
    })
  }
  if (route === 'POST konto/profil') {
    if (!(await game.share(me.id, body.visible, body.channel, body.platforma))) return no('bledne', 400)
    return say({ ja: await game.me(...ticket) })
  }
  if (route === 'POST konto/nick') {
    const why = await game.name(me.id, nickOf(body.nick))
    return why ? no(why, 409) : say({ ja: await game.me(...ticket) })
  }
  if (route === 'POST konto/warunki')
    return (await game.accept(me.id, body.rules)) ? say({ ja: await game.me(...ticket) }) : no('bledne', 409)
  return no('nie-ma', 404)
}

// Przegląd czołówki i czatu, ukrywanie nicków i wpisów. Działa tylko z hasłem, które zna komputer Daniela.
async function watch(request: Request, env: Settings, game: Game, chat: Chat, what: string, more?: string) {
  const given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1]
  if (!env.NADZOR || !given || !(await same(given, env.NADZOR))) return no('nie-ma', 404)
  if (request.method === 'GET' && what === 'przeglad') return say(await game.review(more))
  if (request.method === 'GET' && what === 'czat') return say(await chat.look())
  if (request.method !== 'POST' || !/^\d+$/.test(more ?? '')) return no('nie-ma', 404)
  const id = Number(more)
  if (what === 'ukryj' || what === 'pokaz') {
    await game.hide(id, what === 'ukryj')
    if (what === 'ukryj') await chat.sweep(id)
  } else if (what === 'wspolny' || what === 'osobny') await game.shared(id, what === 'wspolny')
  else if (what === 'schowaj') await chat.hide(id)
  else if (what === 'przywroc') await chat.show(id)
  else if (what === 'umorz') {
    if (!(await chat.dismiss(id))) return no('nie-ma', 404)
  } else if (what === 'moderator' || what === 'gracz' || what === 'wlasciciel')
    await chat.trust(id, what === 'wlasciciel' ? 2 : what === 'moderator' ? 1 : 0)
  else if (what === 'cisza' || what === 'glos' || what === 'ban' || what === 'odban') {
    const days = count(new URL(request.url).searchParams.get('dni'), 1),
      face = await game.named(id)
    if (!face) return no('nie-ma', 404)
    await chat.act(undefined, what, face, 1440 * 60 * Math.min(Math.max(days, 1), 365))
  } else return no('nie-ma', 404)
  return say({ ok: true })
}
