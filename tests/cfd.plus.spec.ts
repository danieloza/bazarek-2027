import { test, expect } from './base'
import { exchange, join, list } from './cfd.base'
import { chartMinutes } from '../src/cfd/chartMinutes'
import { assetOf, assets, offered } from '../src/cfd/market'
import { isOpen, lagOf } from '../src/cfd/hours'
import { leversOf } from '../src/cfd/ledger'
import { sourceFrom, middleFrom } from '../worker/prices'
import { stepOf } from '../worker/steps'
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
test('na telefonie rynki stoją w jednym pasku, a instrumenty pod nim zostają niskie', async ({
  page,
  context,
}) => {
  await exchange(context)
  await join(page)
  const nav = list(page),
    venues = nav.getByRole('group', { name: 'Rynek' }),
    tall = async (of: typeof nav) => (await of.boundingBox())!.height
  for (const group of ['Akcje', 'Indeksy']) {
    await nav.getByRole('button', { name: group, exact: true }).click()
    await expect(venues).toBeVisible()
    const rows = nav.locator('.desk-rows li').first()
    if ((page.viewportSize()?.width ?? 0) >= 1140) continue
    expect(await tall(venues)).toBeLessThan(60)
    expect(await tall(rows)).toBeLessThan(70)
    // Ostatni rynek jest za krawędzią, więc trzeba dać się do niego przewinąć.
    await venues.getByRole('button').last().click()
    await expect(venues.getByRole('button').last()).toHaveAttribute('aria-pressed', 'true')
    await expect(rows).toBeInViewport()
  }
})
test('na wycofany kontrakt z opóźnionym kursem nie da się już wejść, a dawną pozycję da się zamknąć', () => {
  const order = { long: true, stake: 100, lever: 10 }
  for (const id of ['XAU', 'XAG', 'OIL']) {
    expect(assetOf(id).old).toBe(true)
    expect(stepOf({ kind: 'open', order: { ...order, asset: id } })).toBeUndefined()
    expect(stepOf({ kind: 'place', order: { ...order, asset: id, price: 90 } })).toBeUndefined()
  }
  expect(stepOf({ kind: 'open', order: { ...order, asset: 'HLGOLD' } })).toBeTruthy()
  expect(stepOf({ kind: 'close', id: 'p1' })).toBeTruthy()
  // Poza giełdami w Europie i Hongkongu wszystko, czym można grać, ma kurs na żywo.
  expect([...new Set(offered.filter((a) => lagOf(a)).map((a) => a.market))].sort()).toEqual([
    ...['amsterdam', 'gpw', 'hongkong', 'london', 'madrid', 'milan', 'paris', 'xetra'],
  ])
})
test('rachunki osobno rozliczają kontrakt na złoto i dawną pozycję z CME', async () => {
  const w = world(),
    ada = w.player('Adek')
  const xyz = assetOf('HLGOLD'),
    gold = assetOf('XAU')
  expect(lagOf(gold)).toBe(10 * MINUTE)
  expect(lagOf(xyz)).toBe(0)
  expect(isOpen(xyz, Date.parse('2026-12-26T12:00Z'))).toBe(true)
  await w.open(ada, { asset: xyz.id })
  await w.open(ada, { asset: gold.id })
  // Kontrakt ma kurs z tej samej chwili, więc wchodzi od ręki. CME czeka na pierwszą cenę po kliknięciu.
  expect(w.account(ada).open.map((x) => x.asset)).toEqual([xyz.id])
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
test('na kontrakcie, którym nikt akurat nie handluje, nie da się wejść po starej cenie', async () => {
  const w = world({ first: { HLPALLADIUM: 1000 } }),
    ada = w.player('Adek'),
    { spread } = assetOf('HLPALLADIUM'),
    order = { asset: 'HLPALLADIUM', stake: 1000, lever: 5 }
  // Oferty odjechały o 2%, a ostatnia transakcja jest sprzed kilku minut. Gracz widzi oferty na ekranie.
  w.wait(5 * MINUTE)
  w.offer('HLPALLADIUM', 1020)
  await w.open(ada, order)
  expect(w.account(ada).open[0].entry).toBeCloseTo(1020 * (1 + spread / 2), 6)
  await w.open(ada, { ...order, long: false })
  expect(w.account(ada).open.find((p) => !p.long)!.entry).toBeCloseTo(1000 * (1 - spread / 2), 6)
  // Bez ofert z tej chwili nie ma transakcji, a przy dużej dźwigni różnica zabrałaby za dużo wkładu.
  expect(await w.open(ada, { ...order, lever: 50 })).toBe('stoi')
  w.market.offers = false
  expect(await w.open(ada, order)).toBe('gielda')
  expect(w.account(ada).open).toHaveLength(2)
})
test('serwer bierze ostatnie minuty kontraktu osobno i dokleja je do starszej historii', async () => {
  const real = globalThis.fetch,
    asked: string[] = []
  globalThis.fetch = async (input) => {
    const url = String(input)
    asked.push(url)
    const bar = (minute: number, price: number) => [minute * MINUTE, price, price, price, price]
    return Response.json(
      url.includes('now=')
        ? { middle: 7, candles: [bar(100, 5), bar(101, 6)] }
        : { candles: [bar(98, 3), bar(99, 4), bar(100, 1)] },
    )
  }
  try {
    const gold = assetOf('HLGOLD'),
      source = sourceFrom('https://kursy.test/k')
    const closes = async (from: number) => (await source(gold, 60, from * MINUTE)).map(({ c }) => c)
    expect(await closes(100)).toEqual([5, 6])
    expect(asked).toEqual(['https://kursy.test/k?now=HLGOLD'])
    expect(await closes(98)).toEqual([3, 4, 5, 6])
    expect(await middleFrom('https://kursy.test/k')(gold)).toBe(7)
    await source(assetOf('XAU'), 60, 0)
    expect(asked.at(-1)).toBe('https://kursy.test/k?id=XAU&step=60')
  } finally {
    globalThis.fetch = real
  }
})
test('spread nigdzie nie jest węższy niż szum kursu na giełdzie', () => {
  // Zmierzone 28.12.2026 na pięciu dniach minutowych: ile zarabiał bot, który łapie samo odbijanie kursu, w procentach.
  const noise = {
    ...{ DOM: 0.306, MAB: 0.235, MBR: 0.204, NEU: 0.196, LWB: 0.175, BHW: 0.172, DVL: 0.171, '11B': 0.118 },
    ...{ KTY: 0.099, WPL: 0.092, ENAPL: 0.092, CAR: 0.081, ING: 0.069, ASB: 0.068, GPW: 0.065, MIL: 0.064 },
    ...{ BFT: 0.062, CDR: 0.059, CPS: 0.052, PEO: 0.051, HLJP225: 0.053, HLKR200: 0.028, COIN: 0.027 },
    // Spółki z innych krajów, zmierzone tak samo 31.12.2026.
    ...{ NIO: 0.195, STLA: 0.163, NOK: 0.068, TM: 0.067, BNTX: 0.063, LULU: 0.057, VALE: 0.055, P911: 0.042 },
    // Dołożone 2.01.2027: te, którym nie wystarczał zwykły spread swojej grupy.
    ...{
      WDC: 0.066,
      STXUS: 0.081,
      PANW: 0.073,
      CRWD: 0.085,
      FTNT: 0.078,
      ZS: 0.107,
      NET: 0.09,
      DDOG: 0.065,
      RDDT: 0.089,
    },
    ...{
      SNAP: 0.082,
      DASHUS: 0.065,
      CROX: 0.074,
      LCID: 0.207,
      ASTS: 0.069,
      OKLO: 0.106,
      MARA: 0.102,
      RIOT: 0.078,
      AMC: 0.16,
    },
    ...{
      MRNA: 0.132,
      HIMS: 0.066,
      IONQ: 0.199,
      NBIS: 0.094,
      GRAB: 0.25,
      CHKP: 0.089,
      WIX: 0.16,
      MNDY: 0.138,
      FMX: 0.09,
    },
    ...{
      SBSW: 0.084,
      HFG: 0.197,
      RNO: 0.072,
      UBI: 0.242,
      PIRC: 0.074,
      JUVE: 0.083,
      HK0700: 0.075,
      HK1810: 0.092,
      HK1211: 0.096,
    },
    ...{
      HK3750: 0.096,
      HK3690: 0.101,
      HK0981: 0.084,
      HK0992: 0.099,
      HK9992: 0.086,
      HK1024: 0.086,
      HK0175: 0.108,
      HK2020: 0.071,
      HK2318: 0.09,
    },
    ...{
      HK0939: 0.091,
      HK0941: 0.074,
      HK0883: 0.113,
      SNT: 0.119,
      CRI: 0.161,
      VRC: 0.167,
      DIA: 0.214,
      DIG: 0.168,
      CBF: 0.253,
    },
    ...{
      RBW: 0.257,
      APR: 0.237,
      TXT: 0.213,
      TEN: 0.216,
      PXM: 0.186,
      COG: 0.263,
      EAT: 0.29,
      PKP: 0.291,
      PCR: 0.231,
    },
    ...{ AMCPL: 0.299, WIGGAMES5: 0.034 },
  }
  for (const [id, percent] of Object.entries(noise))
    expect(assetOf(id).spread * 100, id).toBeGreaterThan(percent * 1.25)
  expect(Math.max(...leversOf(assetOf('MAB')))).toBeLessThan(20)
})
test('filtry giełd i wykresy nowych instrumentów', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  const nav = list(page)
  for (const [group, market, n, choice] of [
    ['Akcje', 'GPW', 55, 'Synektik'],
    ['Akcje', 'USA', 284, 'SpaceX'],
    ['Akcje', 'Frankfurt', 39, 'Munich Re'],
    ['Akcje', 'Paryż', 29, 'LVMH'],
    ['Akcje', 'Amsterdam', 10, 'Adyen'],
    ['Akcje', 'Mediolan', 12, 'Enel'],
    ['Akcje', 'Madryt', 9, 'Inditex'],
    ['Akcje', 'Hongkong', 21, 'Tencent'],
    ['Akcje', '24/7', 4, 'Samsung'],
    ['Indeksy', 'GPW', 7, 'WIG-Banki'],
    ['Indeksy', 'USA', 40, 'Russell 2000 ETF'],
    ['Indeksy', '24/7', 4, 'US100'],
    ['Indeksy', 'Frankfurt', 6, 'Euro Stoxx 50'],
    ['Indeksy', 'Paryż', 2, 'CAC Next 20'],
    ['Indeksy', 'Amsterdam', 2, 'AEX'],
    ['Indeksy', 'Londyn', 2, 'FTSE 100'],
    ['Indeksy', 'Mediolan', 1, 'FTSE MIB'],
    ['Indeksy', 'Madryt', 1, 'IBEX 35'],
    ['Indeksy', 'Hongkong', 3, 'Hang Seng Tech'],
    ['Surowce', '24/7', 8, 'Złoto'],
    ['Surowce', 'USA', 6, 'Pszenica ETF'],
  ] as const) {
    await nav.getByRole('button', { name: group, exact: true }).click()
    await nav.getByRole('group', { name: 'Rynek', exact: true }).getByRole('button', { name: market }).click()
    await expect(nav.locator('.desk-asset')).toHaveCount(n)
    await nav.locator('.desk-asset').filter({ hasText: choice }).click()
    await expect(page.locator('#desk-asset')).toHaveText(choice)
  }
  // Wszystkie waluty są z jednego rynku, więc nie ma czego filtrować.
  await nav.getByRole('button', { name: 'Waluty', exact: true }).click()
  await expect(nav.getByRole('group', { name: 'Rynek', exact: true })).toHaveCount(0)
  await expect(nav.locator('.desk-asset')).toHaveCount(32)
  await expect(nav).not.toContainText(/XYZ|CME/)
  expect(assets.filter((a) => a.market === 'xyz')).toHaveLength(16)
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
  const gold = list(page).locator('.desk-asset').filter({ hasText: 'Złoto' })
  await gold.click()
  await expect(gold.locator('.price')).not.toHaveText('…')
  await expect(async () => {
    send(3621.75)
    await expect(gold.locator('.price')).toContainText('621,75', { timeout: 500 })
  }).toPass({ timeout: 5000 })
  await expect(page.locator('.desk-chart > header strong')).toContainText('621,75')
})
