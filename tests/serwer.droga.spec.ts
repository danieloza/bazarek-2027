import { expect, test } from '@playwright/test'
import { RULES } from '../src/cfd/wire'
import { mailbox, netOf } from '../worker/platforms'
import { handle } from '../worker/router'
import { MINUTE, world } from './serwer.base'
import { around, env } from './serwer.wejscia'

const X = 'https://api.x.com/2/users/me?user.fields=created_at,confirmed_email'
// Prawdziwy router i prawdziwa gra na bazie w pamięci. Podstawione są tylko platformy.
const HOME = 'https://gra.test'
function server({ settings = env as Record<string, string> } = {}) {
  const w = world(),
    { game, chat, ask, asked, people, breakIt } = around(w)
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
      const answer = await handle(request, settings as typeof env, game, chat, ask, w.market.now)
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
  return { ...w, asked, people, visitor, breakIt }
}

test('każda platforma loguje, a serwer nie zapisuje e-maila ani imienia', async () => {
  const { visitor, asked, sql } = server()
  const seen: Record<string, unknown> = {}
  for (const platform of ['discord', 'twitch', 'kick', 'youtube', 'x']) {
    const guest = visitor(),
      { url, back } = await guest.enter(platform)
    expect(back).toBe(`/?logowanie=ok&przez=${platform}#cfd-gra`)
    expect(url.searchParams.get('redirect_uri')).toBe(`${HOME}/api/powrot/${platform}`)
    expect(url.searchParams.has('code_challenge')).toBe(platform !== 'twitch')
    const { ja, platformy } = await guest.json('/api/konto/')
    expect(platformy).toEqual(['discord', 'twitch', 'kick', 'youtube', 'x'])
    seen[platform] = [ja.nick, ja.platform]
  }
  expect(seen).toEqual({
    ...{ discord: ['ada', 'Discord'], twitch: ['BobTV', 'Twitch'], kick: ['cyd', 'Kick'] },
    ...{ youtube: [null, 'YouTube'], x: ['ela_gra', 'X'] },
  })
  const kept = JSON.stringify(
    ['players', 'seals', 'profiles'].map((name) => sql.all('SELECT * FROM ' + name)),
  )
  expect(kept).not.toMatch(/x\.test|Prawdziwe|klucz/)
  // Zostaje skrót, po którym poznajemy tę samą osobę.
  expect(sql.all('SELECT kind FROM seals ORDER BY kind').map(({ kind }) => kind)).toEqual([
    ...['mail', 'mail', 'mail', 'mail', 'mail-niepewny'],
  ])
  expect(kept).toContain('1370286722000')
  // Sekret aplikacji idzie tylko do wymiany kodu.
  for (const { url, body, headers } of asked) {
    const trade = /token$/.test(url),
      header = trade && url.includes('api.x.com')
    expect(!!body.client_secret).toBe(trade && !header)
    expect(headers.get('Authorization')).toBe(
      header ? 'Basic ' + btoa('x-id:x%2Ftajne') : trade ? null : 'Bearer klucz',
    )
  }
})
test('X pytamy o profil raz na logowanie, bo każdy odczyt kosztuje, i bierzemy nazwę z małpą', async () => {
  const { visitor, asked, people } = server(),
    eve = visitor(),
    { url } = await eve.enter('x')
  expect(url.origin + url.pathname).toBe('https://x.com/i/oauth2/authorize')
  expect(url.searchParams.get('scope')).toBe('tweet.read users.read users.email')
  expect(url.searchParams.get('code_challenge_method')).toBe('S256')
  expect(asked.map(({ url }) => url)).toEqual(['https://api.x.com/2/oauth2/token', X])
  // Kod z przeglądarki jest ważny tylko z tajnym słowem, które zna serwer.
  expect(Object.keys(asked[0].body).sort()).toEqual(['code', 'code_verifier', 'grant_type', 'redirect_uri'])
  // Zwykła gra nie pyta już X o nic.
  await eve.json('/api/konto/warunki', 'POST', { rules: RULES })
  await eve.json('/api/konto/')
  await eve.json('/api/cfd/stan')
  expect(asked).toHaveLength(2)
  // Kto ma na X tylko numer telefonu, nie założy konta, bo nie wiadomo, czy już nie gra.
  const { data } = people[X] as { data: object }
  people[X] = { data: { ...data, id: '13', username: 'bez_maila', confirmed_email: undefined } }
  expect((await visitor().enter('x')).back).toBe('/?logowanie=mail&przez=x#cfd-gra')
  // Gdy skończą się środki, X odmawia, a gracz dostaje zwykły komunikat.
  people[X] = { title: 'credits depleted' }
  expect((await visitor().enter('x')).back).toBe('/?logowanie=blad&przez=x#cfd-gra')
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
  expect(await back(thief, 'code=kod&state=' + state)).toBe('/?logowanie=wygaslo&przez=discord')
  await start(thief)
  expect(await back(thief, 'code=kod&state=' + state)).toBe('/?logowanie=wygaslo&przez=discord')
  expect(await back(victim, 'code=kod&state=' + state, 'twitch')).toBe('/?logowanie=wygaslo&przez=twitch')
  const again = await start(victim)
  expect(await back(victim, 'error=access_denied&state=' + again)).toBe('/?logowanie=przerwane&przez=discord')
  const late = await start(victim)
  market.now += 11 * MINUTE
  expect(await back(victim, 'code=kod&state=' + late)).toBe('/?logowanie=wygaslo&przez=discord')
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
  expect(await copy.json('/api/cfd/stan')).toMatchObject({ ja: null, table: { rows: [] } })
  const move = { kind: 'close', id: 'x', n: 'polecenie-1' }
  expect((await copy.call('/api/cfd/ruch', 'POST', move)).status).toBe(401)
})

