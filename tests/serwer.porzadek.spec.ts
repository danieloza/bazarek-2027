import { expect, test } from '@playwright/test'
import { RULES, type ChatNews } from '../src/cfd/wire'
import { LIMITS, POST_LIMITS, Room } from '../worker/room'
import { cruel } from '../worker/words'
import { HOUR, memory, MINUTE, TUESDAY, world } from './serwer.base'
import { around, env } from './serwer.wejscia'
import { handle } from '../worker/router'

const DAY = 24 * HOUR
const who = (id: number, nick = 'gracz' + id, platform = 'Twitch') => ({ id, nick, platform })
// Pokój z właścicielem (9), moderatorami (7 i 8) i zwykłymi graczami.
function hall(sql = memory()) {
  const time = { now: TUESDAY },
    heard: { news: ChatNews; to?: number[] }[] = [],
    room = new Room(
      sql,
      (news, to) => heard.push({ news, to }),
      () => time.now,
    )
  room.trust(9, 2)
  room.trust(8, 1)
  room.trust(7, 1)
  const wait = (ms: number) => void (time.now += ms)
  return {
    ...{ room, sql, heard, time, wait },
    say(id: number, text = 'wpis gracza ' + id) {
      wait(LIMITS.pace)
      return room.say(who(id), text)
    },
    write(from: number, to: number, text = `od ${from} do ${to}`) {
      wait(POST_LIMITS.pace)
      return room.write(who(from), who(to), text)
    },
    last: () => heard.at(-1)!.news,
  }
}

test('ban zabiera głos i wpisy, aż moderator go cofnie', () => {
  const { room, say, last, wait } = hall()
  say(1)
  say(2)
  expect(room.act(who(8), 'ban', who(1))).toEqual({})
  expect(last()).toEqual({
    k: 'act',
    act: { what: 'ban', t: expect.any(Number), by: 'gracz8', who: 1, nick: 'gracz1' },
  })
  expect(room.start().posts.map((post) => post.who)).toEqual([2])
  wait(300 * DAY)
  room.tidy()
  expect(say(1)).toEqual({ powod: 'ban' })
  expect(room.start(1).block).toEqual({})
  expect(room.start(2).block).toBeUndefined()
  expect(room.act(who(7), 'odban', who(1))).toEqual({})
  expect(last()).toMatchObject({ act: { what: 'odban', by: 'gracz7' } })
  expect(say(1).post).toBeTruthy()
  expect(room.act(who(7), 'odban', who(1))).toEqual({ powod: 'bez-zmian' })
})

test('wyciszenie mija samo albo wcześniej, gdy moderator je cofnie', () => {
  const { room, say, wait, time } = hall()
  room.act(who(8), 'cisza', who(1), 600)
  expect(room.start(1).block).toEqual({ until: time.now + 10 * MINUTE })
  expect(say(1)).toEqual({ powod: 'cisza', za: 10 * MINUTE - LIMITS.pace })
  wait(10 * MINUTE)
  expect(say(1).post).toBeTruthy()
  room.act(who(8), 'cisza', who(1), 600)
  room.act(who(8), 'glos', who(1))
  expect(say(1, 'znowu piszę').post).toBeTruthy()
  // Najdłużej dwa tygodnie. Na dłużej jest ban.
  room.act(who(8), 'cisza', who(1), 1e9)
  expect(room.start(1).block).toEqual({ until: time.now + LIMITS.longest })
})

