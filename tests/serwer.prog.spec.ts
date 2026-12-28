import { ranking, mine, notes, ticket } from './cfd.base'
import { ENTRY } from '../src/cfd/ledger'
import { HOUR, MINUTE, world } from './serwer.base'
import { expect, start, test } from './serwer.strona'

// Miejsce w rankingu dostaje, kto w tej rundzie zamknie pięć pozycji w co najmniej trzech różnych dniach.
const DAY = 24 * HOUR
const at = (text: string) => Date.parse(text + '+01:00')
type World = ReturnType<typeof world>
// Otwiera i zaraz zamyka tyle pozycji.
async function trade(
  { open, act, account }: Pick<World, 'open' | 'act' | 'account'>,
  player: number,
  times = 1,
) {
  for (let i = 0; i < times; i++) {
    expect(await open(player)).toBeUndefined()
    expect(await act(player, { kind: 'close', id: account(player).open[0].id })).toBeUndefined()
  }
}
async function round(w: World, player: number, times = 1) {
  await trade(w, player, times)
  await w.run(MINUTE)
}
const nicks = (list: { nick: string }[] = []) => list.map(({ nick }) => nick)

test('miejsce w rankingu jest po pięciu zamkniętych pozycjach w trzech dniach', async () => {
  const w = world({ now: at('2027-01-04T16:00:00') }),
    { market, table, player } = w
  const [ada, bob] = [player('Ada'), player('Bob')]
  // Pięć pozycji jednego dnia to za mało. Bob ma tylko otwartą.
  await round(w, ada, 5)
  await w.open(bob)
  await w.run(MINUTE)
  expect(table().rows).toEqual([])
  expect(table().waiting).toMatchObject([
    { nick: 'Ada', entry: { closed: 5, days: 1 } },
    { nick: 'Bob', entry: { closed: 0, days: 0 } },
  ])
  // Trzy dni po jednej pozycji też nie wystarczą.
  for (const day of [5, 6]) {
    market.now = at(`2027-01-0${day}T16:00:00`)
    await w.run(2 * MINUTE)
    await round(w, bob, 1)
    expect(nicks(table().rows)).toEqual([])
    if (day === 5) await round(w, ada, 1)
  }
  await round(w, ada, 1)
  expect(nicks(table().rows)).toEqual(['Ada'])
  expect(table().waiting).toMatchObject([{ nick: 'Bob', entry: { closed: 2, days: 2 } }])
  market.now = at('2027-01-07T16:00:00')
  await w.run(2 * MINUTE)
  await round(w, bob, 2)
  expect(nicks(table().rows)).toEqual(['Ada'])
  await round(w, bob, 1)
  expect(nicks(table().rows).sort()).toEqual(['Ada', 'Bob'])
  expect(table().waiting).toEqual([])
})

test('zamykanie po kawałku liczy się jako jedna pozycja, a dzień kończy się o północy w Polsce', async () => {
  const w = world({ now: at('2027-01-04T00:30:00') }),
    { market, table, player, open, act, account, run } = w,
    ada = player('Ada')
  await open(ada)
  const [{ id }] = account(ada).open
  for (const part of [0.2, 0.2, 0.2, 0.2]) await act(ada, { kind: 'close', id, part })
  await run(MINUTE)
  expect(account(ada).closed).toHaveLength(4)
  expect(table().waiting).toMatchObject([{ entry: { closed: 0, days: 0 } }])
  await act(ada, { kind: 'close', id })
  await run(MINUTE)
  expect(table().waiting).toMatchObject([{ entry: { closed: 1, days: 1 } }])
  // Ten sam dzień w Polsce, choć w Londynie był wtedy już następny.
  market.now = at('2027-01-04T23:50:00')
  await run(2 * MINUTE)
  await round(w, ada)
  expect(table().waiting).toMatchObject([{ entry: { closed: 2, days: 1 } }])
  market.now = at('2027-01-05T00:05:00')
  await run(2 * MINUTE)
  await round(w, ada)
  expect(table().waiting).toMatchObject([{ entry: { closed: 3, days: 2 } }])
})

test('grudniowa runda kończy się na starych zasadach', async () => {
  const w = world({ now: at('2026-12-31T23:40:00') }),
    [ada, bob] = [w.player('Ada'), w.player('Bob')]
  await w.open(ada)
  await w.run(MINUTE)
  expect(nicks(w.table().rows)).toEqual(['Ada'])
  expect(w.table().waiting).toEqual([])
  await w.run(25 * MINUTE)
  expect(w.table().round).toBe('2027-01')
  expect(nicks(w.table('2026-12').rows)).toEqual(['Ada'])
  expect(w.arena.mine(ada)!.past).toMatchObject({ trades: 1, ranked: true })
  // Bob w grudniu tylko się zalogował.
  expect(w.arena.mine(bob)!.past).toMatchObject({ trades: 0, ranked: false })
})