test('nick, warunki, ruch i rachunek przez serwer', async () => {
  const { visitor, price, wait } = server()
  const ada = visitor()
  await ada.enter('youtube')
  const order = { asset: 'BTC', long: true, stake: 500, lever: 5 }
  const move = { kind: 'open', n: 'polecenie-1', order }
  expect(await ada.json('/api/cfd/ruch', 'POST', move)).toEqual({ powod: 'warunki' })
  expect((await ada.json('/api/cfd/stan')).mine).toBeUndefined()
  expect(await ada.json('/api/konto/nick', 'POST', { nick: 'Nitro' })).toEqual({ powod: 'zastrzezony' })
  expect((await ada.json('/api/konto/nick', 'POST', { nick: ' Ada ' })).ja.nick).toBe('Ada')
  expect((await ada.call('/api/konto/warunki', 'POST', { rules: RULES - 1 })).status).toBe(409)
  await ada.call('/api/konto/warunki', 'POST', { rules: RULES })
  price('BTC', 60_000)
  // Cena podana przez przeglądarkę niczego nie zmienia.
  const { powod, mine } = await ada.json('/api/cfd/ruch', 'POST', {
    ...move,
    price: 1,
    order: { ...order, entry: 1 },
  })
  expect(powod).toBeUndefined()
  expect(mine.account).toMatchObject({ cash: 9500, open: [{ entry: 60_018 }] })
  // Jedno pytanie daje konto, rachunek i ranking, a potem już tylko to, co się zmieniło. Ranking liczy się co 15 s.
  wait(15_000)
  const all = await ada.json('/api/cfd/stan')
  expect(all).toMatchObject({ ja: { nick: 'Ada', rules: RULES }, mine: { version: mine.version } })
  expect(all.table.rows).toHaveLength(1)
  const quiet = await ada.json(`/api/cfd/stan?v=${mine.version}&c=0&r=${all.table.at}`)
  expect(Object.keys(quiet)).toEqual(['ja'])
  expect((await ada.json(`/api/cfd/stan?v=x&c=-3&r=-1`)).mine.version).toBe(mine.version)
  // Ranking i kartę widzi także ktoś bez konta.
  const guest = visitor()
  const { rows } = await guest.json('/api/cfd/ranking')
  expect(rows).toMatchObject([{ nick: 'Ada', platform: 'YouTube' }])
  const card = await guest.json('/api/cfd/gracz/' + rows[0].id)
  expect(card.open).toHaveLength(1)
  // Numer konta na platformie jest tylko dla gracza i organizatora.
  expect(JSON.stringify([rows, card])).not.toContain('9001')
  const file = await ada.call('/api/konto/dane')
  expect(file.headers.get('Content-Disposition')).toContain('attachment')
  expect((await file.json()).konto).toMatchObject({ nick: 'Ada', numer: '9001' })
})