test('zwykły gracz niczym nie rządzi, a moderator nie rusza moderatora ani siebie', () => {
  const { room, say, heard } = hall()
  const before = heard.length
  for (const what of ['ban', 'odban', 'cisza', 'glos', 'mod', 'odmod', 'czysc', 'wolno'] as const)
    expect(room.act(who(1), what, who(2), 60), what).toEqual({ powod: 'nie-wolno' })
  expect(room.blocked(1)).toBeUndefined()
  for (const what of ['ban', 'cisza'] as const) {
    expect(room.act(who(8), what, who(7), 60)).toEqual({ powod: 'nie-wolno' })
    expect(room.act(who(8), what, who(9), 60)).toEqual({ powod: 'nie-wolno' })
    expect(room.act(who(8), what, who(8), 60)).toEqual({ powod: 'sam' })
  }
  expect(room.act(who(8), 'mod', who(1))).toEqual({ powod: 'nie-wolno' })
  expect(heard.length).toBe(before)
  const { post } = say(7)
  expect(room.order(8, post!.id, 'ukryj')).toBe(false)
  // Właściciel może wszystko, także odwołać moderatora.
  expect(room.order(9, post!.id, 'ukryj')).toBe(true)
  expect(room.act(who(9), 'cisza', who(7), 60)).toEqual({})
  expect(room.act(who(9), 'odmod', who(7))).toEqual({})
  expect(room.start(7).mod).toBeUndefined()
  expect(room.act(who(9), 'mod', who(1))).toEqual({})
  expect(room.start(1)).toMatchObject({ mod: true, boss: undefined })
  expect(say(9).post).toMatchObject({ mod: true, boss: true })
})

test('czyszczenie czatu i tryb wolny działają dla wszystkich, a moderator pisze w zwykłym tempie', () => {
  const { room, say, wait, last } = hall()
  say(1)
  say(2)
  room.act(who(8), 'czysc')
  expect(room.start().posts).toEqual([])
  room.act(who(8), 'wolno', undefined, 30)
  expect(last()).toMatchObject({ act: { what: 'wolno', pace: 30_000 } })
  expect(room.start().pace).toBe(30_000)
  wait(30_000)
  say(1, 'pierwszy')
  say(8, 'od moderatora')
  expect(say(1, 'drugi')).toEqual({ powod: 'wolniej', za: 30_000 - 2 * LIMITS.pace })
  expect(say(8, 'znowu').post).toBeTruthy()
  wait(30_000)
  expect(say(1, 'drugi').post).toBeTruthy()
  // Szybciej niż zwykle się nie da, dłużej niż dwie minuty też nie.
  room.act(who(8), 'wolno', undefined, 0)
  expect(room.start().pace).toBe(LIMITS.pace)
  room.act(who(8), 'wolno', undefined, 9999)
  expect(room.start().pace).toBe(LIMITS.slowest)
})

test('moderator widzi listę zablokowanych, a dawne wyciszenia przechodzą do niej', () => {
  const sql = memory()
  hall(sql).say(3)
  sql.all('INSERT INTO people (player, mute) VALUES (3, ?)', TUESDAY + HOUR)
  const { room } = hall(sql)
  room.act(who(8), 'ban', who(1))
  expect(room.blocked(8)).toEqual([
    { ...who(1), by: 'gracz8', t: TUESDAY },
    { ...who(3), until: TUESDAY + HOUR, t: 0 },
  ])
  expect(room.look().zablokowani).toHaveLength(2)
})

test('czat nie przepuszcza skrajnych wulgaryzmów, także ukrytych, a zwykłe słowa zostawia', () => {
  const bad = ['kurwa', 'KURWA!', 'kuuurwa', 'k u r w a', 'k.u.r.w.a', 'kurw4', 'kцrwa'.replace('ц', 'u')]
  bad.push(
    'кurwа',
    'spierdalaj',
    'ty chuju',
    'do chuja',
    'huj',
    'wyjebane',
    'zjebał',
    'pizda',
    'cipa',
    'jebać',
  )
  bad.push('skurwysyn', 'fuck this', 'FUUUCK', 'cunt', 'dziwko', 'wyruchać', 'p1zda', 'w.y.p.i.e.r.d.a.l.a.j')
  for (const text of bad) expect(cruel(text), text).toBe(true)
  const good = [
    'podsłuchuje',
    'nieruchomości w ruchach',
    'dowcip',
    'recipe',
    'Jebaited',
    'zajebiście',
    'sukces',
  ]
  good.push(
    'szukaj',
    'dupa',
    'cholera',
    'krucha sprawa',
    'pierdoły',
    'participate',
    'zakochuje się',
    'dziwne',
  )
  good.push('kurs 100 k 4 5', 'a b c d', 'zysk 7,5% i stop loss', 'Kup teraz!', 'ruch w górę', 'Scunthorpe')
  for (const text of good) expect(cruel(text), text).toBe(false)
  const { say } = hall()
  expect(say(1, 'co za k u r w a')).toEqual({ powod: 'slowa' })
  expect(say(1, '/me kurwa')).toEqual({ powod: 'slowa' })
})

