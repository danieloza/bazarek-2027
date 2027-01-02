import { expect, test } from '@playwright/test'
import { entryPrice, exitPrice, assetOf } from '../src/cfd/market'
import { freeOf, worth } from '../src/cfd/ledger'
import { dice } from '../src/cfd/math'
import { stepOf } from '../worker/steps'
import { nickOf } from '../worker/arena'
import { HOUR, LEVERS, memory, MINUTE, TUESDAY, world } from './serwer.base'

const btc = assetOf('BTC')

test('cenę i czas wejścia ustala serwer, a wkład schodzi z wolnych środków', async () => {
  const { arena, market, price, player, open, account } = world(),
    ada = player('Ada')
  price('BTC', 50_000)
  market.now += 5000
  expect(await open(ada)).toBeUndefined()
  const { cash, open: list } = account(ada)
  expect(cash).toBe(9000)
  expect(list).toMatchObject([
    { asset: 'BTC', stake: 1000, at: market.now, entry: entryPrice(btc, 50_000, true) },
  ])
  expect(await open(ada, { stake: 9001 })).toBe('srodki')
  expect(arena.mine(ada)!.news[0]).toMatchObject({ kind: 'open', trade: { id: list[0].id } })
})

test('ruch sprzed otwarcia w tej samej minucie nie zamyka pozycji, a ruch po otwarciu tak', async () => {
  const { market, price, wait, run, player, open, account } = world({ now: TUESDAY + 1000 }),
    ada = player('Ada')
  // Dołek i powrót, wszystko przed otwarciem i w tej samej minucie co ono.
  price('BTC', 80)
  wait(5000)
  price('BTC', 100)
  wait(5000)
  await open(ada, { sl: -0.5 })
  const { at } = account(ada).open[0]
  await run(3 * MINUTE)
  expect(account(ada).open).toHaveLength(1)
  // Tym razem cena spada tylko na chwilę, między dwoma sprawdzeniami.
  price('BTC', 94)
  wait(10_000)
  price('BTC', 100)
  await run(MINUTE)
  const [trade] = account(ada).closed
  expect(trade).toMatchObject({ why: 'sl', pnl: -500 })
  expect(trade.end).toBeGreaterThan(at)
  expect(market.asked).toBeGreaterThan(4)
})

test('margin call, take profit i kroczący stop loss działają bez gracza', async () => {
  const { price, run, player, open, account, act } = world(),
    ada = player('Ada')
  await open(ada, { lever: 100 })
  await open(ada, { tp: 1 })
  await open(ada, { asset: 'ETH', long: false, trail: 0.3, stake: 500 })
  price('BTC', 98.9)
  await run(MINUTE)
  expect(account(ada).closed).toMatchObject([{ why: 'burn', pnl: -1000, lever: 100 }])
  price('BTC', 111)
  price('ETH', 90)
  await run(2 * MINUTE)
  expect(account(ada).closed[0]).toMatchObject({ why: 'tp', pnl: 1000 })
  const [eth] = account(ada).open
  // Kurs spadł o 10%, czyli short zarobił prawie cały wkład. Stop loss idzie za nim o 30% wkładu niżej.
  expect(eth.sl).toBeGreaterThan(0.65)
  price('ETH', 96)
  await run(MINUTE)
  expect(account(ada).closed[0]).toMatchObject({ why: 'sl', asset: 'ETH' })
  expect(account(ada).closed[0].pnl).toBeGreaterThan(300)
  expect(await act(ada, { kind: 'close', id: eth.id })).toBe('brak')
})

test('zlecenie, część pozycji, zmiana i anulowanie', async () => {
  const { price, run, player, act, account, arena } = world(),
    ada = player('Ada'),
    order = { asset: 'BTC', long: true, stake: 1000, lever: 5 }
  await act(ada, { kind: 'place', order, price: 90 })
  await act(ada, { kind: 'place', order, price: 95 })
  const [second, first] = account(ada).orders
  await act(ada, { kind: 'shift', id: first.id, price: 80 })
  await act(ada, { kind: 'cancel', id: second.id })
  price('BTC', 85)
  await run(2 * MINUTE)
  expect(account(ada).open).toEqual([])
  price('BTC', 79)
  await run(2 * MINUTE)
  const [{ id, entry }] = account(ada).open
  expect(entry).toBeCloseTo(80, 6)
  for (const part of [0.5, 0.5]) await act(ada, { kind: 'close', id, part })
  await act(ada, { kind: 'guard', id, change: { sl: -0.4, tp: 2 } })
  await act(ada, { kind: 'guard', id, change: { tp: null } })
  expect(account(ada).open[0]).toMatchObject({ stake: 250, sl: -0.4 })
  expect(account(ada).open[0].tp).toBeUndefined()
  await act(ada, { kind: 'close', id })
  const ids = account(ada).closed.map((trade) => trade.id)
  expect(new Set(ids).size).toBe(3)
  expect(arena.mine(ada)!.closed).toBe(3)
})

