import { expect, test } from '@playwright/test'
import { RULES, type ChatNews } from '../src/cfd/wire'
import { LIMITS, Room } from '../worker/room'
import { HOUR, memory, MINUTE, TUESDAY, world } from './serwer.base'
import { around, env } from './serwer.wejscia'
import { handle } from '../worker/router'

const DAY = 24 * HOUR
// Pokój z własnym zegarem. heard to wszystko, co poszło do otwartych okien czatu.
function hall() {
  const time = { now: TUESDAY },
    heard: ChatNews[] = [],
    sql = memory(),
    room = new Room(
      sql,
      (news) => heard.push(news),
      () => time.now,
    )
  const who = (id: number, nick = 'gracz' + id, platform = 'Twitch') => ({ id, nick, platform })
  return {
    ...{ room, sql, heard, time, who },
    wait: (ms: number) => void (time.now += ms),
    // Wpis, który na pewno wchodzi: każdy czeka tyle, ile trzeba.
    say(id: number, text: string) {
      time.now += LIMITS.pace
      const { post, powod } = room.say(who(id), text)
      if (!post) throw Error(powod)
      return post
    },
    texts: () => room.start().posts.map((post) => post.text),
  }
}

test('wpis widzą wszyscy, w kolejności, z nickiem i platformą', () => {
  const { room, heard, say, who } = hall()
  say(1, 'siema')
  const { post } = room.say(who(2, 'Bob', 'Kick'), '  no   hej ')
  expect(post).toEqual({
    id: 2,
    who: 2,
    nick: 'Bob',
    platform: 'Kick',
    text: 'no hej',
    t: TUESDAY + LIMITS.pace,
  })
  expect(room.start().posts.map(({ nick, text }) => [nick, text])).toEqual([
    ['gracz1', 'siema'],
    ['Bob', 'no hej'],
  ])
  expect(heard).toEqual([
    { k: 'post', post: expect.objectContaining({ text: 'siema' }) },
    { k: 'post', post },
  ])
})

test('kto pisze za szybko, czeka, a pozostali piszą dalej', () => {
  const { room, who, wait } = hall()
  expect(room.say(who(1), 'raz').post).toBeTruthy()
  wait(1000)
  expect(room.say(who(1), 'dwa')).toEqual({ powod: 'wolniej', za: LIMITS.pace - 1000 })
  expect(room.say(who(2), 'ja mogę').post).toBeTruthy()
  wait(LIMITS.pace - 1000)
  expect(room.say(who(1), 'dwa').post).toBeTruthy()
  // Nawet równe tempo ma granicę na minutę.
  for (let i = 2; i < LIMITS.minute; i++) {
    wait(LIMITS.pace)
    expect(room.say(who(1), 'wpis ' + i).post, String(i)).toBeTruthy()
  }
  wait(LIMITS.pace)
  const { powod, za } = room.say(who(1), 'o jeden za dużo')
  expect(powod).toBe('wolniej')
  wait(za!)
  expect(room.say(who(1), 'już można').post).toBeTruthy()
})

test('linki nie przechodzą, a zwykłe zdania z kropką tak', () => {
  const { room, say, who, wait } = hall()
  for (const text of [
    'wbijaj na https://zysk.example/abc',
    'www.zysk.example',
    'discord.gg/abc',
    'wejdź na szybkizysk.pl teraz',
    'SZYBKIZYSK.COM',
    'bit.ly/x',
    't.me/kanal',
    'hxxp://zysk.example',
    'zysk . com',
    'zysk(.)com',
  ]) {
    wait(MINUTE)
    expect(room.say(who(1), text), text).toEqual({ powod: 'linki' })
  }
  for (const text of [
    'Kupiłem.Teraz czekam',
    'BTC po 50.183,20 i jadę',
    'long x20... to się uda?',
    'np. Orlen itd. zobaczymy',
    'wykres 1.5x lepszy',
    'nie.to nie tak',
  ])
    expect(say(1, text).text, text).toBe(text)
})

