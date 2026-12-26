import { expect, pokaz, test, type Page } from './base'
import { button, country, fourStocks, kind, modal } from './kreator'
import { countryName } from '../src/countries'
import { fold, type Stock } from '../src/model'
import { searchStocks } from '../src/search'
import { quoteFor } from '../src/tradingview'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

const tile = (page: Page) => page.locator('.stock-search')
const results = (page: Page) => tile(page).locator('.stock-results > button')

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
})

test('szukanie po kraju i branży otwiera wykres i pokazuje, kto ma spółkę', async ({ page }) => {
  await page.goto('/#ranking')
  const input = tile(page).getByRole('textbox')
  await input.fill('gry japonia')
  await expect(results(page).first()).toContainText('Nintendo')
  const flags = await results(page).locator('small').allInnerTexts()
  expect(flags.length).toBeGreaterThan(20)
  expect(flags.every((text) => text.includes('Gry'))).toBe(true)
  // Te same warunki z przycisków dają tę samą liczbę wyników.
  const count = await tile(page).getByRole('status').innerText()
  await input.fill('')
  await tile(page).getByRole('button', { name: 'Kraj: wszystkie' }).click()
  await tile(page)
    .getByRole('button', { name: /^Japonia/ })
    .click()
  await tile(page).getByRole('button', { name: 'Branża: wszystkie' }).click()
  await tile(page).getByRole('button', { name: /^Gry/ }).click()
  await expect(tile(page).getByRole('status')).toHaveText(count)
  await results(page).first().click()
  await expect(page.locator('.hold-name')).toContainText('Nintendo')
  await expect(page.locator('.asset-quote')).toContainText('Nintendo we Frankfurcie')
  await page.locator('.hold-controls').getByRole('button', { name: 'Symulacja' }).click()
  await expect(page.locator('.stock-history')).toContainText('Nikkei 225')

  // Spółka, którą ktoś ma, prowadzi do listy jej właścicieli.
  await tile(page).getByRole('button', { name: 'Kraj: Japonia' }).click()
  await tile(page).getByRole('button', { name: 'Wszystkie', exact: true }).click()
  await tile(page).getByRole('button', { name: 'Branża: Gry' }).click()
  await tile(page).getByRole('button', { name: 'Wszystkie', exact: true }).click()
  await input.fill('CD Projekt')
  // Lista odświeża się chwilę po wpisaniu.
  await expect(results(page).first()).toContainText('CD Projekt')
  await results(page).first().click()
  const holders = page.locator('.hold-holders')
  const n = Number((await holders.innerText()).match(/\d+/)![0])
  expect(n).toBeGreaterThan(0)
  await holders.click()
  await expect(page.locator('.paging')).toContainText(n + ' gracz')
  for (const row of await page.locator('.person .row-picks').all()) await expect(row).toContainText('CDR')
  await page.getByRole('button', { name: 'Wyczyść filtr' }).click()
  await expect(page.locator('.paging')).toContainText('300 graczy')
})