test('polecenie na akcje czeka na pierwszą cenę po kliknięciu, więc znajomość opóźnionego kursu nic nie daje', async () => {
  const { market, price, wait, run, player, open, act, account, arena } = world({ now: TUESDAY + 20_000 }),
    ada = player('Ada')
  price('CDR', 200)
  await run(20 * MINUTE)
  // Na giełdzie kurs już skoczył, ale u nas zobaczą go wszyscy dopiero za kwadrans.
  price('CDR', 220)
  wait(MINUTE)
  await open(ada, { asset: 'CDR' })
  const clicked = market.now
  expect(account(ada).open).toEqual([])
  expect(arena.mine(ada)!.wait).toMatchObject([{ asset: 'CDR', at: clicked, due: clicked + 15 * MINUTE }])
  await run(14 * MINUTE)
  expect(account(ada).open).toEqual([])
  await run(4 * MINUTE)
  const [p] = account(ada).open
  expect(p.entry).toBeCloseTo(entryPrice(assetOf('CDR'), 220, true), 6)
  expect(p.at).toBeGreaterThanOrEqual(clicked + 15 * MINUTE)
  expect(arena.mine(ada)!.wait).toEqual([])
  // Zamknięcie czeka tak samo.
  price('CDR', 210)
  await act(ada, { kind: 'close', id: p.id })
  expect(account(ada).open).toHaveLength(1)
  await run(18 * MINUTE)
  expect(account(ada).closed[0].exit).toBeCloseTo(exitPrice(assetOf('CDR'), 210, true), 6)
})

test('serwer zna też waluty dołożone później i liczy je po kursie z chwili kliknięcia', async () => {
  const { price, wait, run, player, open, account } = world({ now: TUESDAY + 20_000 }),
    ada = player('Ada')
  price('USDZAR', 17.6)
  await run(5 * MINUTE)
  // Strona pokazuje jeszcze 17,6, ale liczy się kurs, który serwer pobrał po kliknięciu.
  price('USDZAR', 17.7)
  wait(2000)
  expect(await open(ada, { asset: 'USDZAR', lever: 100 })).toBeUndefined()
  expect(account(ada).open).toHaveLength(1)
  expect(account(ada).open[0].entry).toBeCloseTo(entryPrice(assetOf('USDZAR'), 17.7, true), 6)
  // Półtora procent w dół przy dźwigni ×100 zjada cały wkład.
  price('USDZAR', 17.43)
  await run(4 * MINUTE)
  expect(account(ada).open).toEqual([])
  expect(account(ada).closed[0]).toMatchObject({ asset: 'USDZAR', pnl: -1000 })
})

test('po zamknięciu giełdy nie da się handlować, a zlecenie wejdzie dopiero po otwarciu', async () => {
  // 17:05: sesja w Warszawie się skończyła, choć w grze widać jeszcze jej ostatni kwadrans.
  const { market, player, open, act, account, price, run } = world({ now: TUESDAY + 65 * MINUTE }),
    ada = player('Ada'),
    order = { asset: 'CDR', long: true, stake: 1000, lever: 5 }
  expect(await open(ada, { asset: 'CDR' })).toBe('zamkniete')
  expect(await act(ada, { kind: 'place', order, price: 95 })).toBe('pozniej')
  market.now = TUESDAY + 4 * HOUR
  expect(await act(ada, { kind: 'place', order, price: 95 })).toBeUndefined()
  // Rano kurs otwiera się niżej niż zlecenie, więc wchodzi po cenie otwarcia.
  price('CDR', 90)
  market.now = Date.parse('2026-12-23T09:17:00+01:00')
  await run(5 * MINUTE)
  expect(account(ada).open[0].entry).toBeCloseTo(entryPrice(assetOf('CDR'), 90, true), 6)
})

