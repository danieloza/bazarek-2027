import { test, expect, fakeQuotes, type Page } from './base'
import { button, fourStocks, modal, country } from './kreator'

type Raw = {
  markets: [string, string][]
  stocks: [number, string, string, number, 1?][]
  crypto: [string, string, number][]
}
const rows = (page: Page) => modal(page).locator('.stock-list button:not(.more-stocks)')

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
  await page.goto('/')
})
async function open(page: Page, step: 1 | 2 | 3) {
  await page.locator('.hero-caption .pill').click()
  if (step === 1) return
  await fourStocks(page)
  await button(page, 'Dalej').click()
  if (step === 3) await button(page, 'Pomiń').click()
}
// Ikonka jest narysowana, a nie zastąpiona inicjałami.
async function expectIcons(page: Page) {
  await expect(rows(page).first()).toBeVisible()
  expect(await rows(page).count()).toBeGreaterThan(5)
  await expect(rows(page).locator('.stamp')).toHaveCount(0)
  const images = rows(page).locator('.company-logo img')
  expect(await images.count()).toBe(await rows(page).count())
  await expect.poll(() => images.first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(256)
}

test('każda spółka i kryptowaluta w katalogu ma ikonkę', async ({ request }) => {
  const raw: Raw = await (await request.get('/stocks.json')).json()
  expect(raw.stocks.length).toBeGreaterThan(30000)
  expect(new Set(raw.markets.map((m) => m[0])).size).toBeGreaterThan(40)
  expect(raw.crypto.length).toBeGreaterThan(500)
  expect(raw.crypto[0].slice(0, 2)).toEqual(['BTC', 'Bitcoin'])
  const ids = raw.stocks.map((s) => raw.markets[s[0]][0] + ':' + s[1])
  expect(new Set(ids).size).toBe(ids.length)
  const icons = [...raw.stocks.map((s) => s[3]), ...raw.crypto.map((c) => c[2])]
  expect(icons.every((i) => Number.isInteger(i) && i >= 0)).toBe(true)
  const last = Math.floor(icons.reduce((a, b) => Math.max(a, b)) / 16)
  for (const sheet of [0, 1, 40, Math.floor(last / 2), last]) {
    const res = await request.get(`/ikony/${sheet}.webp`)
    expect(res.headers()['content-type']).toBe('image/webp')
    expect((await res.body()).length).toBeGreaterThan(500)
  }
})

test('ikonki na listach GPW, świata, krypto i penny stocks', async ({ page }) => {
  await open(page, 1)
  await expectIcons(page)
  await fourStocks(page)
  await modal(page).getByRole('textbox').fill('')
  await expectIcons(page)
  await country(page, 'TR')
  await expect(modal(page).locator('.listing-globe')).toContainText('Stambuł')
  await expectIcons(page)
  await country(page, '')
  await button(page, 'Dalej').click()
  await expectIcons(page)
  await button(page, 'Penny stocks').click()
  await expectIcons(page)
})

test('dziką kartę wybiera się z listy, w każdej kategorii', async ({ page }) => {
  await open(page, 2)
  const preview = modal(page).locator('.preview-wild b')
  await expect(rows(page).first()).toContainText('Bitcoin')
  await rows(page).first().click()
  await expect(preview).toHaveText('Bitcoin (BTC)')
  await modal(page).getByRole('textbox').fill('dogecoin')
  await expect(rows(page).first().locator('b')).toHaveText('DOGE')
  await rows(page).first().click()
  await expect(preview).toHaveText('Dogecoin (DOGE)')
  await expect(rows(page).first()).toHaveAttribute('aria-pressed', 'true')
  for (const [tab, at, name] of [
    ['Kruszce', 2, 'Platyna'],
    ['Mieszkania', 1, 'Kraków'],
    ['Karty TCG', 0, 'Charizard · Base Set 4/102'],
    ['Skórki CS2', 0, 'AWP · Dragon Lore'],
  ] as const) {
    await button(page, tab).click()
    await rows(page).nth(at).click()
    await expect(preview).toHaveText(name)
    await expect(button(page, 'Dalej')).toBeEnabled()
  }
  // Krypto tylko z listy, za to karty i skórki można dopisać.
  await modal(page).getByRole('textbox').fill('Moja skórka')
  await modal(page).getByRole('button', { name: 'Dodaj „Moja skórka”' }).click()
  await expect(preview).toHaveText('Moja skórka')
  await button(page, 'Krypto').click()
  await modal(page).getByRole('textbox').fill('Moja moneta')
  await expect(rows(page)).toHaveCount(0)
  await expect(modal(page).locator('.stock-list')).toContainText('Brak wyników')
  await modal(page).getByRole('button', { name: 'Usuń dziką kartę' }).click()
  await expect(preview).toHaveText('?')
  await expect(button(page, 'Pomiń')).toBeVisible()
})

type Wild = {
  date: string
  cities: { period: string; list: [string, number][]; other: { period: string; list: [string, number][] } }
  cards: [string, number?, number?][]
  skins: [string, number?, number?, (string | 0)?, string?][]
}
test('katalog cen dzikich kart jest kompletny', async ({ request }) => {
  const raw: Wild = await (await request.get('/dzikie.json')).json()
  expect(raw.cities.list.length + raw.cities.other.list.length).toBe(20)
  for (const [, price] of [...raw.cities.list, ...raw.cities.other.list]) {
    expect(price).toBeGreaterThan(5000)
    expect(price).toBeLessThan(40000)
  }
  expect(raw.cards.length).toBeGreaterThan(250)
  expect(raw.skins.length).toBeGreaterThan(400)
  const rows = [...raw.cards, ...raw.skins]
  expect(new Set(rows.map((r) => r[0])).size).toBe(rows.length)
  // Bez ceny są tylko karty, których praktycznie nikt nie wystawia.
  expect(raw.skins.filter((s) => !s[1])).toEqual([])
  expect(raw.cards.filter((c) => !c[1]).length).toBeLessThan(10)
  // Obrazka nie ma tylko Illustrator.
  expect(rows.filter((r) => !r[2]).map((r) => r[0])).toEqual(['Pikachu · Illustrator'])
  const last = Math.floor((Math.max(...rows.map((r) => r[2] ?? 0)) - 1) / 16)
  for (const sheet of [0, 1, Math.floor(last / 2), last]) {
    const res = await request.get(`/dzikie/${sheet}.webp`)
    expect(res.headers()['content-type']).toBe('image/webp')
  }
})

test('mieszkania, karty i skórki mają ceny, źródło i ikonki', async ({ page }) => {
  const raw: Wild = await (await page.request.get('/dzikie.json')).json()
  await page.route('**/api/skin-prices', (route) =>
    route.fulfill({ json: { at: Date.now(), prices: { 'AWP · Dragon Lore': 12345 } } }),
  )
  const digits = (price: number) => new RegExp(String(price).replace(/\B(?=(\d{3})+$)/g, '\\s?'))
  await open(page, 2)
  const source = modal(page).locator('.price-source')
  const chosen = modal(page).locator('.preview-wild .wild-price')

  await button(page, 'Mieszkania').click()
  await expect(rows(page)).toHaveCount(20)
  await expect(rows(page).locator('.price.none')).toHaveCount(0)
  await expect(source).toContainText('NBP, ' + raw.cities.period)
  await expect(source).toContainText('GUS, ' + raw.cities.other.period)
  await modal(page).getByRole('textbox').fill('Wrocław')
  const wroclaw = raw.cities.list.find((c) => c[0] === 'Wrocław')![1]
  await expect(rows(page).first().locator('.price')).toHaveText(digits(wroclaw))
  await rows(page).first().click()
  await expect(chosen).toHaveText(digits(wroclaw))
  await expect(chosen).toContainText('zł/m²')

  await button(page, 'Karty TCG').click()
  await expect(source).toContainText('TCGplayer')
  // Podgląd dalej pokazuje wybrane miasto, dopóki nie wybierzesz czegoś innego.
  await expect(chosen).toContainText('zł/m²')
  const image = rows(page).first().locator('.company-logo img')
  await expect(image).toHaveAttribute('src', './dzikie/0.webp')
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(300)
  await rows(page).first().click()
  await expect(chosen).toHaveText(digits(raw.cards[0][1]!))
  await expect(modal(page).locator('.preview-wild .company-logo img')).toBeVisible()
  // Cena za konkretny egzemplarz jest oznaczona jako wynik aukcji.
  await modal(page).getByRole('textbox').fill('Illustrator')
  await expect(rows(page).first().locator('.price')).toHaveText('wycena po wyborze')
  await rows(page).first().click()
  await expect(chosen).toContainText('Aukcja Goldin')

  await button(page, 'Skórki CS2').click()
  await expect(source).toContainText('oferty Skinport · pobrano')
  // Polska nazwa z poprzedniej wersji listy dalej prowadzi do tej skórki.
  await modal(page).getByRole('textbox').fill('smocza wiedza')
  await expect(rows(page).first()).toContainText('AWP · Dragon Lore')
  await expect(rows(page).first().locator('.price abbr')).toHaveText(/^(FN|MW|FT|WW|BS)$/)
  await rows(page).first().click()
  await expect(chosen).toHaveText(digits(12345))
  expect(await modal(page).evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true)
})

test('kurs dzikiej karty: świece czekają na TradingView, a potem odsłania go skaner', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  let release = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  await fakeQuotes(page, () => gate)
  await open(page, 2)
  await button(page, 'Kruszce').click()
  await rows(page).filter({ hasText: 'Srebro' }).click()
  const quote = modal(page).locator('.preview-wild .asset-quote')
  const session = quote.locator('.quote-session')
  await expect(session.locator('canvas')).toHaveCSS('opacity', '1')
  await expect
    .poll(() =>
      session.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
        const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
        let lime = 0
        for (let i = 0; i < data.length; i += 4)
          if (data[i + 3] > 200 && data[i] < 220 && data[i + 1] > 240 && data[i + 2] < 120) lime++
        return lime
      }),
    )
    .toBeGreaterThan(100)
  const height = () => quote.evaluate((e: HTMLElement) => e.offsetHeight)
  const before = await height()
  // Wejście trwa pół sekundy. Bez kursu świece zostają, a nie odsłaniają pustego miejsca.
  await page.waitForTimeout(1200)
  await expect(session).toHaveCount(1)
  release()
  await expect(quote.locator('iframe')).toHaveAttribute('data-tv-symbol', 'TVC:SILVER')
  await expect(session).toHaveCount(0)
  await expect(quote.locator('.asset-quote-frame')).toHaveCSS('opacity', '1')
  expect(await height()).toBe(before)
})