test('indeks z wyszukiwarki też ma wykres', async ({ page }) => {
  await page.goto('/#ranking')
  await tile(page).getByRole('textbox').fill('indeks niemcy')
  await expect(results(page).first()).toContainText('DAX')
  await results(page).first().click()
  await expect(page.locator('.hold-name')).toContainText('DAX')
  await expect(results(page).first()).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('przy układaniu składu „Japonia” daje same japońskie spółki z flagą', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  const modal = page.getByRole('dialog')
  const rows = modal.locator('.stock-list button:not(.more-stocks)')
  const next = modal.getByRole('button', { name: 'Dalej' })
  await expect(rows.first().locator('small')).toHaveText('PL')
  await expect(rows.first().locator('.flag svg')).toBeVisible()
  // GPW rozumie branże.
  await modal.getByRole('textbox').fill('gry')
  await expect(rows.first()).toContainText('CDR')
  expect(await rows.count()).toBeGreaterThan(10)
  await rows.first().click()
  await next.click()
  await rows.nth(1).click()
  await next.click()

  await modal.getByRole('textbox').fill('Japonia')
  await expect(modal.locator('.listing-globe')).toContainText('Tokio')
  const byWord = await modal.locator('.stock-heading span').first().innerText()
  expect(Number(byWord.replace(/\D/g, ''))).toBeGreaterThan(3000)
  // Lista dokłada kolejne pozycje przy przewijaniu, sprawdzamy też dalsze.
  for (let i = 0; i < 3; i++) {
    await modal.locator('.stock-list').evaluate((list) => list.scrollTo(0, list.scrollHeight))
    await expect.poll(() => rows.count()).toBeGreaterThan(40 + 60 * i)
  }
  const codes = await rows.locator('small').allInnerTexts()
  expect(codes.length).toBeGreaterThan(150)
  expect(new Set(codes.map((c) => c.trim()))).toEqual(new Set(['JP']))
  await modal.getByRole('textbox').fill('')
  await country(page, 'JP')
  await expect(modal.locator('.stock-heading span').first()).toHaveText(byWord)
  // Dopisanie nazwy zawęża wynik do jednej firmy.
  await country(page, '')
  await modal.getByRole('textbox').fill('japonia nintendo')
  await rows.first().click()
  const slot = modal.locator('.slot').nth(2)
  await expect(slot).toContainText('Nintendo')
  await expect(slot.locator('.company-logo')).toBeVisible()
  await expect(slot.locator('.flag svg')).toBeVisible()
  await expect(slot).toHaveAccessibleName('Pozycja 3, Świat, 7974, Japonia')
  // Nic w nagłówku nie wychodzi poza swoją kartę.
  expect(
    await modal
      .locator('.slot')
      .evaluateAll((all) =>
        all.every((b) => b.scrollWidth <= b.clientWidth + 1 && b.scrollHeight <= b.clientHeight + 1),
      ),
  ).toBe(true)
})

test('polska nazwa każdego kraju z katalogu daje wszystkie jego spółki', async ({ request }) => {
  const raw = await (await request.get('/stocks.json')).json()
  const items: Stock[] = raw.stocks.map(([m, symbol, name]: [number, string, string], i: number) => {
    const [country, market] = raw.markets[m]
    return { symbol, name, country, market, kind: parseInt(raw.kinds[i], 36) }
  })
  const codes = new Set(items.map((s) => s.country))
  expect(codes.size).toBeGreaterThan(40)
  for (const code of codes) {
    const name = countryName(code)
    const hits = searchStocks(items, { query: name })
    const own = hits.filter((s) => s.country === code)
    expect(own.length, name).toBe(items.filter((s) => s.country === code).length)
    // Obca spółka tylko wtedy, gdy sama tak się zaczyna, np. Norwegian Cruise Line.
    const word = fold(name)
    for (const s of hits)
      if (s.country !== code) expect(fold(s.name).startsWith(word), name + ': ' + s.name).toBe(true)
  }
})

test('symbole TradingView: giełdy skandynawskie, Hongkong, Indie i giełdy zamknięte', () => {
  for (const [market, symbol, code, embed] of [
    ['GPW', 'CDR', 'GPW:CDR', 'GPW:CDR'],
    ['Copenhagen', 'NOVO-B', 'OMXCOP:NOVO_B', 'OMXCOP:NOVO_B'],
    ['NYSE', 'BRK-B', 'NYSE:BRK.B', 'NYSE:BRK.B'],
    ['HKEX', '00700', 'HKEX:700', null],
    ['NSE', 'TCS', 'NSE:TCS', 'BSE:TCS'],
    ['Tokyo', '7203', 'TSE:7203', null],
  ] as const)
    expect(quoteFor({ market, symbol })).toEqual({ code, embed })
  expect(quoteFor({ market: 'Tokyo', symbol: '7974' })).toMatchObject({
    code: 'TSE:7974',
    embed: 'FWB:NTO',
  })
})

test('wykres TradingView wjeżdża dopiero po kliknięciu i tylko gdy się wczyta', async ({ page }) => {
  let asked = 0
  await page.route('**/embed-widget-advanced-chart.js', (route) => {
    asked++
    return route.fulfill({
      contentType: 'text/javascript',
      body: `const box = document.currentScript.parentElement
        const frame = document.createElement('iframe')
        frame.srcdoc = '<body style="background:#0f0">wykres'
        box.append(frame)`,
    })
  })
  await page.goto('/#wykresy')
  await tile(page).getByRole('textbox').fill('apple')
  await results(page).filter({ hasText: 'AAPL' }).first().click()
  await expect(page.locator('.hold-name')).toContainText('Apple')
  expect(asked).toBe(0)
  await page.locator('.hold-controls').getByRole('button', { name: 'TradingView' }).click()
  await expect(page.locator('.market-chart')).toHaveClass(/ready/)
  expect(asked).toBe(1)
  await expect(page.locator('.market-wait')).toHaveCount(0)
  await expect(page.locator('.market-chart iframe')).toBeVisible()
  // Spółka z Tokio: giełda nie pozwala pokazać notowań, więc jest tylko link.
  await tile(page).getByRole('textbox').fill('toyota japonia')
  await expect(results(page).first()).toContainText('7203')
  await results(page).first().click()
  await expect(page.locator('.hold-name')).toContainText('Toyota')
  await page.locator('.hold-controls').getByRole('button', { name: 'TradingView' }).click()
  await expect(page.locator('.market-chart')).toHaveClass(/closed/)
  await expect(page.locator('.market-chart a')).toHaveAttribute('href', /TSE%3A7203/)
  expect(asked).toBe(1)
})

test('filtr branży działa na GPW i w świecie, a kraj i branża zawężają się nawzajem', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  const modal = page.getByRole('dialog')
  const rows = modal.locator('.stock-list button:not(.more-stocks)')
  const size = async () =>
    Number((await modal.locator('.stock-heading > span').innerText()).replace(/\D/g, ''))
  await expect(rows.first()).toBeVisible()
  const all = await size()
  await expect(modal.getByRole('button', { name: /^Kraj: / })).toHaveCount(0)
  await kind(page, 'Gry')
  await expect(rows.first()).toContainText('CDR')
  const games = await size()
  expect(games).toBeGreaterThan(10)
  expect(games).toBeLessThan(all)
  // Wybór spółki zdejmuje filtr, tak jak czyści szukanie.
  await rows.first().click()
  await expect.poll(size).toBe(all)
  await modal.getByRole('button', { name: 'Dalej' }).click()
  await rows.nth(1).click()
  await modal.getByRole('button', { name: 'Dalej' }).click()

  await country(page, 'JP')
  const japan = await size()
  await modal.getByRole('button', { name: /^Branża: / }).click()
  const list = modal.getByRole('listbox', { name: 'Branże' })
  const counts = (await list.locator('small').allInnerTexts()).map((n) => Number(n.replace(/\D/g, '')))
  expect(counts[0]).toBe(japan)
  expect(counts.slice(1).reduce((sum, n) => sum + n, 0)).toBeLessThanOrEqual(japan)
  // Lista nie chowa się pod stopką.
  const bottom = await modal.locator('.filter-pop').evaluate((e) => e.getBoundingClientRect().bottom)
  expect(bottom).toBeLessThanOrEqual((await modal.locator('.game-footer').boundingBox())!.y + 1)
  await modal.getByRole('combobox').fill('leki')
  await expect(list.getByRole('option')).toHaveCount(1)
  const health = Number((await list.locator('small').innerText()).replace(/\D/g, ''))
  await modal.getByRole('combobox').press('Enter')
  await expect.poll(size).toBe(health)
  await expect(modal.getByRole('button', { name: 'Branża: Zdrowie' })).toBeVisible()
  expect(new Set((await rows.locator('small').allInnerTexts()).map((c) => c.trim()))).toEqual(new Set(['JP']))
  // Zdjęcie kraju zostawia branżę.
  await country(page, '')
  await expect.poll(size).toBeGreaterThan(health)
  await expect(modal.getByRole('button', { name: 'Branża: Zdrowie' })).toBeVisible()
  expect(await modal.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true)
})