test('puste, za długie, powtórzone i wyzywające wpisy odpadają', () => {
  const { room, who, wait, say } = hall()
  const no = (text: unknown) => (wait(10_000), room.say(who(1), text).powod)
  for (const text of ['', '   ', '\u200b\u202e', null, 7, {}]) expect(no(text)).toBe('pusto')
  expect(no('a'.repeat(LIMITS.length + 1))).toBe('dlugie')
  expect(say(1, 'ą'.repeat(LIMITS.length)).text).toHaveLength(LIMITS.length)
  say(1, 'To samo')
  expect(no('to  samo')).toBe('powtorka')
  wait(MINUTE)
  expect(room.say(who(1), 'to samo').post).toBeTruthy()
  expect(no('idź się zabij się')).toBe('slowa')
  expect(no('ty CZ4RNUCHU')).toBe('slowa')
  // Znaki, które psułyby układ albo odwracały tekst, znikają, a emoji zostają całe.
  expect(say(1, 'a\u202eb\nc 👨‍👩‍👧 ❤️').text).toBe('ab c 👨‍👩‍👧 ❤️')
  expect(say(1, 'z' + '\u0301'.repeat(40)).text.length).toBeLessThan(5)
})

test('trzy zgłoszenia od różnych graczy chowają wpis, a wpis moderatora zostaje', () => {
  const { room, say, texts, heard } = hall()
  const bad = say(1, 'brzydki wpis')
  say(2, 'zwykły')
  for (let i = 0; i < 5; i++) room.report(3, bad.id, 'spam')
  // Zgłoszenie własnego wpisu się nie liczy, więc to dopiero dwa głosy.
  expect(room.report(1, bad.id, 'spam')).toEqual({ powod: 'nie-ma' })
  room.report(4, bad.id, 'nekanie')
  expect(texts()).toEqual(['brzydki wpis', 'zwykły'])
  room.report(5, bad.id, 'spam')
  expect(texts()).toEqual(['zwykły'])
  expect(heard.at(-1)).toEqual({ k: 'gone', ids: [bad.id] })
  room.trust(9, 1)
  const mine = say(9, 'spokojnie')
  for (const id of [1, 2, 3, 4]) room.report(id, mine.id, 'inne')
  expect(texts()).toContain('spokojnie')
  // Organizator widzi schowane razem z liczbą zgłoszeń i może je przywrócić.
  expect(room.look().wpisy.find((post) => post.id === bad.id)).toMatchObject({
    zgloszenia: 3,
    schowany: true,
  })
  room.show(bad.id)
  expect(texts()[0]).toBe('brzydki wpis')
})

test('moderator chowa wpis i wycisza gracza, a zwykły gracz nie', () => {
  const { room, say, texts, who, wait, heard } = hall()
  room.trust(9, 1)
  const [a, b] = [say(1, 'pierwszy'), say(1, 'drugi')]
  expect(room.order(2, a.id, 'ukryj')).toBe(false)
  expect(texts()).toHaveLength(2)
  expect(room.order(9, a.id, 'ukryj')).toBe(true)
  expect(texts()).toEqual(['drugi'])
  expect(room.order(9, b.id, 'cisza')).toBe(true)
  expect(texts()).toEqual([])
  expect(heard.slice(-2)).toEqual([
    { k: 'gone', ids: [b.id] },
    { k: 'act', act: expect.objectContaining({ what: 'cisza', who: 1, nick: 'gracz1' }) },
  ])
  wait(10 * MINUTE)
  expect(room.say(who(1), 'jestem')).toEqual({ powod: 'cisza', za: 50 * MINUTE })
  wait(50 * MINUTE)
  expect(room.say(who(1), 'jestem').post).toBeTruthy()
  // Swój wpis usunie każdy, ale siebie nikt nie wycisza.
  const slip = say(3, 'literówka')
  expect(room.order(3, slip.id, 'cisza')).toBe(false)
  expect(room.order(3, slip.id, 'ukryj')).toBe(true)
  expect(texts()).not.toContain('literówka')
  // Moderator nie rusza drugiego moderatora, a jego wpisy mają znak.
  room.trust(8, 1)
  const boss = say(8, 'to ja')
  expect(boss.mod).toBe(true)
  expect(room.order(9, boss.id, 'cisza')).toBe(false)
  room.trust(8, 0)
  expect(room.start().posts.at(-1)!.mod).toBeUndefined()
})