test('usunięcie konta czyści ciasteczko, a powrót tym samym kontem czeka do nowej rundy', async () => {
  const { visitor } = server()
  const ada = visitor()
  await ada.enter('discord')
  expect(await ada.json('/api/konto/', 'DELETE')).toEqual({ ok: true })
  // Zostaje tylko znak urządzenia, żeby nikt nie zaczął od nowa przez inną platformę.
  expect([...ada.jar.keys()]).toEqual(['__Host-kto'])
  expect((await visitor().enter('discord')).back).toBe('/?logowanie=usuniete&przez=discord#cfd-gra')
  expect((await ada.enter('twitch')).back).toBe('/?logowanie=usuniete&przez=twitch#cfd-gra')
})

test('jedna osoba ma jedno konto: ten sam e-mail na innej platformie nie zakłada drugiego', async () => {
  const { visitor, people, sql } = server()
  const ada = visitor()
  await ada.enter('discord')
  await ada.json('/api/konto/warunki', 'POST', { rules: RULES })
  // Telefon nie zna komputera, więc rozstrzyga adres. Inny zapis tej samej skrzynki niczego nie zmienia.
  const [bob] = (people['https://api.twitch.tv/helix/users'] as { data: object[] }).data
  people['https://api.twitch.tv/helix/users'] = { data: [{ ...bob, email: 'A+twitch@X.test' }] }
  const phone = visitor()
  expect((await phone.enter('twitch')).back).toBe('/?logowanie=masz&przez=twitch&konto=discord#cfd-gra')
  expect((await phone.json('/api/konto/')).ja).toBeNull()
  // X podaje ten sam potwierdzony adres, więc też nie otworzy drugiego konta.
  people[X] = { data: { id: '12', username: 'ada_x', confirmed_email: 'a@x.test' } }
  expect((await visitor().enter('x')).back).toBe('/?logowanie=masz&przez=x&konto=discord#cfd-gra')
  expect(sql.all('SELECT id FROM players')).toHaveLength(1)
  // Ta sama platforma dalej wpuszcza, także z nowego urządzenia.
  expect((await phone.enter('discord')).back).toBe('/?logowanie=ok&przez=discord#cfd-gra')
  expect(sql.all('SELECT id FROM players')).toHaveLength(1)
})

test('na urządzeniu, na którym ktoś już gra, nie da się założyć drugiego konta, chyba że organizator pozwoli', async () => {
  const { visitor, sql } = server(),
    desk = visitor()
  await desk.enter('discord')
  const { ja } = await desk.json('/api/konto/warunki', 'POST', { rules: RULES })
  await desk.json('/api/konto/wyjscie', 'POST', {})
  expect((await desk.enter('kick')).back).toBe('/?logowanie=masz&przez=kick&konto=discord#cfd-gra')
  const chief = { Authorization: 'Bearer haslo' }
  expect((await desk.call('/api/nadzor/wspolny/' + ja.id, 'POST', undefined, chief)).status).toBe(200)
  expect((await desk.enter('kick')).back).toBe('/?logowanie=ok&przez=kick#cfd-gra')
  expect(sql.all('SELECT id FROM players')).toHaveLength(2)
})