test('notowania pojawiają się po wybraniu spółki lub kryptowaluty z katalogu', async ({ page }) => {
  const script = '**/embed-widget-symbol-info.js'
  let requests = 0
  await page.route(script, (route) => {
    requests++
    return route.fulfill({
      contentType: 'text/javascript',
      body: `(() => {
        const script = document.currentScript
        const data = JSON.parse(script.textContent)
        const frame = document.createElement('iframe')
        frame.setAttribute('data-tv-symbol', data.symbol)
        frame.srcdoc = '<p>Notowania</p>'
        script.parentElement.append(frame)
      })()`,
    })
  })

  await page.goto('/?etap=trwa#wykresy')
  const input = tile(page).getByRole('textbox')
  await input.fill('PKO')
  await expect(
    results(page)
      .filter({ hasText: /PKO Bank Polski/i })
      .first(),
  ).toBeVisible()
  await expect(page.locator('.asset-quote iframe')).toHaveAttribute('data-tv-symbol', 'XETR:RHM')
  expect(requests).toBeGreaterThan(0)
  await expect(results(page).locator('strong')).toHaveCount(0)
  await results(page)
    .filter({ hasText: /PKO Bank Polski/i })
    .first()
    .click()
  const frame = page.locator('.asset-quote iframe')
  await expect(frame).toHaveAttribute('data-tv-symbol', 'GPW:PKO')
  await expect(page.getByRole('button', { name: 'Notowania', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await input.fill('Ethereum')
  await results(page)
    .filter({ has: page.getByText('Ethereum', { exact: true }) })
    .first()
    .click()
  await expect(frame).toHaveCount(1)
  await expect(frame).toHaveAttribute('data-tv-symbol', 'COINBASE:ETHUSD')
  await expect(page.locator('.hold-stage')).not.toContainText('Symulacja')
  await tile(page).getByRole('button', { name: 'Branża: wszystkie' }).click()
  await tile(page)
    .getByRole('button', { name: /Krypto/ })
    .click()
  await input.fill('Bitcoin')
  await results(page)
    .filter({ has: page.getByText('Bitcoin', { exact: true }) })
    .first()
    .click()
  await expect(frame).toHaveAttribute('data-tv-symbol', 'COINBASE:BTCUSD')
})

test('panel notowań trzyma wysokość, gdy wczytuje się katalog, a potem widżet', async ({ page }) => {
  let release = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/stocks.json', async (route) => {
    await gate
    await route.continue()
  })
  // Prawdziwy widżet najpierw wstawia niską ramkę, a potem dwa razy ją podnosi.
  await page.route('**/embed-widget-symbol-info.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `(() => {
        const frame = document.createElement('iframe')
        frame.srcdoc = '<p>Notowania</p>'
        frame.style.height = '203px'
        document.currentScript.parentElement.append(frame)
        setTimeout(() => (frame.style.height = '240px'), 150)
        setTimeout(() => (frame.style.height = '279px'), 300)
      })()`,
    }),
  )
  await page.goto('/#wykresy')
  const section = page.locator('#wykresy')
  await expect(section.locator('.hold-wait')).toBeVisible()
  const heights = section.evaluate(
    (node) =>
      new Promise<number[]>((resolve) => {
        const seen = new Set<number>()
        const watch = () => {
          seen.add(Math.round(node.getBoundingClientRect().height))
          const frame = node.querySelector('iframe')
          if (frame?.style.height === '279px' && node.querySelector('.asset-quote-foot span'))
            resolve([...seen])
          else requestAnimationFrame(watch)
        }
        watch()
      }),
  )
  release()
  expect(await heights).toHaveLength(1)
})

// Dane potrafią dojść dokładnie wtedy, gdy przeglądarka obsługuje wpisany znak. W Safari zdarzało się to samo
// z siebie. Test trzyma gotowe dane i oddaje je w środku zdarzenia, zanim React odczyta pole.
for (const [area, file] of [
  ['spółki', '/stocks.json'],
  ['ceny skórek', '/api/skin-prices'],
]) {
  test('tekst w wyszukiwarce zostaje, gdy w tej samej chwili dochodzą dane: ' + area, async ({ page }) => {
    await page.route('**/api/skin-prices', (route) =>
      route.fulfill({
        json: { at: Date.parse('2026-12-20T12:00:00+01:00'), prices: { 'AWP | Dragon Lore': 1 } },
      }),
    )
    await page.addInitScript((file) => {
      const json = Response.prototype.json
      Response.prototype.json = async function () {
        const data = await json.call(this)
        if (!this.url.endsWith(file)) return data
        document.documentElement.dataset.ready = 'true'
        return new Promise((resolve) => {
          addEventListener('input', () => resolve(data), { capture: true, once: true })
        })
      }
    }, file)
    await page.goto(area === 'spółki' ? '/#ranking' : '/')
    let box = tile(page).getByRole('textbox')
    if (area !== 'spółki') {
      box = modal(page).getByRole('textbox')
      await page.locator('.hero-caption .pill').click()
      await fourStocks(page)
      await button(page, 'Dalej').click()
      await button(page, 'Skórki CS2').click()
    }
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true')
    await box.pressSequentially('awp')
    await expect(box).toHaveValue('awp')
  })
}