test('prywatną wiadomość dostają tylko dwie osoby', () => {
  const { room, write, heard } = hall()
  const { letter } = write(1, 2, 'siema, grasz złoto?')
  expect(letter).toMatchObject({ from: who(1), to: who(2), text: 'siema, grasz złoto?' })
  expect(heard.at(-1)).toEqual({ news: { k: 'letter', letter }, to: [1, 2] })
  expect(room.start(2).unread).toBe(1)
  expect(room.start(1).unread).toBe(0)
  expect(room.start(3).unread).toBe(0)
  expect(room.threads(3).rozmowy).toEqual([])
  expect(room.thread(3, 1).listy).toEqual([])
  expect(room.threads(2).rozmowy).toEqual([{ who: who(1), last: letter, unread: 1 }])
  expect(room.thread(2, 1).listy).toEqual([letter])
  // Przeczytana w jednym oknie jest przeczytana we wszystkich oknach tego gracza.
  expect(heard.at(-1)).toEqual({ news: { k: 'read', who: 1 }, to: [2] })
  expect(room.start(2).unread).toBe(0)
  // Moderator jej nie widzi, a organizator tylko po zgłoszeniu.
  expect(JSON.stringify([room.look(), room.start(9), room.threads(9)])).not.toContain('grasz złoto')
  expect(room.complain(1, letter!.id, 'spam')).toEqual({ powod: 'nie-ma' })
  expect(room.complain(3, letter!.id, 'spam')).toEqual({ powod: 'nie-ma' })
  expect(room.complain(2, letter!.id, 'spam')).toEqual({ stan: 'czeka' })
  expect(room.look().zgloszenia).toMatchObject([
    { od: who(1), tekst: 'siema, grasz złoto?', glosy: [{ gracz: 2, powod: 'spam' }] },
  ])
})

test('prywatne wiadomości mają te same zasady co czat i własne limity', () => {
  const { room, write, wait, heard } = hall()
  expect(write(1, 1)).toEqual({ powod: 'sam' })
  expect(write(1, 2, ' ')).toEqual({ powod: 'pusto' })
  expect(write(1, 2, 'wejdź na zysk.com')).toEqual({ powod: 'linki' })
  expect(write(1, 2, 'spierdalaj')).toEqual({ powod: 'slowa' })
  expect(write(1, 2).letter).toBeTruthy()
  expect(room.write(who(1), who(2), 'za szybko')).toEqual({ powod: 'wolniej', za: POST_LIMITS.pace })
  // Rozsyłanie do wszystkich po kolei kończy się na dziesięciu osobach, a odpowiedź znosi granicę dla tej osoby.
  for (let i = 0; i < POST_LIMITS.strangers - 1; i++) {
    wait(MINUTE)
    expect(write(1, 20 + i).letter).toBeTruthy()
  }
  expect(write(1, 50)).toEqual({ powod: 'nowe-osoby' })
  expect(write(1, 2, 'dalej').letter).toBeTruthy()
  write(50, 1)
  expect(write(1, 50).letter).toBeTruthy()
  // Ban i wyciszenie obejmują też prywatne.
  room.act(who(8), 'ban', who(1))
  const before = heard.length
  expect(write(1, 2)).toEqual({ powod: 'ban' })
  expect(heard.length).toBe(before)
})