test('niepotwierdzony adres z Kicka nikomu nie zamyka drogi, ale sam obok istniejącego konta nie przejdzie', async () => {
  const { visitor, people, arena } = server(),
    kick = 'https://api.kick.com/public/v1/users'
  people[kick] = { data: [{ user_id: 77, name: 'cyd', email: 'a@x.test' }] }
  // Ktoś wpisał na Kicku cudzy adres. Właściciel adresu dalej wchodzi, a organizator widzi parę.
  const foe = visitor()
  await foe.enter('kick')
  await foe.json('/api/konto/warunki', 'POST', { rules: RULES })
  const ada = visitor()
  expect((await ada.enter('discord')).back).toBe('/?logowanie=ok&przez=discord#cfd-gra')
  await ada.json('/api/konto/warunki', 'POST', { rules: RULES })
  expect(arena.review().podobne).toEqual([{ a: 1, b: 2, nickA: 'cyd', nickB: 'ada', po: 'mail-niepewny' }])
  // W drugą stronę odmowa nie zdradza, przez co gra właściciel adresu.
  people[kick] = { data: [{ user_id: 78, name: 'dan', email: 'a@x.test' }] }
  expect((await visitor().enter('kick')).back).toBe('/?logowanie=masz&przez=kick#cfd-gra')
  // Usunięcie konta z cudzym adresem też nikogo nie blokuje.
  await foe.json('/api/konto/', 'DELETE')
  expect((await visitor().enter('discord')).back).toBe('/?logowanie=ok&przez=discord#cfd-gra')
})

test('konto bez przyjętych warunków ustępuje temu, którym ktoś naprawdę chce grać', async () => {
  const { visitor, sql } = server(),
    desk = visitor()
  await desk.enter('youtube')
  expect((await desk.enter('discord')).back).toBe('/?logowanie=ok&przez=discord#cfd-gra')
  expect(sql.all('SELECT platform FROM players')).toEqual([{ platform: 'Discord' }])
})

test('cudzy adres wpisany na Kicku nie kasuje konta, które ktoś dopiero zakłada', async () => {
  const { visitor, people, sql } = server(),
    ada = visitor()
  await ada.enter('discord')
  people['https://api.kick.com/public/v1/users'] = { data: [{ user_id: 78, name: 'dan', email: 'a@x.test' }] }
  expect((await visitor().enter('kick')).back).toBe('/?logowanie=ok&przez=kick#cfd-gra')
  expect(sql.all('SELECT nick FROM players ORDER BY id')).toEqual([{ nick: 'ada' }, { nick: 'dan' }])
  const { ja } = await ada.json('/api/konto/warunki', 'POST', { rules: RULES })
  expect(ja).toMatchObject({ nick: 'ada', rules: RULES })
})

test('bez potwierdzonego adresu nie ma nowego konta, a dawne konta wchodzą dalej', async () => {
  const { visitor, people } = server(),
    me = 'https://discord.com/api/users/@me'
  people[me] = { ...people[me], verified: false }
  expect((await visitor().enter('discord')).back).toBe('/?logowanie=mail&przez=discord#cfd-gra')
  people[me] = { ...people[me], verified: true }
  await visitor().enter('discord')
  people[me] = { ...people[me], verified: false }
  expect((await visitor().enter('discord')).back).toBe('/?logowanie=ok&przez=discord#cfd-gra')
})

test('organizator widzi konta z tym samym adresem albo łączem', async () => {
  const w = world(),
    enter = (nick: string, mail: string, net: string) =>
      w.arena.enter({ platform: 'Twitch', subject: nick, nick }, 'n' + nick, { mail, net, strict: true })
  enter('Ada', 'm1', 's1')
  enter('Bob', 'm2', 's1')
  enter('Cyd', 'm3', 's3')
  expect(w.arena.review().podobne).toEqual([{ a: 1, b: 2, nickA: 'Ada', nickB: 'Bob', po: 'siec' }])
  // Po miesiącu skrót łącza znika.
  await w.run(0)
  w.wait(31 * 1440 * MINUTE)
  await w.arena.tick()
  expect(w.arena.review().podobne).toEqual([])
  expect(w.sql.all("SELECT 1 FROM seals WHERE kind = 'mail'")).toHaveLength(3)
})