test('na indeksach z Mediolanu i Hongkongu polecenie wchodzi po kursie, który powstał po kliknięciu', async () => {
  const { price, run, player, open, account } = world({ now: TUESDAY + 20_000 }),
    ada = player('Ada')
  price('FTSEMIB', 51_000)
  await run(5 * MINUTE)
  await open(ada, { asset: 'FTSEMIB' })
  // Ten ruch był na giełdzie już po kliknięciu, a do gry dotrze dopiero po 20 minutach.
  price('FTSEMIB', 52_000)
  await run(18 * MINUTE)
  expect(account(ada).open).toEqual([])
  await run(5 * MINUTE)
  expect(account(ada).open[0].entry).toBeCloseTo(entryPrice(assetOf('FTSEMIB'), 52_000, true), 6)
})

test('w przerwie obiadowej w Hongkongu handlu nie ma, a pozycja przechodzi przez nią bez ruchu', async () => {
  // 4:00 w Polsce, czyli 11:00 w Hongkongu. Sesja przed południem kończy się w grze o 5:15.
  const { market, price, run, player, open, act, account } = world({
      now: Date.parse('2026-12-22T04:00:00+01:00'),
    }),
    ada = player('Ada')
  price('HSI', 22_000)
  await run(3 * MINUTE)
  await open(ada, { asset: 'HSI' })
  await run(20 * MINUTE)
  const [{ id, entry }] = account(ada).open
  expect(entry).toBeCloseTo(entryPrice(assetOf('HSI'), 22_000, true), 6)
  // Na ostatni kwadrans sesji nie ma już kursu, po którym dałoby się wejść albo wyjść.
  market.now = Date.parse('2026-12-22T05:05:00+01:00')
  expect(await open(ada, { asset: 'HSI' })).toBe('zamkniete')
  market.now = Date.parse('2026-12-22T05:40:00+01:00')
  expect(await open(ada, { asset: 'HSI' })).toBe('zamkniete')
  expect(await act(ada, { kind: 'close', id })).toBe('zamkniete')
  expect(account(ada).open).toHaveLength(1)
  // Po przerwie handel rusza od nowej ceny.
  price('HSI', 22_110)
  market.now = Date.parse('2026-12-22T06:20:00+01:00')
  await run(3 * MINUTE)
  expect(await act(ada, { kind: 'close', id })).toBeUndefined()
  await run(20 * MINUTE)
  expect(account(ada).open).toEqual([])
  expect(account(ada).closed[0].exit).toBeCloseTo(exitPrice(assetOf('HSI'), 22_110, true), 6)
})

test('powtórzone i równoczesne polecenia nie wydadzą dwa razy tych samych pieniędzy', async () => {
  const { market, player, act, account } = world(),
    ada = player('Ada'),
    order = { asset: 'BTC', long: true, stake: 6000, lever: 2 }
  market.slow = 5
  const answers = await Promise.all([
    act(ada, { kind: 'open', order }, 'raz'),
    act(ada, { kind: 'open', order }, 'raz'),
    act(ada, { kind: 'open', order }, 'dwa'),
    act(ada, { kind: 'open', order: { ...order, asset: 'ETH' } }, 'trzy'),
  ])
  expect(answers).toEqual([undefined, undefined, 'srodki', 'srodki'])
  expect(account(ada)).toMatchObject({ cash: 4000, open: [{ stake: 6000 }] })
})

test('bez kursu z giełdy nic się nie dzieje, a po powrocie serwer nadrabia historię', async () => {
  const { market, price, wait, run, player, open, account } = world(),
    ada = player('Ada')
  await open(ada, { sl: -0.5 })
  market.works = false
  expect(await open(ada)).toBe('gielda')
  await run(5 * MINUTE)
  price('BTC', 94)
  wait(1000)
  price('BTC', 100)
  await run(5 * MINUTE)
  expect(account(ada).open).toHaveLength(1)
  market.works = true
  await run(MINUTE)
  expect(account(ada).closed).toMatchObject([{ why: 'sl', pnl: -500 }])
})