test('kurs dzikiej karty przy ograniczonym ruchu i po błędzie jest bez świec', async ({ page }) => {
  await open(page, 2)
  await button(page, 'Kruszce').click()
  await rows(page).filter({ hasText: 'Srebro' }).click()
  const quote = modal(page).locator('.preview-wild .asset-quote')
  await expect(quote).toContainText('Ładowanie notowań TradingView…')
  await expect(quote.locator('.quote-session')).toHaveCount(0)

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route('**/embed-widget-single-quote.js', (route) => route.abort())
  await rows(page).filter({ hasText: 'Złoto' }).click()
  await expect(quote).toContainText('Nie udało się wczytać notowań TradingView.')
  await expect(quote.locator('.quote-session')).toHaveCount(0)
})

test('krypto, kruszce i penny stocks pokazują kurs z TradingView', async ({ page }) => {
  await page.route('**/embed-widget-single-quote.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `(() => {
        const script = document.currentScript
        const frame = document.createElement('iframe')
        frame.setAttribute('data-tv-symbol', JSON.parse(script.textContent).symbol)
        frame.srcdoc = '<p>Kurs</p>'
        script.parentElement.append(frame)
      })()`,
    }),
  )
  await open(page, 2)
  const frame = modal(page).locator('.preview-wild iframe')
  for (const [tab, text, symbol] of [
    ['Krypto', 'Bitcoin', 'COINBASE:BTCUSD'],
    ['Krypto', 'Ethereum', 'COINBASE:ETHUSD'],
    ['Krypto', 'BNB', 'BINANCE:BNBUSDT'],
    ['Kruszce', 'Złoto', 'TVC:GOLD'],
    ['Kruszce', 'Miedź', 'CAPITALCOM:COPPER'],
    ['Penny stocks', '4mobility', 'GPW:4MB'],
  ] as const) {
    await button(page, tab).click()
    await modal(page).getByRole('textbox').fill(text)
    await rows(page).first().click()
    await expect(frame).toHaveCount(1)
    await expect(frame).toHaveAttribute('data-tv-symbol', symbol)
  }
  // Rod ma datowaną cenę producenta zamiast widżetu giełdowego.
  await button(page, 'Kruszce').click()
  await modal(page).getByRole('textbox').fill('Rod')
  await rows(page).first().click()
  await expect(modal(page).locator('.preview-wild')).toContainText('Cena sprzedaży Umicore')
  await expect(frame).toHaveCount(0)
})

test('bez pliku z cenami kreator działa i mówi, czego brakuje', async ({ page }) => {
  await page.route('**/dzikie.json', (route) => route.fulfill({ status: 404, body: '' }))
  await page.reload()
  await open(page, 2)
  await expect(rows(page).first()).toContainText('Bitcoin')
  await button(page, 'Mieszkania').click()
  await expect(modal(page).locator('.price-source')).toHaveText('Cen mieszkań nie udało się wczytać.')
  await expect(rows(page).first().locator('.price')).toHaveText('brak ceny')
  await rows(page).first().click()
  await expect(modal(page).locator('.wild-price')).toHaveText('Brak danych o cenie')
  await button(page, 'Skórki CS2').click()
  await expect(modal(page).locator('.price-source')).toHaveText('Cen skórek nie udało się wczytać.')
  await modal(page).getByRole('textbox').fill('Moja skórka')
  await modal(page).getByRole('button', { name: 'Dodaj „Moja skórka”' }).click()
  await expect(modal(page).locator('.preview-wild b')).toHaveText('Moja skórka')
  await expect(button(page, 'Dalej')).toBeEnabled()
})

test('karuzela teamów: strzałki, klawiatura, przeciąganie i wybór karty', async ({ page }) => {
  await open(page, 3)
  const cards = modal(page).locator('.team-card')
  const front = modal(page).locator('.team-card[tabindex="0"]')
  const team = (name: string) => expect(front).toHaveAttribute('aria-label', 'Karta: Team ' + name)
  await expect(cards).toHaveCount(12)
  // Sąsiednie karty, także ostatnia z pierwszą, mają różne kolory.
  const tones = await cards.evaluateAll((all) =>
    all.map((card) => (card as HTMLElement).style.getPropertyValue('--tone')),
  )
  expect(tones.filter((tone, i) => tone === tones[(i + 1) % tones.length])).toEqual([])
  await team('Mokry Suchar')
  await expect
    .poll(() => front.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(400)
  await button(page, 'Następny team').click()
  await team('Patiro')
  await button(page, 'Następny team').click()
  await team('Kubon')
  await button(page, 'Następny team').click()
  await team('Xntentacion')
  for (let i = 0; i < 4; i++) await button(page, 'Poprzedni team').click()
  await team('Delord')
  await expect(button(page, 'Dalej')).toBeDisabled()

  await front.focus()
  await page.keyboard.press('ArrowRight')
  await team('Mokry Suchar')
  await expect(front).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(front).toHaveAttribute('aria-pressed', 'true')
  await expect(modal(page).locator('.game-footer')).toContainText('Mokry Suchar')

  // Przeciągnięcie obraca karuzelę, ale nie zmienia wyboru.
  const box = (await front.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 60, y, { steps: 4 })
  await page.mouse.up()
  await team('Patiro')
  await expect(modal(page).locator('.team-card[aria-pressed=true]')).toHaveAttribute(
    'aria-label',
    'Karta: Team Mokry Suchar',
  )
  await front.click()
  await expect(modal(page).locator('.game-footer')).toContainText('Patiro')
  await button(page, 'Delord').click()
  await team('Delord')
  await button(page, 'Dalej').click()
  await expect(modal(page).locator('.ticket')).toContainText('Delord')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
