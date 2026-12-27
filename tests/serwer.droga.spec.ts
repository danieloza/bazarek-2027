import { expect, test } from '@playwright/test'
import type { Arena } from '../worker/arena'
import { handle, type Game } from '../worker/router'
import { MINUTE, world } from './serwer.base'

// Prawdziwy router i prawdziwa gra na bazie w pamięci. Podstawione są tylko cztery platformy.
const HOME = 'https://gra.test'
const env = {
  ...{ SESJA: 'sekret', NADZOR: 'haslo', DANE: 'https://kursy.test/api/' },
  ...{ DISCORD_ID: 'd-id', DISCORD_SECRET: 'd-tajne', TWITCH_ID: 't-id', TWITCH_SECRET: 't-tajne' },
  ...{ KICK_ID: 'k-id', KICK_SECRET: 'k-tajne', YOUTUBE_ID: 'y-id', YOUTUBE_SECRET: 'y-tajne' },
}
const token = (body: object) => `x.${Buffer.from(JSON.stringify(body)).toString('base64url')}.y`

function server({ settings = env as Record<string, string> } = {}) {
  const w = world(),
    game = new Proxy({} as Game, {
      get:
        (_, name: keyof Arena) =>
        async (...values: unknown[]) =>
          (w.arena[name] as (...values: unknown[]) => unknown)(...values),
    }),
    asked: { url: string; body: Record<string, string>; headers: Headers }[] = [],
    people: Record<string, object> = {
      'https://discord.com/api/users/@me': { id: '175928847299117063', username: 'ada', email: 'a@x.test' },
      'https://api.twitch.tv/helix/users': {
        data: [{ id: '44', display_name: 'BobTV', created_at: '2013-06-03T19:12:02Z', email: 'b@x.test' }],
      },
      'https://api.kick.com/public/v1/users': { data: [{ user_id: 77, name: 'cyd', email: 'c@x.test' }] },
    }
  let broken = false
  const ask = (async (address: string, init: RequestInit = {}) => {
    const body = Object.fromEntries(new URLSearchParams(String(init.body ?? '')))
    asked.push({ url: String(address), body, headers: new Headers(init.headers) })
    if (broken) return new Response('{}', { status: 400 })
    if (people[address]) return Response.json(people[address])
    if (address.startsWith('https://kursy.test/')) return Response.json({ quotes: {} })
    return Response.json({
      access_token: 'klucz',
      id_token: token({
        sub: '9001',
        aud: 'y-id',
        iss: 'https://accounts.google.com',
        name: 'Prawdziwe Imię',
      }),
    })
  }) as typeof fetch
  // Przeglądarka z ciasteczkami.
  function visitor() {
    const jar = new Map<string, string>()
    const call = async (
      path: string,
      method = 'GET',
      body?: unknown,
      headers: Record<string, string> = {},
    ) => {
      const request = new Request(HOME + path, {
        method,
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        headers: {
          ...(method !== 'GET' && { Origin: HOME }),
          Cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; '),
          ...headers,
        },
      })
      const answer = await handle(request, settings as typeof env, game, ask, w.market.now)
      for (const line of answer.headers.getSetCookie()) {
        const [, name, value] = /^([^=]+)=([^;]*)/.exec(line)!
        expect(line).toMatch(/HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/)
        if (value) jar.set(name, value)
        else jar.delete(name)
      }
      return answer
    }
    const json = async (...args: Parameters<typeof call>) => (await call(...args)).json()
    const enter = async (platform: string, place = '#cfd-gra') => {
      const out = await call(`/api/wejscie/${platform}?dalej=${encodeURIComponent(place)}`),
        url = new URL(out.headers.get('Location')!)
      const back = await call(`/api/powrot/${platform}?code=kod&state=${url.searchParams.get('state')}`)
      return { url, back: back.headers.get('Location') }
    }
    return { jar, call, json, enter }
  }
  return { ...w, asked, people, visitor, breakIt: () => void (broken = true) }
}