test('ranking liczy to samo co rachunek, także po nocy, i nie zdradza stop lossów', async () => {
  const { market, price, run, player, open, account, table, arena } = world({
      now: Date.parse('2026-12-22T22:55:00+01:00'),
    }),
    [ada, bob] = [player('Ada'), player('Bob', 'Twitch')]
  player('Widz')
  await open(ada, { sl: -0.9, tp: 5 })
  await open(ada, { asset: 'ETH', long: false, lever: 20 })
  await open(bob, { long: false })
  price('BTC', 103)
  price('ETH', 99)
  await run(10 * MINUTE)
  market.now += MINUTE
  const mid = { BTC: 103, ETH: 99 }
  const value = (id: number) => worth(account(id), ({ id }) => mid[id as keyof typeof mid])
  // Bez kosztu nocy byłoby więcej: 0,05% kwoty 10 000 $ i 20 000 $.
  expect(account(ada).open.map(({ paid }) => paid)).toEqual([0.01, 0.005])
  const { rows, pulse, moves } = table()
  expect(rows).toMatchObject([
    { nick: 'Ada', platform: 'Discord', busy: true, trades: 2 },
    { nick: 'Bob', platform: 'Twitch' },
  ])
  expect(rows[0].value).toBeCloseTo(value(ada), 2)
  expect(rows[1].value).toBeCloseTo(value(bob), 2)
  expect(pulse.BTC).toEqual([1, 1, 2])
  expect(moves).toHaveLength(3)
  expect(moves.map(({ nick, platform }) => nick + ' ' + platform)).toEqual([
    'Bob Twitch',
    'Ada Discord',
    'Ada Discord',
  ])
  // Numer konta na platformie zostaje na serwerze.
  expect(JSON.stringify([table(), arena.card(ada)])).not.toContain('nr-')
  const card = arena.card(ada)!
  expect(card.open).toHaveLength(2)
  expect(JSON.stringify([card, moves])).not.toMatch(/"(sl|tp|trail|seen)"/)
  // Schowany gracz znika z rankingu, z ruchów i z kart.
  arena.hide(bob, true)
  expect(table().rows).toHaveLength(1)
  expect(table().moves).toHaveLength(2)
  expect(arena.card(bob)).toBeUndefined()
})

test('za zysk z otwartej pozycji serwer otwiera następną, a gdy zysk zniknie, zamyka cały rachunek', async () => {
  const { market, price, run, player, open, account, table, arena } = world(),
    [ada, bob] = [player('Ada'), player('Bob')]
  for (const id of [ada, bob]) await open(id, { stake: 10_000, lever: 20 })
  // Bez zysku nie ma już za co grać.
  expect(await open(ada, { stake: 10 })).toBe('srodki')
  price('BTC', 105)
  market.now += 5000
  // Kurs ruszył się między kliknięciem a serwerem, więc odrobina za dużo oznacza po prostu wszystko.
  expect(await open(ada, { asset: 'ETH', stake: 9999, lever: 20 })).toBeUndefined()
  const { cash, open: held } = account(ada)
  expect(held).toHaveLength(2)
  expect(held[0].stake).toBeLessThan(9999)
  expect(cash).toBe(-held[0].stake)
  expect(await open(ada, { stake: 10 })).toBe('srodki')
  expect(await open(bob, { asset: 'ETH', stake: 12_000 })).toBe('srodki')
  // Żadna pozycja z osobna nie straciła wkładu, ale razem nie pokrywają już zysku, za który gra Ada.
  price('ETH', 97)
  await run(3 * MINUTE)
  expect(account(ada).open).toHaveLength(2)
  price('BTC', 97.9)
  await run(2 * MINUTE)
  expect(account(ada)).toMatchObject({ cash: 0, open: [] })
  expect(account(ada).out).toBeGreaterThan(0)
  expect(account(ada).closed.map(({ why }) => why)).toEqual(['sunk', 'sunk'])
  expect(account(ada).closed.reduce((sum, { pnl }) => sum + pnl, 0)).toBeCloseTo(-10_000, 2)
  // Bob grał tym samym kursem bez piramidy i wciąż ma swoją pozycję.
  expect(account(bob).open).toHaveLength(1)
  expect(table().rows).toMatchObject([{ nick: 'Bob' }, { nick: 'Ada', value: 0, result: -100 }])
  expect(arena.mine(ada)!.news.filter(({ kind }) => kind === 'close')).toHaveLength(2)
})

