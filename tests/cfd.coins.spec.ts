import { readFileSync } from 'node:fs'
import { leversOf } from '../src/cfd/ledger'
import { assetOf, assets } from '../src/cfd/market'
import { expect, pokaz, test } from './base'
import { choose, exchange, join, list, mine, quick, ticket } from './cfd.base'

// Kryptowaluty w grze CFD: katalog, lista, wyszukiwarka i kurs na żywo.
const coins = assets.filter((asset) => asset.group === 'Krypto')

test('każda kryptowaluta ma parę na giełdzie, ikonę i własny skrót', () => {
  const { crypto } = JSON.parse(readFileSync('public/stocks.json', 'utf8')) as {
    crypto: [string, string, number][]
  }
  const icons = new Map(crypto.map(([symbol, , icon]) => ['crypto:' + symbol, icon]))
  expect(coins.length).toBeGreaterThan(240)
  for (const { id, name, icon, pair, digits } of coins) {
    expect(pair, id).toMatch(/^[A-Z0-9]+\/USD$/)
    expect(icons.get(icon), `ikona ${id}`).toBeGreaterThanOrEqual(0)
    expect(name.length, id).toBeGreaterThan(1)
    expect(digits, id).toBeLessThan(10)
  }
  for (const key of ['id', 'name', 'pair'] as const)
    expect(new Set(coins.map((coin) => coin[key])).size, key).toBe(coins.length)
  // Nazwa ani skrót nie mylą się też z niczym spoza krypto.
  expect(new Set(assets.map((asset) => asset.id)).size).toBe(assets.length)
  expect(new Set(assets.map((asset) => asset.name)).size).toBe(assets.length)
})

test('spread nie zjada więcej niż dziesiątej części wkładu, bo dźwignia ma granicę', () => {
  for (const asset of assets) {
    const levers = leversOf(asset),
      top = levers[levers.length - 1]
    expect(top * asset.spread, asset.id).toBeLessThanOrEqual(0.1 + 1e-9)
    expect(top, asset.id).toBeGreaterThanOrEqual(10)
    // Pełna dźwignia jest wszędzie, gdzie spread nie musi być szerszy z powodu szumu w źródle.
    if (!asset.pair && asset.spread <= 0.001) expect(top, asset.id).toBe(100)
  }
  const top = (id: string) => leversOf(assetOf(id)).at(-1)
  expect([top('BTC'), top('ETH'), top('SUSHI')]).toEqual([100, 100, 20])
  expect([top('CDR'), top('KTY'), top('DOM'), top('MAB')]).toEqual([100, 50, 20, 10])
})

