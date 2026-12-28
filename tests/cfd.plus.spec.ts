import { test, expect } from './base'
import { exchange, join, list } from './cfd.base'
import { chartMinutes } from '../src/cfd/chartMinutes'
import { assetOf, assets } from '../src/cfd/market'
import { isOpen, lagOf } from '../src/cfd/hours'
import { world, MINUTE } from './serwer.base'
test('tylko na minutowym wykresie czterech walut łączymy sąsiednie próbki', () => {
  const rows = [10, 12, 8, 7].map((c, i) => ({ t: (i === 3 ? 4 : i) * 60000, o: c, h: c, l: c, c }))
  for (const id of ['EURUSD', 'GBPUSD', 'AUDUSD', 'NZDUSD']) {
    const result = chartMinutes(id, 60000, rows)
    expect(result[1]).toEqual({ ...rows[1], o: 10, l: 10 })
    expect(result[2]).toEqual({ ...rows[2], o: 12, h: 12 })
    expect(result[3]).toBe(rows[3])
    expect(rows[1].o).toBe(12)
    expect(chartMinutes(id, 300000, rows)).toBe(rows)
    expect(chartMinutes(id, 60000, [rows[0], { ...rows[1], h: 15 }])[1].o).toBe(12)
  }
  expect(chartMinutes('USDJPY', 60000, rows)).toBe(rows)
})
test('rachunki osobno rozliczają kontrakt XYZ i CME', async () => {
  const w = world(),
    ada = w.player('Adek')
  const xyz = assetOf('HLGOLD'),
    gold = assetOf('XAU')
  expect(lagOf(gold)).toBe(10 * MINUTE)
  expect(lagOf(xyz)).toBe(0)
  expect(isOpen(xyz, Date.parse('2026-12-26T12:00Z'))).toBe(true)
  await w.open(ada, { asset: xyz.id })
  await w.open(ada, { asset: gold.id })
  await w.run(3 * MINUTE)
  expect(w.account(ada).open.map((x) => x.asset)).toEqual([xyz.id])
  await w.run(10 * MINUTE)
  expect(
    w
      .account(ada)
      .open.map((x) => x.asset)
      .sort(),
  ).toEqual([xyz.id, gold.id])
})
test('filtry giełd i wykresy nowych instrumentów', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  const nav = list(page)
  for (const [group, market, n, choice] of [
    ['Akcje', 'GPW', 39, 'PKO BP'],
    ['Akcje', 'USA', 52, 'Microsoft'],
    ['Indeksy', 'GPW', 5, 'mWIG40'],
    ['Indeksy', 'USA', 10, 'Nasdaq 100'],
    ['Surowce', 'XYZ', 8, 'Miedź XYZ'],
  ] as const) {
    await nav.getByRole('button', { name: group, exact: true }).click()
    await nav.getByRole('group', { name: 'Rynek', exact: true }).getByRole('button', { name: market }).click()
    await expect(nav.locator('.desk-asset')).toHaveCount(n)
    await nav.locator('.desk-asset').filter({ hasText: choice }).click()
    await expect(page.locator('#desk-asset')).toHaveText(choice)
  }
  expect(assets.filter((a) => a.market === 'xyz')).toHaveLength(12)
})

test('środek ofert XYZ trafia z łącza na listę i wykres bez czekania na odświeżenie', async ({
  page,
  context,
}) => {
  await exchange(context)
  let send: (price: number) => void = () => {}
  await context.routeWebSocket(/api\.hyperliquid\.xyz/, (ws) => {
    ws.onMessage((raw) => {
      const { subscription } = JSON.parse(String(raw))
      if (subscription?.coin === 'xyz:GOLD' && subscription.type === 'activeAssetCtx')
        send = (price) =>
          ws.send(
            JSON.stringify({
              channel: 'activeAssetCtx',
              data: { coin: 'xyz:GOLD', ctx: { midPx: String(price), prevDayPx: '3600' } },
            }),
          )
    })
  })
  await join(page)
  const gold = list(page).locator('.desk-asset').filter({ hasText: 'Złoto XYZ' })
  await gold.click()
  await expect(gold.locator('.price')).not.toHaveText('…')
  await expect(async () => {
    send(3621.75)
    await expect(gold.locator('.price')).toContainText('621,75', { timeout: 500 })
  }).toPass({ timeout: 5000 })
  await expect(page.locator('.desk-chart > header strong')).toContainText('621,75')
})