test('wspólny margin call łapie też powolny spadek kilku instrumentów naraz', async () => {
  const { price, wait, run, player, open, account, sql } = world(),
    ada = player('Ada')
  await open(ada, { stake: 10_000, lever: 20 })
  price('BTC', 105)
  wait(5000)
  for (const asset of ['ETH', 'SOL'])
    expect(await open(ada, { asset, stake: 4500, lever: 20 })).toBeUndefined()
  expect(account(ada).cash).toBe(-9000)
  // Baza budzi rachunek już przy części spadku, a nie dopiero przy margin call którejś z pozycji.
  const [{ low }] = sql.all<{ low: number }>("SELECT low FROM positions WHERE asset = 'BTC'")
  expect(low).toBeGreaterThan(100)
  let step = 0
  while (account(ada).open.length && ++step < 60) {
    price('BTC', 105 - step * 0.12)
    price('ETH', 100 - step * 0.08)
    price('SOL', 100 - step * 0.08)
    await run(MINUTE)
  }
  await run(MINUTE)
  const { closed, cash, out } = account(ada)
  expect(closed.map(({ why }) => why)).toEqual(['sunk', 'sunk', 'sunk'])
  expect([cash, !!out]).toEqual([0, true])
  // Zamknięcie przyszło na czas: BTC jest jeszcze nad swoim margin call, a reszta przed utratą wkładu.
  for (const { pnl, stake } of closed) expect(pnl).toBeGreaterThan(-stake)
})

test('koniec miesiąca zamyka pozycje po ostatnim kursie rundy i zaczyna nową', async () => {
  const { market, price, run, player, open, account, table, arena } = world({
      now: Date.parse('2026-12-31T23:50:00+01:00'),
    }),
    ada = player('Ada')
  await open(ada, { tp: 9 })
  price('BTC', 104)
  await run(9 * MINUTE)
  market.now += 65_000
  // Ten skok jest już w nowej rundzie.
  price('BTC', 150)
  await run(3 * MINUTE)
  expect(account(ada)).toMatchObject({ round: '2027-01', cash: 10_000, open: [], closed: [] })
  const { past } = arena.mine(ada)!
  expect(past).toMatchObject({ round: '2026-12', trades: 1, tries: 1 })
  expect(past!.value).toBeGreaterThan(10_380)
  expect(past!.value).toBeLessThan(10_400)
  expect(table('2026-12').rows).toMatchObject([{ nick: 'Ada', value: past!.value }])
  expect(table().rows).toEqual([])
  expect(arena.table('2026-11')).toBeUndefined()
})

test('tabela zna wszystkie dawne rundy, w których ktoś grał', async () => {
  const { market, run, player, open, act, account, table } = world(),
    ada = player('Ada')
  expect(table().rounds).toEqual([])
  // W grudniu i w lutym Ada ma miejsce w rankingu, a w styczniu tylko otwiera pozycję.
  await open(ada)
  await run(2 * MINUTE)
  for (const [day, count] of [
    ['2027-01-12', 0],
    ['2027-02-09', 2],
    ['2027-02-10', 2],
    ['2027-02-11', 1],
    ['2027-03-09', 0],
  ] as const) {
    market.now = Date.parse(day + 'T16:00:00+01:00')
    await run(2 * MINUTE)
    for (let i = 0; i < count; i++) {
      await open(ada)
      await act(ada, { kind: 'close', id: account(ada).open[0].id })
    }
    if (day === '2027-01-12') await open(ada)
    await run(2 * MINUTE)
  }
  expect(table().round).toBe('2027-03')
  expect(table().rounds).toEqual(['2027-02', '2026-12'])
  expect(table('2026-12').rows).toMatchObject([{ nick: 'Ada' }])
})