test('pokój trzyma tylko ostatnie wpisy i nie dłużej niż tydzień', () => {
  const { room, say, texts, wait, sql } = hall()
  for (let i = 0; i < LIMITS.kept + 30; i++) say((i % 40) + 1, 'wpis ' + i)
  expect(sql.all('SELECT id FROM posts')).toHaveLength(LIMITS.kept)
  expect(texts()).toHaveLength(LIMITS.shown)
  expect(texts().at(-1)).toBe('wpis ' + (LIMITS.kept + 29))
  wait(5 * DAY)
  say(1, 'świeży')
  wait(2 * DAY)
  room.tidy()
  expect(texts()).toEqual(['świeży'])
})

test('dzienny limit pokoju chroni grę przed zatrzymaniem', () => {
  const { room, say, who, sql, wait } = hall()
  say(1, 'pierwszy')
  sql.all('UPDATE days SET n = ?', LIMITS.daily)
  wait(MINUTE)
  expect(room.say(who(2), 'za późno')).toEqual({ powod: 'pelny' })
  wait(DAY)
  expect(room.say(who(2), 'nowy dzień').post).toBeTruthy()
})

test('nowy nick stoi też przy starszych wpisach, a usunięte konto zabiera swoje ze sobą', () => {
  const { room, say, who, wait, heard, sql } = hall()
  say(1, 'stary')
  const other = say(2, 'cudzy')
  room.report(1, other.id, 'spam')
  wait(MINUTE)
  room.say(who(1, 'NowyNick'), 'świeży')
  expect(room.start().posts.map((post) => post.nick)).toEqual(['NowyNick', 'gracz2', 'NowyNick'])
  expect(room.dossier(1)).toEqual({
    wpisy: [
      { chwila: expect.any(Number), tekst: 'stary', schowany: false },
      { chwila: expect.any(Number), tekst: 'świeży', schowany: false },
    ],
    zgloszoneWpisy: [other.id],
    zgloszenia: [{ chwila: expect.any(Number), co: 'wpis', tekst: 'cudzy', powod: 'spam', stan: 'czeka' }],
    ...{ blokada: null, moderator: false, prywatne: [], zablokowane: [] },
    ...{ wyciszone: [], ktoMozePisac: 'wszyscy' },
  })
  room.forget(1)
  expect(room.start().posts.map((post) => post.text)).toEqual(['cudzy'])
  expect(heard.at(-1)).toEqual({ k: 'gone', ids: [1, 3] })
  expect(sql.all('SELECT * FROM reports')).toEqual([])
  expect(room.dossier(1)).toEqual({
    ...{ wpisy: [], zgloszoneWpisy: [], blokada: null, moderator: false, prywatne: [], zablokowane: [] },
    ...{ zgloszenia: [], wyciszone: [], ktoMozePisac: 'wszyscy' },
  })
})

test('odpowiedź niesie początek wpisu, na który odpowiada, dopóki ten wpis jest na czacie', () => {
  const { room, say, who, wait, heard, sql } = hall()
  const first = say(1, 'kto gra na złocie? ' + 'a '.repeat(100))
  wait(MINUTE)
  const { post } = room.say(who(2), 'ja', first.id)
  expect(post!.re).toEqual({ id: first.id, who: 1, nick: 'gracz1', text: first.text.slice(0, 120) })
  expect(heard.at(-1)).toEqual({ k: 'post', post })
  expect(room.start().posts.at(-1)).toEqual(post)
  // Odpowiedź na coś, czego nie ma, to zwykły wpis.
  wait(MINUTE)
  expect(room.say(who(2), 'halo', 999).post!.re).toBeUndefined()
  // Schowany wpis znika też z cytatów, a schowany nie da się zacytować na nowo.
  room.hide(first.id)
  expect(room.start().posts.map(({ text, re }) => [text, re])).toEqual([
    ['ja', undefined],
    ['halo', undefined],
  ])
  wait(MINUTE)
  expect(room.say(who(3), 'co tam było?', first.id).post!.re).toBeUndefined()
  // Po usunięciu konta nie zostaje nic, także w odpowiedziach innych.
  room.show(first.id)
  expect(room.start().posts.find(({ text }) => text === 'ja')!.re!.who).toBe(1)
  room.forget(1)
  expect(room.start().posts.find(({ text }) => text === 'ja')!.re).toBeUndefined()
  room.forget(2)
  expect(sql.all('SELECT * FROM replies')).toEqual([])
})