test('na monecie z szerokim spreadem najwyższa dźwignia jest niższa, a po powrocie wraca ta wybrana', async ({
  page,
  context,
}) => {
  await exchange(context)
  await join(page)
  const levers = ticket(page).getByRole('group', { name: 'Dźwignia' }),
    find = list(page).getByRole('searchbox', { name: 'Szukaj instrumentu' })
  await levers.getByRole('button', { name: '×100' }).click()
  await find.fill('sushi')
  await find.press('Enter')
  await expect(page.locator('#desk-asset')).toHaveText('Sushi')
  await expect(levers.getByRole('button', { name: '×20', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  for (const name of ['×50', '×100']) await expect(levers.getByRole('button', { name })).toBeDisabled()
  await expect(levers).toContainText('do ×20')
  await expect(quick(page).getByRole('button', { name: 'Dźwignia: więcej' })).toBeDisabled()
  await expect(ticket(page)).toContainText('Wejście kosztuje 100 $ spreadu')
  await ticket(page)
    .getByRole('button', { name: /^Kup ×20/ })
    .click()
  await expect(mine(page).getByRole('listitem')).toContainText('Long ×20')
  await find.fill('')
  await choose(page, /^Bitcoin/)
  await expect(levers.getByRole('button', { name: '×100' })).toHaveAttribute('aria-pressed', 'true')
  await expect(levers).not.toContainText('do ×')
})

test('Trona i Monero widać od razu, a przycisk pokazuje wszystkie kryptowaluty z kursami', async ({
  page,
  context,
}) => {
  // Kurs jak u najtańszych monet, bo przy nim zostaje najmniej miejsca na nazwę.
  await exchange(context, { price: 0.000003194 })
  await join(page)
  const rows = list(page).locator('.desk-asset')
  for (const name of ['Bitcoin', 'Tron', 'Monero', 'NVIDIA'])
    await expect(rows.filter({ hasText: name })).toBeVisible()
  await expect(rows.filter({ hasText: 'Litecoin' })).toHaveCount(0)
  await list(page)
    .getByRole('button', { name: `Pokaż wszystkie krypto (${coins.length})` })
    .click()
  await expect(rows).toHaveCount(coins.length)
  for (const name of ['Litecoin', 'Chainlink', 'SHIB', 'Hyperliquid', 'Zcash'])
    await expect(rows.filter({ hasText: name })).toHaveCount(1)
  // Kurs ma każda, choć żadna nie dostała jeszcze ani jednej transakcji.
  await expect(rows.filter({ hasText: '…' })).toHaveCount(0)
  // Żadna nazwa nie jest ucięta, także przy kursie z dziewięcioma miejscami po przecinku.
  const cut = await rows
    .locator('b')
    .evaluateAll((all) => all.filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent))
  expect(cut).toEqual([])
  const sorts = list(page).getByRole('group', { name: 'Sortowanie i filtry' })
  await expect(sorts.getByRole('button', { name: 'Krypto' })).toHaveAttribute('aria-pressed', 'true')
})

test('kryptowalutę spoza krótkiej listy znajdziesz, kupisz i dalej masz ją pod ręką', async ({
  page,
  context,
}) => {
  await exchange(context)
  await join(page)
  const rows = list(page).locator('.desk-asset'),
    find = list(page).getByRole('searchbox', { name: 'Szukaj instrumentu' })
  // Szuka też po skrócie i po starej nazwie.
  for (const [word, name] of [
    ['matic', 'Polygon'],
    ['toncoin', 'Gram'],
    ['ripple', 'XRP'],
    ['ltc', 'Litecoin'],
    ['sushiswap', 'Sushi'],
    ['eos', 'Vaulta'],
  ]) {
    await find.fill(word)
    await expect(rows, word).toHaveCount(1)
    await expect(rows, word).toContainText(name)
  }
  // Całe słowo wygrywa z kawałkiem innego: „ton” to najpierw dawny Toncoin, a dopiero potem Canton.
  for (const [word, name] of [
    ['ton', 'Gram'],
    ['pi', 'Pi Network'],
    ['eth', 'Ethereum'],
  ]) {
    await find.fill(word)
    await expect(rows.first(), word).toContainText(name)
  }
  await find.fill('ltc')
  await find.press('Enter')
  await expect(page.locator('#desk-asset')).toHaveText('Litecoin')
  await expect(page.locator('.desk-chart > header strong')).toHaveText('50 000,00 $')
  await find.fill('')
  // Wybrany instrument nie znika z listy, a po zakupie zostaje na niej, dopóki trwa pozycja.
  await expect(rows.filter({ hasText: 'Litecoin' })).toHaveAttribute('aria-current', 'true')
  await ticket(page)
    .getByRole('button', { name: /^Kup ×/ })
    .click()
  await expect(mine(page).getByRole('listitem')).toContainText('Litecoin')
  await choose(page, /^Złoto/)
  await expect(rows.filter({ hasText: 'Litecoin' })).toHaveCount(1)
  await mine(page).getByRole('button', { name: 'Zamknij' }).click()
  await expect(rows.filter({ hasText: 'Litecoin' })).toHaveCount(0)
  // Gwiazdka też trzyma instrument na wierzchu.
  await find.fill('monero')
  await expect(rows).toHaveCount(1)
  await find.fill('pepe')
  await list(page).getByRole('button', { name: 'Ulubione: Pepe' }).click()
  await find.fill('')
  await expect(rows.filter({ hasText: 'Pepe' })).toHaveCount(1)
})

// Tu potrzeba wielu graczy, więc te testy biorą stronę z wymyślonymi rywalami.
test.describe('z rywalami', () => {
  test.use({ baseURL: pokaz })

  test('giełda dostaje pytania tylko o te kryptowaluty, których historia jest potrzebna', async ({
    page,
    context,
  }) => {
    await exchange(context)
    const asked = { hours: new Set<string>(), days: new Set<string>() }
    page.on('request', (request) => {
      const { host, searchParams } = new URL(request.url())
      if (host !== 'api.kraken.com') return
      const pair = searchParams.get('pair')!
      if (searchParams.get('interval') === '60') asked.hours.add(pair)
      if (searchParams.get('interval') === '1440') asked.days.add(pair)
    })
    await join(page)
    // Godziny: tylko te, na których grają rywale.
    const rivals = ['XBTUSD', 'ETHUSD', 'SOLUSD', 'XRPUSD', 'XDGUSD', 'ADAUSD']
    await expect.poll(() => [...asked.hours].sort()).toEqual([...rivals].sort())
    expect(asked.days.size).toBe(0)
    // Zmiana z tygodnia: najpierw osiem z krótkiej listy, a po rozwinięciu wszystkie.
    await list(page).getByRole('button', { name: 'Personalizuj Market Watch' }).click()
    const box = page.getByRole('dialog', { name: 'Personalizuj Market Watch' })
    await box.getByRole('button', { name: '1W' }).click()
    await box.getByRole('button', { name: 'Potwierdź' }).click()
    await expect.poll(() => asked.days.size).toBe(8)
    const rows = list(page).locator('.desk-asset')
    await expect(rows.filter({ hasText: '…' })).toHaveCount(0)
    await list(page)
      .getByRole('button', { name: /^Pokaż wszystkie krypto/ })
      .click()
    await expect(rows).toHaveCount(coins.length)
    await expect(rows.filter({ hasText: '…' })).toHaveCount(0)
    expect(asked.days.size).toBe(coins.length)
    expect(asked.hours.size).toBe(rivals.length)
  })
})

test('najdłuższy kurs mieści się na przyciskach, a wkład i dźwignia dalej są obok', async ({
  page,
  context,
}) => {
  await exchange(context, { price: 0.000003206 })
  await join(page)
  await list(page).getByRole('searchbox').fill('shib')
  await list(page).getByRole('searchbox').press('Enter')
  const panel = quick(page)
  await expect(panel.getByRole('button', { name: /^Kup / })).toContainText('0,00000320')
  for (const width of [page.viewportSize()!.width, 320]) {
    await page.setViewportSize({ width, height: 760 })
    const cut = await panel
      .locator('button b, button')
      .evaluateAll((all) => all.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent))
    expect(cut, `okno ${width}`).toEqual([])
    const [buy, lever] = await Promise.all([
      panel.getByRole('button', { name: /^Kup / }).boundingBox(),
      panel.getByRole('button', { name: 'Dźwignia: więcej' }).boundingBox(),
    ])
    expect(lever!.x + lever!.width, `dźwignia obok „Kup”, okno ${width}`).toBeLessThanOrEqual(buy!.x + 1)
  }
})