test('każda platforma loguje, a serwer nie bierze e-maila ani imienia', async () => {
  const { visitor, asked, sql } = server()
  const seen: Record<string, unknown> = {}
  for (const platform of ['discord', 'twitch', 'kick', 'youtube']) {
    const guest = visitor(),
      { url, back } = await guest.enter(platform)
    expect(back).toBe('/?logowanie=ok#cfd-gra')
    expect(url.searchParams.get('redirect_uri')).toBe(`${HOME}/api/powrot/${platform}`)
    expect(url.searchParams.has('code_challenge')).toBe(platform !== 'twitch')
    const { ja, platformy } = await guest.json('/api/konto/')
    expect(platformy).toEqual(['discord', 'twitch', 'kick', 'youtube'])
    seen[platform] = [ja.nick, ja.platform]
  }
  expect(seen).toEqual({
    ...{ discord: ['ada', 'Discord'], twitch: ['BobTV', 'Twitch'], kick: ['cyd', 'Kick'] },
    youtube: [null, 'YouTube'],
  })
  const kept = JSON.stringify(sql.all('SELECT * FROM players'))
  expect(kept).not.toMatch(/x\.test|Prawdziwe|klucz/)
  expect(kept).toContain('1370286722000')
  // Sekret aplikacji idzie tylko do wymiany kodu.
  for (const { url, body } of asked) expect(!!body.client_secret).toBe(/token$/.test(url))
})

test('kod logowania działa tylko w tej przeglądarce, która zaczęła, i tylko przez 10 minut', async () => {
  const { visitor, market } = server()
  const victim = visitor(),
    thief = visitor()
  const start = async (who: typeof victim) =>
    new URL((await who.call('/api/wejscie/discord')).headers.get('Location')!).searchParams.get('state')
  const state = await start(victim)
  const back = async (who: typeof victim, query: string, platform = 'discord') =>
    (await who.call(`/api/powrot/${platform}?${query}`)).headers.get('Location')
  expect(await back(thief, 'code=kod&state=' + state)).toBe('/?logowanie=wygaslo')
  await start(thief)
  expect(await back(thief, 'code=kod&state=' + state)).toBe('/?logowanie=wygaslo')
  expect(await back(victim, 'code=kod&state=' + state, 'twitch')).toBe('/?logowanie=wygaslo')
  const again = await start(victim)
  expect(await back(victim, 'error=access_denied&state=' + again)).toBe('/?logowanie=przerwane')
  const late = await start(victim)
  market.now += 11 * MINUTE
  expect(await back(victim, 'code=kod&state=' + late)).toBe('/?logowanie=wygaslo')
  expect((await victim.json('/api/konto/')).ja).toBeNull()
})

test('podrobione, cudze i unieważnione ciasteczko nie wpuszcza', async () => {
  const { visitor } = server()
  const ada = visitor()
  await ada.enter('discord')
  const good = ada.jar.get('__Host-gra')!
  const [body, mark] = good.split('.')
  const other = btoa(JSON.stringify([[2, 1], 9e15])).replaceAll('=', '')
  for (const value of [other + '.' + mark, body + '.AAAA', body, body + '.' + mark + '.x', '..', '%%%.%%%']) {
    const thief = visitor()
    thief.jar.set('__Host-gra', value)
    expect((await thief.json('/api/konto/')).ja, value).toBeNull()
  }
  const copy = visitor()
  copy.jar.set('__Host-gra', good)
  expect((await copy.json('/api/konto/')).ja.nick).toBe('ada')
  await ada.call('/api/konto/wyjscie', 'POST', {})
  expect((await copy.json('/api/konto/')).ja).toBeNull()
  expect((await copy.call('/api/cfd/rachunek')).status).toBe(401)
})

test('nick, warunki, ruch i rachunek przez serwer', async () => {
  const { visitor, price } = server()
  const ada = visitor()
  await ada.enter('youtube')
  const order = { asset: 'BTC', long: true, stake: 500, lever: 5 }
  const move = { kind: 'open', n: 'polecenie-1', order }
  expect((await ada.call('/api/cfd/ruch', 'POST', move)).status).toBe(409)
  expect(await ada.json('/api/konto/nick', 'POST', { nick: 'Nitro' })).toEqual({ powod: 'zastrzezony' })
  expect((await ada.json('/api/konto/nick', 'POST', { nick: ' Ada ' })).ja.nick).toBe('Ada')
  expect((await ada.call('/api/konto/warunki', 'POST', { rules: 1 })).status).toBe(409)
  await ada.call('/api/konto/warunki', 'POST', { rules: 2 })
  price('BTC', 60_000)
  // Cena podana przez przeglądarkę niczego nie zmienia.
  const { powod, mine } = await ada.json('/api/cfd/ruch', 'POST', {
    ...move,
    price: 1,
    order: { ...order, entry: 1 },
  })
  expect(powod).toBeUndefined()
  expect(mine.account).toMatchObject({ cash: 9500, open: [{ entry: 60_018 }] })
  expect(await ada.json(`/api/cfd/rachunek?v=${mine.version}&n=0`)).toEqual({ same: true })
  expect((await ada.json('/api/cfd/rachunek')).version).toBe(mine.version)
  // Ranking i kartę widzi także ktoś bez konta.
  const guest = visitor()
  const { rows } = await guest.json('/api/cfd/ranking')
  expect(rows).toMatchObject([{ nick: 'Ada', platform: 'YouTube' }])
  expect((await guest.json('/api/cfd/gracz/' + rows[0].id)).open).toHaveLength(1)
  const file = await ada.call('/api/konto/dane')
  expect(file.headers.get('Content-Disposition')).toContain('attachment')
  expect((await file.json()).konto).toMatchObject({ nick: 'Ada', numer: '9001' })
})