test('nowe podejście liczy się od wszystkich pieniędzy', async () => {
  const { price, run, player, open, act, account, table } = world(),
    ada = player('Ada')
  expect(await act(ada, { kind: 'again' })).toBe('brak')
  await open(ada, { stake: 10_000, lever: 100 })
  price('BTC', 90)
  await run(2 * MINUTE)
  expect(account(ada).out).toBeGreaterThan(0)
  expect(await act(ada, { kind: 'again' })).toBeUndefined()
  expect(account(ada)).toMatchObject({ cash: 10_000 })
  await run(MINUTE)
  expect(table().rows[0]).toMatchObject({ tries: 2, result: -50 })
  expect(table().moves.map(({ kind }) => kind)).toEqual(['again', 'out', 'close', 'open'])
})

test('jedno konto na numer z platformy, nick bez podszywania się i bez powtórek', () => {
  const { arena } = world()
  const enter = (platform: string, subject: string, nick?: string) => {
    const found = arena.enter({ platform, subject, nick }, platform + subject)
    if (found === 'usuniete') throw Error()
    return arena.me(found.id, found.session)!
  }
  const ada = enter('Discord', '1', 'Ada')
  expect(ada).toMatchObject({ nick: 'Ada', platform: 'Discord', rules: 0 })
  expect(enter('Discord', '1', 'Ada').id).toBe(ada.id)
  expect(enter('Discord', '1', 'Ada_nowa').nick).toBe('Ada_nowa')
  const other = enter('Twitch', '1', 'ADA_NOWA')
  expect(other).toMatchObject({ nick: null, wanted: 'ADA_NOWA' })
  expect(enter('Kick', '7', 'N1tro').nick).toBeNull()
  expect(arena.name(other.id, 'Nitro_official')).toBe('zastrzezony')
  expect(arena.name(other.id, 'ada nowa')).toBeUndefined()
  // Drugi raz nicka się nie zmienia, a bez nicka nie da się przyjąć warunków.
  expect(arena.name(other.id, 'Ktoś inny')).toBe('zly')
  expect(arena.accept(enter('YouTube', '3').id, 2)).toBe(false)
  expect(arena.name(enter('YouTube', '3').id, 'Ada_Nowa')).toBe('zajety')
  // Wylogowanie unieważnia ciasteczko.
  arena.quit(ada.id)
  expect(arena.me(ada.id, 1)).toBeUndefined()
})

test('nick traci niewidoczne znaki i nadmiar spacji', () => {
  expect(nickOf('  Ada\u200b \u202e  z   Łodzi ')).toBe('Ada z Łodzi')
  for (const bad of ['', 'a', '\u200b\u200b\u200b', '---', 7, undefined]) expect(nickOf(bad)).toBeUndefined()
  expect([...nickOf('ż'.repeat(60))!]).toHaveLength(24)
})

test('usunięte konto znika od razu, a powrót jest możliwy dopiero w następnej rundzie', async () => {
  const { market, arena, player, open, run, table, sql } = world(),
    ada = player('Ada'),
    bob = player('Bob')
  await open(ada)
  await open(bob)
  await run(MINUTE)
  expect(table().rows).toHaveLength(2)
  expect(JSON.stringify(arena.dossier(ada))).toContain('nr-Ada')
  await arena.leave(ada, 'h1')
  expect(table().rows.map(({ nick }) => nick)).toEqual(['Bob'])
  for (const name of ['players', 'accounts', 'positions', 'trades', 'feed', 'boards', 'gone'])
    expect(JSON.stringify(sql.all(`SELECT * FROM ${name}`))).not.toContain('Ada"')
  const back = () => arena.enter({ platform: 'Discord', subject: 'nr-Ada', nick: 'Ada' }, 'h1')
  expect(back()).toBe('usuniete')
  market.now = Date.parse('2027-01-01T00:01:00+01:00')
  expect(back()).toMatchObject({ session: 1 })
})

test('bez przyjętych warunków i ponad limitem serwer odmawia', async () => {
  const { arena, player, open } = world()
  const guest = arena.enter({ platform: 'Discord', subject: '9', nick: 'Gość' }, 'x')
  if (guest === 'usuniete') throw Error()
  expect(await open(guest.id)).toBe('warunki')
  const ada = player('Ada')
  const answers = []
  for (let i = 0; i < 45; i++) answers.push(await open(ada, { stake: 10, lever: 1 }))
  expect(answers.slice(0, 40).every((answer) => answer === undefined)).toBe(true)
  expect(answers.slice(40)).toEqual(Array(5).fill('limit'))
})