test('pozycję z końca rundy zamyka ostatni dzień miesiąca, a potem gracz wie, czy miał miejsce', async () => {
  const w = world({ now: at('2027-01-28T16:00:00') }),
    { market, player, table, arena } = w
  const [ada, bob, ewa] = [player('Ada'), player('Bob'), player('Ewa')]
  await round(w, ada, 3)
  await round(w, bob, 4)
  market.now = at('2027-01-31T16:00:00')
  await w.run(2 * MINUTE)
  await round(w, ada, 1)
  await round(w, bob, 1)
  market.now = at('2027-01-31T23:50:00')
  await w.run(2 * MINUTE)
  // Ta pozycja zamknie się sama równo o północy. To dalej 31 stycznia, więc Bob ma dwa dni, a nie trzy.
  await w.open(bob)
  await w.open(ada)
  market.now = at('2027-02-01T00:10:00')
  await w.run(10 * MINUTE)
  expect(table('2027-01').rows).toEqual([])
  expect(arena.mine(ada)!.past).toMatchObject({ round: '2027-01', ranked: false })
  // Miesiąc bez nikogo w rankingu nie trafia na listę dawnych rund.
  expect(table().rounds).toEqual([])
  // Ewa tylko się zalogowała.
  expect(arena.mine(ewa)!.past).toMatchObject({ trades: 0, ranked: false })
  // W lutym Ada gra tyle, ile trzeba.
  for (const day of ['02', '03', '04']) {
    market.now = at(`2027-02-${day}T16:00:00`)
    await w.run(2 * MINUTE)
    await round(w, ada, 2)
  }
  market.now = at('2027-03-01T00:10:00')
  await w.run(10 * MINUTE)
  expect(nicks(table('2027-02').rows)).toEqual(['Ada'])
  expect(arena.mine(ada)!.past).toMatchObject({ round: '2027-02', ranked: true })
  expect(table().rounds).toEqual(['2027-02'])
})

test('po usunięciu konta nie zostaje licznik do rankingu', async () => {
  const w = world({ now: at('2027-01-04T16:00:00') }),
    ada = w.player('Ada')
  await round(w, ada, 2)
  expect(w.arena.dossier(ada).droga).toEqual([{ runda: '2027-01', zamkniete: 2, dni: 1 }])
  await w.arena.leave(ada, 'h1')
  expect(w.sql.all('SELECT * FROM entries')).toEqual([])
})

test('samouczek i regulamin mówią o progu', async ({ page, stand }) => {
  const w = await stand({ now: at('2027-01-04T16:00:00'), tour: true })
  await start(page, w)
  const tour = page.getByRole('dialog', { name: 'Samouczek' })
  for (const next = tour.getByRole('button', { name: 'Dalej' }); ; await next.click())
    if (await tour.getByRole('heading', { name: 'Wyprzedź resztę' }).count()) break
  await expect(tour).toContainText('Miejsce dostajesz po 5 zamkniętych pozycjach w 3 różnych dniach.')
  await page.goto(w.home + '#regulamin')
  await expect(page.locator('main#regulamin')).toContainText(
    `zamknie ${ENTRY.closed} pozycji w co najmniej ${ENTRY.days} różnych dniach`,
  )
})

test('strona mówi, ile brakuje do rankingu, i kto jeszcze czeka', async ({ page, stand }) => {
  test.slow()
  const w = await stand({ now: at('2027-01-04T16:00:00') })
  const rival = w.player('Rywal')
  await trade(w, rival, 2)
  await w.pass(page, MINUTE)
  await start(page, w)
  const board = ranking(page),
    gate = board.getByRole('group', { name: 'Droga do rankingu' }),
    place = page.locator('.desk-top')
  await expect(gate).toContainText('Zamknij jeszcze 5 pozycji, w 3 różnych dniach.')
  await expect(place).toContainText('jeszcze 5 pozycji i 3 dni')
  await expect(board).toContainText('Rywal')
  await expect(board.getByRole('listitem').filter({ hasText: 'Rywal' })).toContainText('2/5')
  const play = async (times: number) => {
    for (let i = 0; i < times; i++) {
      await ticket(page)
        .getByRole('button', { name: /^Kup ×/ })
        .click()
      const own = mine(page).getByRole('listitem')
      await expect(own).toHaveCount(1)
      await expect(own).not.toHaveAttribute('aria-busy', 'true')
      await own.getByRole('button', { name: 'Zamknij', exact: true }).click()
      await expect(own).toHaveCount(0)
    }
  }
  await play(3)
  await expect(gate).toContainText('Zamknij jeszcze 2 pozycje, każdą innego dnia.')
  await expect(place).toContainText('jeszcze 2 pozycje i 2 dni')
  await expect(board.getByRole('listitem').filter({ hasText: '(Ty)' })).toContainText('3/5')
  // Karta czekającego gracza też działa.
  await board.getByRole('button', { name: /Rywal/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Do rankingu brakuje')
  await page.getByRole('dialog').getByRole('button', { name: 'Zamknij', exact: true }).click()
  for (let day = 0; day < 2; day++) {
    await w.exchange.leap(page, DAY)
    await w.pass(page, MINUTE)
    await play(1)
  }
  await expect(gate).toHaveCount(0)
  await expect(place).toContainText('1.')
  await expect(notes(page).filter({ hasText: 'Jesteś w rankingu' })).toHaveCount(1)
})