test('usunięcie konta czyści ciasteczko, a powrót tym samym kontem czeka do nowej rundy', async () => {
  const { visitor } = server()
  const ada = visitor()
  await ada.enter('discord')
  expect(await ada.json('/api/konto/', 'DELETE')).toEqual({ ok: true })
  expect(ada.jar.size).toBe(0)
  expect((await visitor().enter('discord')).back).toBe('/?logowanie=usuniete#cfd-gra')
})

test('obca strona, za duże i zepsute zapytania odpadają', async () => {
  const { visitor } = server()
  const ada = visitor()
  await ada.enter('discord')
  await ada.call('/api/konto/warunki', 'POST', { rules: 2 })
  const move = { kind: 'open', n: 'polecenie-1', order: { asset: 'BTC', long: true, stake: 500, lever: 5 } }
  for (const Origin of ['https://zla.test', 'null', 'http://gra.test'])
    expect((await ada.call('/api/cfd/ruch', 'POST', move, { Origin })).status).toBe(403)
  const status = async (body: unknown) => (await ada.call('/api/cfd/ruch', 'POST', body)).status
  expect(await status('{')).toBe(400)
  expect(await status('"x"')).toBe(400)
  expect(await status({ ...move, n: 'x' })).toBe(400)
  expect(await status({ ...move, n: undefined })).toBe(400)
  expect(await status({ ...move, śmieci: 'x'.repeat(5000) })).toBe(400)
  for (const path of [
    '/api/',
    '/api/konto/inne',
    '/api/cfd/gracz/1/2',
    '/api/cfd/gracz/abc',
    '/api/wejscie/facebook',
  ])
    expect((await ada.call(path)).status, path).toBe(404)
  expect((await ada.call('/api/cfd/ranking?runda=../x')).status).toBe(400)
})

test('powrót po logowaniu prowadzi tylko na naszą stronę', async () => {
  const { visitor } = server()
  for (const place of ['//zla.test', 'https://zla.test', '#x"><script>', '#a\r\nSet-Cookie: x=1'])
    expect((await visitor().enter('discord', place)).back).toBe('/?logowanie=ok')
})

test('gdy platforma odmówi, gracz wraca z powodem, a bez kluczy nie ma jej przycisku', async () => {
  const world = server({ settings: { ...env, TWITCH_SECRET: '' } })
  const guest = world.visitor()
  expect((await guest.json('/api/konto/')).platformy).toEqual(['discord', 'kick', 'youtube'])
  expect((await guest.call('/api/wejscie/twitch')).status).toBe(404)
  world.breakIt()
  expect((await guest.enter('discord')).back).toBe('/?logowanie=blad#cfd-gra')
})

test('nadzór działa tylko z hasłem', async () => {
  const { visitor } = server()
  const ada = visitor()
  await ada.enter('discord')
  const as = (Authorization: string) => ({ Authorization })
  for (const key of ['', 'Bearer zle', 'Bearer ', 'haslo'])
    expect((await ada.call('/api/nadzor/przeglad', 'GET', undefined, as(key))).status).toBe(404)
  const report = await ada.json('/api/nadzor/przeglad', 'GET', undefined, as('Bearer haslo'))
  expect(report).toMatchObject({ gracze: 1, pary: [] })
  await ada.call('/api/nadzor/ukryj/1', 'POST', undefined, as('Bearer haslo'))
  expect((await ada.json('/api/nadzor/przeglad', 'GET', undefined, as('Bearer haslo'))).ukryci).toHaveLength(
    1,
  )
  const { NADZOR: _, ...rest } = env
  const none = server({ settings: rest }).visitor()
  expect((await none.call('/api/nadzor/przeglad', 'GET', undefined, as('Bearer undefined'))).status).toBe(404)
})

test('pytanie o kursy idzie dalej bez danych gracza', async () => {
  const { visitor, asked } = server()
  const ada = visitor()
  await ada.enter('discord')
  asked.length = 0
  await ada.call('/api/market-prices?id=CDR&step=60')
  expect(asked).toHaveLength(1)
  expect(asked[0].url).toBe('https://kursy.test/api/market-prices?id=CDR&step=60')
  expect([...asked[0].headers.keys()]).toEqual([])
})