test('moderator przypina jeden wpis, a znika on razem z wpisem', () => {
  const { room, say, heard, wait, sql } = hall()
  room.trust(9, 1)
  const [a, b] = [say(1, 'pierwszy'), say(9, 'dziś konkurs')]
  expect(room.order(1, a.id, 'przypnij')).toBe(false)
  expect(room.start().pin).toBeUndefined()
  expect(room.order(9, a.id, 'przypnij')).toBe(true)
  expect(room.start().pin).toEqual(a)
  // Nowe przypięcie zastępuje poprzednie.
  expect(room.order(9, b.id, 'przypnij')).toBe(true)
  expect(heard.at(-1)).toEqual({ k: 'pin', pin: b })
  expect(room.order(1, b.id, 'odepnij')).toBe(false)
  expect(room.order(9, a.id, 'odepnij')).toBe(false)
  expect(room.order(9, b.id, 'odepnij')).toBe(true)
  expect(heard.at(-1)).toEqual({ k: 'pin' })
  expect(room.start().pin).toBeUndefined()
  // Przypięty nie wypada, gdy przybywa wpisów, ale siódmego dnia nie dożyje jak każdy inny.
  room.order(9, a.id, 'przypnij')
  for (let i = 0; i < LIMITS.kept + 5; i++) say((i % 40) + 20, 'wpis ' + i)
  expect(room.start().pin?.text).toBe('pierwszy')
  wait(7 * DAY)
  room.tidy()
  expect(room.start().pin).toBeUndefined()
  expect(heard.at(-1)).toEqual({ k: 'pin' })
  const c = say(1, 'znowu')
  room.order(9, c.id, 'przypnij')
  room.hide(c.id)
  expect(room.start().pin).toBeUndefined()
  expect(room.order(9, c.id, 'przypnij')).toBe(false)
  expect(sql.all('SELECT * FROM pins')).toEqual([])
})

// --- Drogi serwera ---

const HOME = 'https://gra.test'
function server() {
  const w = world(),
    made = around(w)
  function visitor(jar = '') {
    const call = (path: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}) =>
      handle(
        new Request(HOME + path, {
          method,
          body: body === undefined ? undefined : JSON.stringify(body),
          headers: { ...(method !== 'GET' && { Origin: HOME }), Cookie: jar, ...headers },
        }),
        env,
        made.game,
        made.chat,
        made.ask,
        w.market.now,
      )
    const json = async (...args: Parameters<typeof call>) => (await call(...args)).json()
    return {
      ...{ call, json },
      async enter(platform = 'discord', rules = true) {
        const out = await call('/api/wejscie/' + platform),
          state = new URL(out.headers.get('Location')!).searchParams.get('state')
        jar = out.headers.getSetCookie()[0].split(';')[0]
        const back = await call(`/api/powrot/${platform}?code=kod&state=${state}`)
        jar = back.headers
          .getSetCookie()
          .map((line) => line.split(';')[0])
          .filter((pair) => !pair.endsWith('='))
          .join('; ')
        if (rules) await call('/api/konto/warunki', 'POST', { rules: RULES })
      },
      say: (text: string) => json('/api/czat/wpis', 'POST', { text }),
    }
  }
  return { ...w, ...made, visitor }
}

test('pisać może tylko zalogowany gracz, który przyjął warunki i nie jest ukryty', async () => {
  const { visitor, arena, room } = server(),
    guest = visitor()
  expect((await guest.call('/api/czat/wpis', 'POST', { text: 'hej' })).status).toBe(401)
  await guest.enter('discord', false)
  expect(await guest.say('hej')).toEqual({ powod: 'warunki' })
  await guest.call('/api/konto/warunki', 'POST', { rules: RULES })
  expect(await guest.say('hej')).toEqual({
    post: expect.objectContaining({ nick: 'ada', platform: 'Discord' }),
  })
  // Obca strona nie napisze w imieniu gracza.
  const foreign = await guest.call('/api/czat/wpis', 'POST', { text: 'x' }, { Origin: 'https://zla.test' })
  expect(foreign.status).toBe(403)
  arena.hide(1, true)
  expect(await guest.say('jeszcze raz')).toEqual({ powod: 'cisza' })
  expect(room.start().posts).toHaveLength(1)
})

