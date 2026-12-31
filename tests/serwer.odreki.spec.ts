import { expect, test } from '@playwright/test'
import { entryPrice, exitPrice, assetOf } from '../src/cfd/market'
import { MINUTE, TUESDAY, world } from './serwer.base'

// Nowy Jork i waluty mają kurs na żywo, więc polecenie nie może czekać na koniec minuty.
test.skip(({ isMobile, browserName }) => isMobile || browserName === 'webkit', 'Bez przeglądarki.')

const nvda = assetOf('NVDA')
const start = TUESDAY + 20_000
const order = { asset: 'NVDA', long: true, stake: 1000, lever: 5 }

for (const id of ['NVDA', 'EURPLN'])
  test(`${id}: otwarcie i zamknięcie wchodzą od ręki, po kursie z tej chwili`, async () => {
    const { price, wait, player, open, act, account, arena } = world({ now: start }),
      ada = player('Ada'),
      asset = assetOf(id)
    price(id, 101)
    wait(3000)
    expect(await open(ada, { ...order, asset: id })).toBeUndefined()
    const [p] = account(ada).open
    expect(p).toMatchObject({ entry: entryPrice(asset, 101, true), at: start + 3000 })
    expect(arena.mine(ada)!.wait).toEqual([])
    price(id, 102)
    wait(5000)
    expect(await act(ada, { kind: 'close', id: p.id })).toBeUndefined()
    expect(account(ada).open).toEqual([])
    expect(account(ada).closed[0]).toMatchObject({
      ...{ exit: exitPrice(asset, 102, true), end: start + 8000, why: 'hand' },
    })
  })

test('po starej transakcji nie da się zagrać: polecenie czeka na następną, ale nie na koniec minuty', async () => {
  const { market, price, hush, wait, player, open, account, arena } = world({ now: start }),
    ada = player('Ada')
  // Na innych giełdach kurs już uciekł, a u nas od 40 sekund nikt nie handluje.
  hush('NVDA', start - 40_000)
  await open(ada, order)
  expect(account(ada).open).toEqual([])
  expect(arena.mine(ada)!.wait).toMatchObject([{ asset: 'NVDA', due: start }])
  // Serwer sam zagląda co kilka sekund, dopóki czeka świeże polecenie.
  expect(arena.pause()).toBe(4000)
  wait(4000)
  expect(await arena.tick()).toBe(true)
  expect(account(ada).open).toEqual([])
  price('NVDA', 103)
  wait(1000)
  hush('NVDA')
  wait(3000)
  await arena.tick()
  expect(account(ada).open[0]).toMatchObject({ entry: entryPrice(nvda, 103, true), at: market.now })
  expect(market.now - start).toBe(8000)
  expect(arena.mine(ada)!.wait).toEqual([])
  expect(arena.pause()).toBe(MINUTE)
})

test('częste zaglądanie pyta tylko o to, na co ktoś czeka, i po dziesięciu minutach ustaje', async () => {
  const { market, hush, wait, player, open, act, account, arena } = world({ now: start }),
    ada = player('Ada')
  await open(ada, { asset: 'BTC' })
  await arena.tick()
  hush('NVDA', start - 40_000)
  await open(ada, order)
  const { asked } = market
  wait(4000)
  await arena.tick()
  expect(market.asked - asked).toBeLessThanOrEqual(1)
  wait(9 * MINUTE)
  expect(arena.pause()).toBe(4000)
  wait(MINUTE)
  expect(arena.pause()).toBe(MINUTE)
  // Zmiana stop lossa wchodzi z następną minutą, a na stronie widać ją od razu. Nie ma po co się spieszyć.
  hush('NVDA')
  await open(ada, { ...order, asset: 'TSLA' })
  const { id } = account(ada).open.find((p) => p.asset === 'TSLA')!
  await act(ada, { kind: 'guard', id, change: { sl: -0.5 } })
  expect(arena.pause()).toBe(MINUTE)
})

test('kilka czekających poleceń różnych graczy wchodzi za jednym zajrzeniem', async () => {
  const { price, hush, wait, player, open, account, arena } = world({ now: start }),
    players = [player('Ada'), player('Bob', 'Twitch')],
    assets = ['NVDA', 'TSLA', 'EURPLN']
  for (const id of assets) hush(id, start - 40_000)
  for (const who of players) for (const asset of assets) await open(who, { ...order, asset })
  for (const [i, id] of assets.entries()) price(id, 101 + i)
  wait(1000)
  for (const id of assets) hush(id)
  wait(3000)
  await arena.tick()
  for (const who of players) {
    const { open } = account(who)
    expect(open).toHaveLength(3)
    for (const [i, id] of assets.entries())
      expect(open.find((p) => p.asset === id)!.entry).toBeCloseTo(entryPrice(assetOf(id), 101 + i, true), 9)
  }
  expect(arena.pause()).toBe(MINUTE)
})

test('ruch sprzed kliknięcia nie zamyka nowej pozycji, a starej w tej samej minucie nie odpuszcza', async () => {
  const { price, wait, run, player, open, account } = world({ now: TUESDAY }),
    [ada, bob] = [player('Ada'), player('Bob', 'Twitch')]
  await open(ada, { ...order, sl: -0.2 })
  await run(2 * MINUTE)
  // W jednej minucie kurs spada o 5% i wraca, a dopiero potem Bob otwiera pozycję z takim samym stop lossem.
  wait(10_000)
  price('NVDA', 95)
  wait(10_000)
  price('NVDA', 100)
  wait(10_000)
  await open(bob, { ...order, sl: -0.2 })
  expect(account(bob).open).toHaveLength(1)
  await run(3 * MINUTE)
  expect(account(ada).closed[0]).toMatchObject({ why: 'sl' })
  expect(account(bob).open).toHaveLength(1)
  // Od następnej minuty pilnuje także jego.
  price('NVDA', 95)
  await run(3 * MINUTE)
  expect(account(bob).closed[0]).toMatchObject({ why: 'sl' })
})

