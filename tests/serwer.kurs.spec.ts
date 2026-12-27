import { expect, test } from '@playwright/test'
import { assetOf } from '../src/cfd/market'
import { commandOf } from '../worker/steps'
import { MINUTE, world } from './serwer.base'

// Rzadko handlowana moneta: ostatnia transakcja stoi, a oferty kupna i sprzedaży już odjechały. Kto widzi to
// na innej giełdzie, nie może na tym zarobić.
const half = assetOf('SUSHI').spread / 2
const order = { asset: 'SUSHI', long: true, stake: 1000, lever: 10 }

test('kupno po stojącym kursie idzie po środku ofert, więc nie daje darmowego zysku', async () => {
  const { price, offer, wait, run, player, open, account } = world(),
    ada = player('Ada')
  offer('SUSHI', 101)
  await open(ada, order)
  expect(account(ada).open[0].entry).toBeCloseTo(101 * (1 + half), 9)
  // Pierwsza transakcja dogania oferty. Gracz ma stratę z samego spreadu, a nie dziesięć procent zysku.
  wait(1000)
  price('SUSHI', 101)
  await run(MINUTE)
  expect(account(ada).open).toHaveLength(1)
})

test('gra na spadek też nie zarobi na stojącym kursie', async () => {
  const { offer, player, open, account } = world(),
    ada = player('Ada')
  offer('SUSHI', 99)
  await open(ada, { ...order, long: false })
  expect(account(ada).open[0].entry).toBeCloseTo(99 * (1 - half), 9)
})

test('gdy oferty są gorsze dla rynku niż dla gracza, liczy się ostatnia transakcja', async () => {
  const { offer, player, open, account } = world(),
    ada = player('Ada')
  offer('SUSHI', 99)
  await open(ada, order)
  expect(account(ada).open[0].entry).toBeCloseTo(100 * (1 + half), 9)
})

test('zamknięcie po stojącym kursie nie ucieknie przed stratą', async () => {
  const { offer, player, open, act, account } = world(),
    [ada, bob] = [player('Ada'), player('Bob', 'Twitch')]
  await open(ada, order)
  await open(bob, { ...order, long: false })
  for (const [who, middle] of [
    [ada, 98],
    [bob, 102],
  ]) {
    offer('SUSHI', middle)
    expect(await act(who, { kind: 'close', id: account(who).open[0].id })).toBeUndefined()
  }
  expect(account(ada).closed[0].exit).toBeCloseTo(98 * (1 - half), 9)
  expect(account(bob).closed[0].exit).toBeCloseTo(102 * (1 + half), 9)
})

test('gdy kurs odjechał za daleko, serwer nie otwiera pozycji, która od razu byłaby na minusie', async () => {
  const { offer, player, open, account } = world(),
    ada = player('Ada')
  offer('SUSHI', 103)
  expect(await open(ada, order)).toBe('stoi')
  expect(account(ada)).toMatchObject({ cash: 10_000, open: [] })
  // Bez dużej dźwigni ta sama różnica niczym nie grozi.
  expect(await open(ada, { ...order, lever: 2 })).toBeUndefined()
})

test('bez ofert z giełdy nie ma handlu krypto, a akcje ich nie potrzebują', async () => {
  const { market, player, open, account } = world(),
    ada = player('Ada')
  market.offers = false
  expect(await open(ada, order)).toBe('gielda')
  expect(account(ada).open).toHaveLength(0)
  expect(await open(ada, { asset: 'NVDA' })).toBeUndefined()
})

test('serwer odrzuca dźwignię, której strona na tej monecie nie pokazuje', () => {
  for (const kind of ['open', 'place'] as const) {
    const step = (asset: string, lever: number) =>
      commandOf({ kind, order: { ...order, asset, lever }, ...(kind === 'place' ? { price: 1 } : {}) })
    expect(step('SUSHI', 20)).toBeDefined()
    expect(step('SUSHI', 50)).toBeUndefined()
    expect(step('BTC', 100)).toBeDefined()
  }
})