test('blokada osoby i to, kto może zacząć rozmowę', () => {
  const { room, write } = hall()
  write(1, 2)
  room.wall(2, 1, true)
  expect(write(1, 2)).toEqual({ powod: 'mur' })
  expect(write(2, 1)).toEqual({ powod: 'twoj-mur' })
  expect(room.threads(2)).toEqual({ rozmowy: [], kto: 'wszyscy', mury: [who(1)], wyciszone: [] })
  expect(room.start(2)).toMatchObject({ unread: 0, walls: [1] })
  room.wall(2, 1, false)
  expect(room.threads(2).rozmowy).toHaveLength(1)
  room.door(2, 'nikt')
  expect(room.start(2).kto).toBe('nikt')
  expect(write(3, 2)).toEqual({ powod: 'mur' })
  // Kto zamknął skrzynkę, sam dalej może pisać.
  expect(write(2, 3).letter).toBeTruthy()
  // Rozmówca to ktoś, do kogo ten gracz sam napisał. Samo dostanie wiadomości nie wystarczy.
  room.door(2, 'znajomi')
  expect(room.threads(2).kto).toBe('znajomi')
  expect(write(3, 2).letter).toBeTruthy()
  expect(write(1, 2)).toEqual({ powod: 'mur' })
  expect(write(4, 2)).toEqual({ powod: 'mur' })
  room.door(2, 'wszyscy')
  expect(write(4, 2).letter).toBeTruthy()
  // Zmiana zasad skrzynki nie rusza blokad.
  room.wall(2, 4, true)
  room.door(2, 'nikt')
  room.door(2, 'wszyscy')
  expect(room.start(2)).toMatchObject({ kto: 'wszyscy', walls: [4] })
})

test('z rozmowy zostaje 200 wiadomości i 30 dni, a usunięte konto zabiera ją całą', () => {
  const { room, write, wait, sql, heard } = hall()
  write(3, 4, 'cudza rozmowa')
  for (let i = 0; i < POST_LIMITS.kept + 5; i++) {
    wait(5 * MINUTE)
    if (!write(i % 2 ? 1 : 2, i % 2 ? 2 : 1, 'nr ' + i).letter) wait(DAY)
  }
  const count = () => sql.all<{ n: number }>('SELECT COUNT(*) n FROM letters WHERE a IN (1, 2)')[0].n
  expect(count()).toBeLessThanOrEqual(POST_LIMITS.kept)
  expect(count()).toBeGreaterThan(150)
  const { prywatne } = room.dossier(1)
  expect(prywatne.at(-1)).toMatchObject({ od: expect.any(String), tekst: expect.stringMatching(/^nr /) })
  expect(room.forget(1)).toBe(false)
  expect(count()).toBe(0)
  expect(heard.at(-1)).toEqual({ news: { k: 'read', who: 1 }, to: [2] })
  expect(room.thread(4, 3).listy).toHaveLength(1)
  wait(31 * DAY)
  room.tidy()
  expect(sql.all('SELECT * FROM letters')).toEqual([])
  expect(sql.all('SELECT * FROM faces')).toEqual([])
})

// --- Drogi serwera ---

const HOME = 'https://gra.test'
function server() {
  const w = world(),
    made = around(w),
    people = made.people
  let serial = 0
  // Każdy gość to osobna osoba z Twitcha.
  async function player(nick: string) {
    let jar = ''
    const id = String(++serial)
    const call = (path: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}) =>
      handle(
        new Request(HOME + path, {
          method,
          body: body === undefined ? undefined : JSON.stringify(body),
          headers: { ...(method !== 'GET' && { Origin: HOME }), Cookie: jar, ...headers },
        }),
        ...([env, made.game, made.chat, made.ask, w.market.now] as const),
      )
    people['https://api.twitch.tv/helix/users'] = {
      data: [{ id, login: nick, display_name: nick, created_at: '2020-01-01', email: id + '@x.test' }],
    }
    const out = await call('/api/wejscie/twitch'),
      state = new URL(out.headers.get('Location')!).searchParams.get('state')
    jar = out.headers.getSetCookie()[0].split(';')[0]
    const back = await call(`/api/powrot/twitch?code=kod&state=${state}`)
    jar = back.headers
      .getSetCookie()
      .map((line) => line.split(';')[0])
      .filter((pair) => !pair.endsWith('='))
      .join('; ')
    await call('/api/konto/warunki', 'POST', { rules: RULES })
    const json = async (path: string, method = 'GET', body?: unknown) =>
      (await call(path, method, body)).json()
    return { call, json, post: (path: string, body: object) => json('/api/czat/' + path, 'POST', body) }
  }
  return { ...w, ...made, player }
}