test('ręczne zamknięcie nie ucieknie przed stop lossem z minuty, która już się skończyła', async () => {
  const { price, wait, player, open, act, account } = world({ now: TUESDAY + 5000 }),
    ada = player('Ada')
  await open(ada, { ...order, sl: -0.2 })
  const { id } = account(ada).open[0]
  wait(MINUTE)
  price('NVDA', 95)
  wait(20_000)
  price('NVDA', 104)
  // Minuta z dołkiem skończyła się przed sekundą. Serwer nie czeka z nią do następnej.
  wait(36_000)
  expect(await act(ada, { kind: 'close', id })).toBe('brak')
  expect(account(ada).closed).toMatchObject([{ why: 'sl' }])
})

test('zaraz po otwarciu giełdy nikt nie zagra po wczorajszej cenie', async () => {
  // 15:30:05 w Polsce, a pierwszej transakcji jeszcze nie było.
  const opening = Date.parse('2026-12-22T15:30:00+01:00'),
    { price, hush, wait, player, open, account, arena } = world({ now: opening + 5000 }),
    ada = player('Ada')
  hush('NVDA', opening - 17.5 * 60 * MINUTE)
  await open(ada, order)
  expect(account(ada).open).toEqual([])
  price('NVDA', 110)
  wait(1000)
  hush('NVDA')
  wait(3000)
  await arena.tick()
  expect(account(ada).open[0].entry).toBeCloseTo(entryPrice(nvda, 110, true), 9)
  // Tuż przed otwarciem ostatnia transakcja z wczoraj też nie wystarczy, choćby zegary się rozjechały.
  const late = world({ now: opening + 5000 }),
    bob = late.player('Bob')
  late.hush('NVDA', opening - 1000)
  await late.open(bob, order)
  expect(late.account(bob).open).toEqual([])
})

test('gdy szybki kurs milczy, polecenie wchodzi po staremu, z następną pełną minutą', async () => {
  const { market, price, wait, run, player, open, account, arena } = world({ now: start }),
    ada = player('Ada')
  market.live = false
  expect(await open(ada, order)).toBeUndefined()
  expect(arena.mine(ada)!.wait).toHaveLength(1)
  wait(10_000)
  price('NVDA', 104)
  await run(4 * MINUTE)
  expect(account(ada).open[0].entry).toBeCloseTo(entryPrice(nvda, 104, true), 9)
})

test('zlecenie stop wchodzi na listę od razu i działa dopiero od następnej minuty', async () => {
  const { price, wait, run, player, act, account } = world({ now: TUESDAY + 5000 }),
    ada = player('Ada')
  price('NVDA', 106)
  wait(10_000)
  price('NVDA', 100)
  wait(10_000)
  expect(await act(ada, { kind: 'place', order, price: 105 })).toBeUndefined()
  expect(account(ada).orders).toHaveLength(1)
  await run(3 * MINUTE)
  expect(account(ada).orders).toHaveLength(1)
  price('NVDA', 107)
  await run(3 * MINUTE)
  expect(account(ada)).toMatchObject({ orders: [], open: [{ asset: 'NVDA' }] })
})

test('po zamknięciu pozycji jej czekające zmiany znikają bez fałszywego komunikatu', async () => {
  const { run, wait, player, open, act, account, arena } = world({ now: start }),
    ada = player('Ada')
  await open(ada, order)
  const { id } = account(ada).open[0]
  await act(ada, { kind: 'guard', id, change: { sl: -0.3 } })
  expect(arena.mine(ada)!.wait).toHaveLength(1)
  wait(2000)
  await act(ada, { kind: 'close', id })
  expect(arena.mine(ada)!.wait).toEqual([])
  await run(3 * MINUTE)
  expect(arena.mine(ada)!.news.filter(({ kind }) => kind === 'lost')).toEqual([])
})

test('waluta kupiona tuż po 23:00 nie płaci za noc, która zaczęła się przed kupnem', async () => {
  const { run, wait, player, open, account, table, market } = world({
      now: Date.parse('2026-12-22T22:55:30+01:00'),
    }),
    [ada, bob] = [player('Ada'), player('Bob', 'Twitch')],
    euro = { asset: 'EURPLN', long: true, stake: 5000, lever: 20 }
  await open(ada, euro)
  await run(4 * MINUTE)
  market.now = Date.parse('2026-12-22T23:00:20+01:00')
  await open(bob, euro)
  await run(4 * MINUTE)
  wait(MINUTE)
  expect(account(ada).open[0].paid).toBeGreaterThan(0)
  expect(account(bob).open[0].paid ?? 0).toBe(0)
  // Ranking liczy baza osobnym rachunkiem i musi wyjść to samo.
  const rows = table()
  const of = (nick: string) => [...rows.rows, ...rows.waiting].find((row) => row.nick === nick)!
  const { spread } = assetOf('EURPLN')
  expect(of('Bob').result).toBeCloseTo(((-spread * 20 * 5000) / 10_000) * 100, 1)
  expect(of('Bob').result).toBeGreaterThan(of('Ada').result)
})