test('skrzynka i łącze mają jeden zapis', () => {
  // Gmail nie przyjmuje nazw krótszych niż sześć znaków, więc to na pewno niczyj adres.
  for (const same of ['A.da@gmail.com', 'ada+cfd@googlemail.com', ' a.d.a@GMAIL.com '])
    expect(mailbox(same)).toBe('ada@gmail.com')
  expect(mailbox('jan.kowal+x@wp.test')).toBe('jan.kowal@wp.test')
  expect([mailbox(undefined), mailbox('brak')]).toEqual([undefined, undefined])
  expect(netOf('83.12.0.7')).toBe('83.12.0.7')
  expect(netOf('2A02:a31b:0:7::1')).toBe(netOf('2a02:a31b:0:7:aaaa:bbbb:cccc:dddd'))
  expect(netOf('2a02::1')).toBe('2a02:0:0:0')
  expect(netOf(null)).toBeUndefined()
})

test('obca strona, za duże i zepsute zapytania odpadają', async () => {
  const { visitor } = server()
  const ada = visitor()
  await ada.enter('discord')
  await ada.call('/api/konto/warunki', 'POST', { rules: RULES })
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
    expect((await visitor().enter('discord', place)).back).toBe('/?logowanie=ok&przez=discord')
})

test('gdy platforma odmówi, gracz wraca z powodem, a bez kluczy nie ma jej przycisku', async () => {
  const world = server({ settings: { ...env, TWITCH_SECRET: '' } })
  const guest = world.visitor()
  expect((await guest.json('/api/konto/')).platformy).toEqual(['discord', 'kick', 'youtube', 'x'])
  expect((await guest.call('/api/wejscie/twitch')).status).toBe(404)
  world.breakIt()
  expect((await guest.enter('discord')).back).toBe('/?logowanie=blad&przez=discord#cfd-gra')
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

test('raporty spółek też idą dalej bez danych gracza, a kopia zostaje w przeglądarce na dziesięć minut', async () => {
  const { visitor, asked } = server()
  const ada = visitor()
  await ada.enter('discord')
  asked.length = 0
  const answer = await ada.call('/api/company-facts?id=AAPL')
  expect(asked.map(({ url }) => url)).toEqual(['https://kursy.test/api/company-facts?id=AAPL'])
  expect([...asked[0].headers.keys()]).toEqual([])
  expect(answer.headers.get('Cache-Control')).toBe('public, max-age=600')
  // Kursy zmieniają się co chwilę.
  expect((await ada.call('/api/market-prices?more=2')).headers.get('Cache-Control')).toBe('public, max-age=5')
  // Inne funkcje Vercela nie są tą drogą dostępne.
  asked.length = 0
  await ada.call('/api/company-note?id=AAPL')
  expect(asked).toEqual([])
})

test('link do platformy tylko za zgodą, nie z nicku ani z dowolnego adresu', async () => {
  const { visitor, sql } = server()
  const guest = visitor()
  expect((await guest.call('/api/konto/profil', 'POST', { visible: true })).status).toBe(401)
  for (const [key, platform, channel] of [
    ['discord', 'Discord', '175928847299117063'],
    ['twitch', 'Twitch', 'bob_live'],
    ['kick', 'Kick', 'cyd'],
    ['x', 'X', 'ela_gra'],
    ['youtube', 'YouTube', 'testfilm'],
  ] as const) {
    const user = visitor()
    await user.enter(key)
    if (key === 'youtube') await user.json('/api/konto/nick', 'POST', { nick: 'Gracz YT' })
    const { ja } = await user.json('/api/konto/warunki', 'POST', { rules: RULES })
    const view = () => guest.json('/api/cfd/profil/' + ja.id)
    expect(await view()).toBeNull()
    const change = (visible: boolean, channel?: string) =>
      user.json('/api/konto/profil', 'POST', { visible, channel })
    if (key === 'youtube') expect(await change(true, 'https://evil.test')).toEqual({ powod: 'bledne' })
    await change(true, key === 'youtube' ? '@testfilm' : 'podmiana')
    expect(await view()).toEqual({ platform, channel })
    await change(false)
    expect(await view()).toBeNull()
    await change(true, channel)
    await user.call('/api/konto/', 'DELETE')
    expect(await view()).toBeNull()
  }
  expect(sql.all('SELECT * FROM profiles')).toHaveLength(0)
})