test('z polecenia zostają tylko znane pola w dozwolonych granicach', () => {
  const order = { asset: 'BTC', long: true, stake: 100, lever: 10 }
  expect(stepOf({ kind: 'open', order: { ...order, entry: 1, paid: -5, night: 0, id: 'x' } })).toEqual({
    kind: 'open',
    order: { ...order, sl: undefined, tp: undefined, trail: undefined },
  })
  const bad: unknown[] = [
    ...[null, 7, [], {}, { kind: 'again2' }, { kind: 'open' }, { kind: 'close' }],
    ...[
      { asset: 'NIC' },
      { lever: 101 },
      { lever: 2.5 },
      { lever: 0 },
      { lever: '8' },
      { stake: -5 },
      { stake: NaN },
      { stake: '100' },
    ].map((change) => ({ kind: 'open', order: { ...order, ...change } })),
    ...[{ sl: 0.5 }, { sl: null }, { tp: -1 }, { trail: 0 }, { long: 1 }, { asset: '__proto__' }].map(
      (change) => ({
        kind: 'open',
        order: { ...order, ...change },
      }),
    ),
    ...[
      { kind: 'place', order, price: 0 },
      { kind: 'place', order, price: Infinity },
    ],
    ...[
      { kind: 'close', id: "x' OR 1" },
      { kind: 'close', id: 'x', part: 2 },
    ],
    ...[
      { kind: 'guard', id: 'x', change: { sl: 'a' } },
      { kind: 'shift', id: 'x' },
    ],
  ]
  for (const step of bad) expect(stepOf(step), JSON.stringify(step)).toBeUndefined()
})

test('para kont grających przeciwnie trafia do przeglądu', async () => {
  const { arena, player, open, act, account, run } = world(),
    [ada, bob, cyd] = ['Ada', 'Bob', 'Cyd'].map((nick) => player(nick))
  for (let i = 0; i < 3; i++) {
    await open(ada, { long: true })
    await open(bob, { long: false })
    await run(2 * MINUTE)
    await open(cyd, { long: true })
    for (const who of [ada, bob, cyd]) await act(who, { kind: 'close', id: account(who).open[0].id })
    await run(2 * MINUTE)
  }
  expect(arena.review().pary).toEqual([{ a: ada, b: bob, count: 3 }])
})