test('moderacja idzie po nicku albo numerze, a ban przeżywa usunięcie konta', async () => {
  const { player, room, sql, wait } = server(),
    boss = await player('Szef'),
    foe = await player('Troll')
  expect(await foe.post('moderacja', { co: 'ban', nick: 'Szef' })).toEqual({ powod: 'nie-wolno' })
  expect((await foe.call('/api/czat/blokady')).status).toBe(403)
  room.trust(1, 1)
  expect(await boss.post('moderacja', { co: 'ban', nick: 'nikt' })).toEqual({ powod: 'nie-ma' })
  expect((await boss.call('/api/czat/moderacja', 'POST', { co: 'wybuch', gracz: 2 })).status).toBe(400)
  expect(await boss.post('moderacja', { co: 'cisza', nick: '@troll', ile: 600 })).toEqual({})
  expect(await foe.post('wpis', { text: 'hej' })).toEqual({ powod: 'cisza', za: 10 * MINUTE })
  expect(await boss.post('moderacja', { co: 'ban', gracz: 2 })).toEqual({})
  expect((await boss.json('/api/czat/blokady')).blokady).toMatchObject([{ id: 2, nick: 'Troll', by: 'Szef' }])
  expect(await foe.post('wpis', { text: 'hej' })).toEqual({ powod: 'ban' })
  expect((await foe.call('/api/konto/', 'DELETE')).status).toBe(200)
  const [{ until }] = sql.all<{ until: number }>('SELECT MIN(until) until FROM gone')
  expect(until).toBe(TUESDAY + 365 * DAY)
  wait(40 * DAY)
  expect(sql.all('SELECT 1 FROM gone WHERE until > ?', TUESDAY + 40 * DAY)).toHaveLength(3)
})

test('prywatne wiadomości idą przez serwer i są w danych gracza', async () => {
  const { player } = server(),
    [ada, bob, eve] = [await player('Ada'), await player('Bob'), await player('Ewa')]
  expect(await ada.post('list', { nick: 'nikogo', text: 'hej' })).toEqual({ powod: 'nie-ma' })
  const { letter } = await ada.post('list', { nick: 'bob', text: 'hej Bob' })
  expect(letter).toMatchObject({ from: { nick: 'Ada' }, to: { nick: 'Bob' }, text: 'hej Bob' })
  expect((await bob.json('/api/czat/listy')).rozmowy).toMatchObject([{ who: { id: 1 }, unread: 1 }])
  expect((await bob.json('/api/czat/listy/1')).listy).toEqual([letter])
  expect((await eve.json('/api/czat/listy/1')).listy).toEqual([])
  expect(await eve.post('skarga', { id: letter.id, powod: 'spam' })).toEqual({ powod: 'nie-ma' })
  for (const powod of [undefined, 'nuda', 7])
    expect((await bob.call('/api/czat/skarga', 'POST', { id: letter.id, powod })).status).toBe(400)
  expect(await bob.post('mur', { gracz: 1, jest: true })).toEqual({ ok: true })
  expect(await ada.post('list', { gracz: 2, text: 'halo' })).toEqual({ powod: 'mur' })
  for (const gracz of ['x', 0, -1])
    expect((await bob.call('/api/czat/mur', 'POST', { gracz, jest: true })).status).toBe(400)
  expect((await ada.json('/api/konto/dane')).czat.prywatne).toMatchObject([{ od: 'Ada', do: 'Bob' }])
})

test('wulgarny nick z platformy trzeba zmienić', async () => {
  const { player } = server(),
    guest = await player('kurwaKról')
  expect((await guest.json('/api/konto/')).ja).toMatchObject({ nick: null, wanted: 'kurwaKról' })
  expect(await guest.json('/api/konto/nick', 'POST', { nick: 'Jebac Rynek' })).toEqual({
    powod: 'zastrzezony',
  })
  expect((await guest.json('/api/konto/nick', 'POST', { nick: 'Król Rynku' })).ja.nick).toBe('Król Rynku')
})