test('do pokoju wchodzi każdy, ale tylko z naszej strony, a serwer sam mówi, kto wchodzi', async () => {
  const { visitor, joined } = server(),
    guest = visitor()
  const join = (headers: Record<string, string> = {}) =>
    guest.call('/api/czat/', 'GET', undefined, { Upgrade: 'websocket', Origin: HOME, ...headers })
  expect((await guest.call('/api/czat/')).status).toBe(426)
  expect((await join({ Origin: 'https://zla.test' })).status).toBe(403)
  expect((await join()).status).toBe(200)
  // Nagłówek z numerem gracza dopisuje tylko serwer.
  await join({ 'X-Gracz': '7' })
  await guest.enter()
  await join({ 'X-Gracz': '7' })
  expect(joined).toEqual([undefined, undefined, 1])
})

test('zgłoszenia i porządki idą przez serwer, a wpisy są w danych gracza i znikają z kontem', async () => {
  const { visitor, room, arena } = server(),
    [ada, bob] = [visitor(), visitor()]
  await ada.enter('discord')
  await bob.enter('twitch')
  const { post } = await ada.say('mój wpis')
  const report = (body: object) => bob.call('/api/czat/zgloszenie', 'POST', body)
  expect((await report({ id: post.id, powod: 'spam' })).status).toBe(200)
  expect((await report({ id: 'x', powod: 'spam' })).status).toBe(400)
  expect((await report({ id: post.id })).status).toBe(400)
  expect(room.look().wpisy[0].zgloszenia).toBe(1)
  expect((await bob.call('/api/czat/porzadek', 'POST', { id: post.id, co: 'ukryj' })).status).toBe(403)
  const { czat } = await ada.json('/api/konto/dane')
  expect(czat.wpisy).toEqual([{ chwila: expect.any(Number), tekst: 'mój wpis', schowany: false }])
  expect((await bob.call('/api/czat/porzadek', 'POST', { id: post.id, co: 'przypnij' })).status).toBe(403)
  room.trust(2, 1)
  const answer = await bob.call('/api/czat/wpis', 'POST', { text: 'też tak myślę', na: post.id })
  expect((await answer.json()).post.re.nick).toBe(post.nick)
  expect((await bob.call('/api/czat/porzadek', 'POST', { id: post.id, co: 'przypnij' })).status).toBe(200)
  expect(room.start().pin?.id).toBe(post.id)
  expect((await bob.call('/api/czat/porzadek', 'POST', { id: post.id, co: 'odepnij' })).status).toBe(200)
  expect((await bob.call('/api/czat/porzadek', 'POST', { id: post.id, co: 'ukryj' })).status).toBe(200)
  expect(room.start().posts.map(({ text, re }) => [text, re])).toEqual([['też tak myślę', undefined]])
  expect((await ada.call('/api/konto/', 'DELETE')).status).toBe(200)
  expect(room.look().wpisy.map(({ tekst }) => tekst)).toEqual(['też tak myślę'])
  expect(arena.table()).toBeTruthy()
})

test('nadzór przegląda czat, przywraca wpisy, wycisza i mianuje moderatora, tylko z hasłem', async () => {
  const { visitor, room, wait } = server(),
    ada = visitor(),
    boss = { Authorization: 'Bearer haslo' }
  await ada.enter()
  const { post } = await ada.say('hej')
  const at = (path: string, method = 'POST', headers = boss as Record<string, string>) =>
    visitor().call('/api/nadzor/' + path, method, undefined, headers)
  for (const [path, method] of [
    ['czat', 'GET'],
    ['schowaj/1', 'POST'],
    ['moderator/1', 'POST'],
  ])
    expect((await at(path, method, {})).status, path).toBe(404)
  expect((await at('schowaj/' + post.id)).status).toBe(200)
  expect(room.start().posts).toEqual([])
  expect((await (await at('czat', 'GET')).json()).wpisy).toEqual([
    expect.objectContaining({ id: post.id, gracz: 1, nick: 'ada', tekst: 'hej', schowany: true }),
  ])
  await at('przywroc/' + post.id)
  expect(room.start().posts).toHaveLength(1)
  await at('cisza/1')
  expect(await ada.say('halo')).toEqual({ powod: 'cisza', za: DAY })
  await at('cisza/1?dni=30')
  expect((await ada.say('halo')).za).toBe(30 * DAY)
  await at('glos/1')
  wait(MINUTE)
  await at('moderator/1')
  expect((await ada.say('halo')).post.mod).toBe(true)
  // Ukrycie gracza w rankingu zdejmuje też jego wpisy.
  await at('ukryj/1')
  expect(room.start().posts).toEqual([])
})