// Serwer zagląda tylko do rachunków, których mogła dotknąć cena. Drugi świat zagląda zawsze do wszystkich.
// Po tych samych losowych ruchach oba muszą mieć to samo.
// W połowie światów gracze wkładają wszystko, co mają, razem z zyskiem na papierze.
for (const [seed, bold] of [
  [11, false],
  [27, false],
  [58, true],
  [104, true],
  [131, true],
] as const)
  test(`wybieranie rachunków niczego nie gubi (${seed}${bold ? ', piramidy' : ''})`, async () => {
    const plain = memory()
    const curious = {
      ...plain,
      all: ((query: string, ...values: never[]) =>
        query.includes('low >= ?')
          ? plain.all(
              'SELECT DISTINCT player FROM positions WHERE asset = ? AND round = ?',
              values[0],
              values[1],
            )
          : plain.all(query, ...values)) as typeof plain.all,
    }
    const start = Date.parse('2026-12-29T21:30:00+01:00')
    const [a, b] = [world({ now: start }), world({ now: start, sql: curious })]
    const next = dice(seed),
      pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)],
      assets = ['BTC', 'ETH', 'EURPLN', 'XAU'],
      prices = new Map(assets.map((id) => [id, 100]))
    const players = ['Ada', 'Bob', 'Cyd', 'Dan'].map((nick) => (a.player(nick), b.player(nick)))
    // Przy piramidach kursy idą po 30 ruchów w jedną stronę, a gracze za nimi. Zwrot kończy zabawę.
    const trend = (i: number) => (bold ? (Math.floor(i / 30) % 2 ? -0.007 : 0.007) : 0)
    let hits = 0,
      borrowed = 0,
      sunk = 0
    for (let i = 0; i < 260; i++) {
      for (const id of assets) {
        const price = prices.get(id)! * (1 + (next() - 0.5) * (id === 'EURPLN' ? 0.004 : 0.02) + trend(i))
        prices.set(id, price)
        for (const w of [a, b]) w.price(id, price)
      }
      const who = pick(players),
        roll = next()
      const mine = a.arena.mine(who)!,
        p = pick(mine.account.open),
        asset = pick(assets)
      const order = {
        ...{ asset, long: next() > 0.5, stake: 50 + Math.floor(next() * 900), lever: pick(LEVERS) },
        ...(bold && {
          stake: Math.max(10, freeOf(mine.account, ({ id }) => prices.get(id)) * pick([0.5, 1])),
        }),
        ...(bold && { long: trend(i) > 0, lever: pick([10, 20, 50]), sl: undefined, tp: undefined }),
        ...{
          sl: pick([undefined, -0.3, -0.8]),
          tp: pick([undefined, 0.4, 2]),
          trail: pick([undefined, undefined, 0.25]),
        },
        ...(bold && { trail: undefined }),
      }
      const step = mine.account.out
        ? { kind: 'again' as const }
        : roll < 0.35
          ? { kind: 'open' as const, order }
          : roll < 0.45
            ? { kind: 'place' as const, order, price: prices.get(asset)! * (1 + (next() - 0.5) * 0.03) }
            : p && roll < (bold ? 0.48 : 0.55)
              ? { kind: 'close' as const, id: p.id, part: pick([0.25, 0.5, 1]) }
              : p && roll < 0.65
                ? {
                    kind: 'guard' as const,
                    id: p.id,
                    change: pick(
                      bold ? [{ sl: null }] : [{ sl: -0.2 }, { trail: 0.4 }, { tp: 0.3 }, { sl: null }],
                    ),
                  }
                : undefined
      if (step) expect(await a.act(who, step, 'k' + i)).toBe(await b.act(who, step, 'k' + i))
      const pause = pick([10_000, 40_000, MINUTE, 3 * MINUTE, 25 * MINUTE])
      for (const w of [a, b]) {
        w.wait(pause)
        await w.arena.tick()
      }
      const table = a.table()
      for (const id of players) {
        const [mineA, mineB] = [a, b].map((w) => w.arena.mine(id)!)
        const short = ({ account, wait }: typeof mineA) => ({
          cash: account.cash,
          wait: wait.length,
          out: account.out,
          closed: account.closed.map(({ asset, pnl, why, end }) => ({ asset, pnl, why, end })),
          open: account.open.map(({ asset, stake, entry, sl, paid }) => [
            ...[asset, stake, entry],
            ...[sl, paid].map((n) => n && +n.toFixed(9)),
          ]),
        })
        expect(short(mineA), `ruch ${i}`).toEqual(short(mineB))
        borrowed += +(mineA.account.cash < 0)
        sunk = Math.max(sunk, mineA.account.closed.filter(({ why }) => why === 'sunk').length)
        hits += mineA.account.closed.filter(({ why }) => why !== 'hand').length ? 1 : 0
        const row = table.rows.find((row) => row.id === id)
        if (row && table.at === a.market.now) {
          const known = a.sql.all<{ asset: string; price: number }>('SELECT asset, price FROM prices'),
            value = worth(mineA.account, (asset) => known.find((k) => k.asset === asset.id)?.price)
          expect(
            Math.abs(row.value - value),
            JSON.stringify([i, row, mineA, known, a.sql.all('SELECT * FROM positions WHERE player = ?', id)]),
          ).toBeLessThan(0.05)
        }
      }
    }
    expect(hits).toBeGreaterThan(50)
    if (bold) {
      expect(borrowed).toBeGreaterThan(40)
      expect(sunk).toBeGreaterThan(1)
    }
  })

test('konto nieużywane przez rok znika razem z nickiem w starych rankingach', async () => {
  const { player, open, arena, run, wait, sql, table } = world()
  const gone = player('Dawny')
  await open(gone)
  await run(MINUTE)
  expect(table().rows.map(({ nick }) => nick)).toEqual(['Dawny'])
  // Zamknięta runda ma gotowy ranking na stałe.
  wait(12 * 24 * HOUR)
  await arena.tick()
  expect(table('2026-12').rows).toHaveLength(1)
  wait(366 * 24 * HOUR)
  await arena.tick()
  expect(sql.all('SELECT id FROM players')).toEqual([])
  expect(arena.table('2026-12') ?? '').not.toContain('Dawny')
})
