import { readFileSync } from 'node:fs'
import type { BrowserContext, Page } from '@playwright/test'
import { chart, DAY, exchange, list, MINUTE, quick, title, visit } from './cfd.base'
import { answerOf } from './company.base'
import { expect, test } from './base'
import { assetOf, assets, homeOf, offered, type Candle } from '../src/cfd/market'
import { swingsOf } from '../src/cfd/daily'
import { covers, covered } from '../src/cfd/company'
import { LEAST_BARS } from '../src/cfd/risk'

// Kafelek „Analiza AI” obok wykresu i zmiana instrumentu po kliknięciu jego nazwy.
type Answer = Awaited<ReturnType<typeof answerOf>>
async function reports(context: BrowserContext, change: (answer: Answer) => unknown = (answer) => answer) {
  const state = { asked: [] as string[], fail: false }
  const made = change(await answerOf('AAPL'))
  await context.route('**/api/company-facts**', async (route) => {
    state.asked.push(new URL(route.request().url()).searchParams.get('id')!)
    return state.fail ? route.fulfill({ status: 503 }) : route.fulfill({ json: made })
  })
  return state
}
const button = (page: Page) => page.locator('.desk-chart .desk-ai')
const tile = (page: Page) => page.getByRole('complementary', { name: 'Analiza AI' })
const name = (page: Page) => page.locator('#desk-asset').getByRole('button')
const picker = (page: Page) => page.getByRole('dialog', { name: 'Zmień instrument' })
const row = (page: Page, id: string) => tile(page).locator(`[data-row='${id}']`)
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
async function change(page: Page, text: string) {
  await name(page).click()
  await picker(page).getByRole('searchbox').fill(text)
  await picker(page).getByRole('searchbox').press('Enter')
  await expect(picker(page)).toHaveCount(0)
}

test('przycisk przy kursie otwiera kafelek w miejscu czatu, a strona i wykres zostają', async ({
  page,
  context,
  isMobile,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await exchange(context)
  const server = await reports(context)
  await visit(page, '/#cfd-gra')
  await change(page, 'apple')
  await expect(name(page)).toHaveText('Apple')
  await expect(tile(page)).toHaveCount(0)
  expect(server.asked).toEqual([])
  const [address, before, side] = [
    page.url(),
    await page.locator('.desk-chart').boundingBox(),
    await page.locator('.desk-side').boundingBox(),
  ]
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(tile(page)).toBeFocused()
  expect(page.url()).toBe(address)
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(chart(page).first()).toBeVisible()

  // Liczby są z raportów spółki, a pod nimi wykres i rok kursu.
  await expect(tile(page)).toContainText('Stany Zjednoczone, Technologie, Giełda w Nowym Jorku')
  await expect(tile(page)).toContainText('Kwartał do 26 września 2026, obok zmiana przez rok.')
  await expect(row(page, 'revenue')).toHaveText(/^Przychody\s*114,5\smld\s\$\s*\+11,7%$/)
  await expect(row(page, 'net')).toHaveText(/^Zysk netto\s*30,7\smld\s\$/)
  await expect(row(page, 'margin')).toHaveText(/^Marża operacyjna\s*31,1%\s*-0,5\sp\.p\.$/)
  await expect(row(page, 'fcf')).toHaveText(/^Gotówka po inwestycjach, rok\s*136,1\smld\s\$/)
  // Cztery ostatnie lata i dwa założenia.
  const columns = tile(page).getByRole('list', { name: 'Przychody i zysk' }).getByRole('button')
  await expect(columns).toHaveCount(6)
  await expect(tile(page).getByRole('note')).toHaveCount(0)
  await expect(tile(page).locator('.insight-facts a').first()).toHaveAttribute(
    'href',
    /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/320193\//,
  )
  await expect(tile(page).locator('.insight-swings')).toContainText(/Zwykły dzień\s*±\d/)
  await expect(tile(page)).toContainText('To symulacja do nauki, a nie porada inwestycyjna.')
  expect(await fits(page)).toBe(true)

  if (!isMobile) {
    // Kafelek stoi dokładnie tam, gdzie prawa kolumna, a wykres nie drgnął.
    const box = (await page.locator('.insight').boundingBox())!
    for (const key of ['x', 'y', 'width', 'height'] as const)
      expect(Math.abs(box[key] - side![key]), key).toBeLessThan(1.5)
    expect(await page.locator('.desk-chart').boundingBox()).toEqual(before)
    await expect(page.locator('.desk-side')).toHaveAttribute('inert')
    await page.keyboard.press('Escape')
  } else await tile(page).getByRole('button', { name: 'Zamknij: Analiza AI' }).click()
  await expect(tile(page)).toHaveCount(0)
  await expect(button(page)).toBeFocused()
  if (!isMobile) await expect(page.locator('.desk-side')).not.toHaveAttribute('inert')
  expect(server.asked).toEqual(['AAPL'])
  expect(errors).toEqual([])
})

test('kafelek idzie za wykresem, a przy krypto mówi, czemu nie ma raportów', async ({ page, context }) => {
  await exchange(context)
  const server = await reports(context)
  await visit(page, '/#cfd-gra')
  await button(page).click()
  await expect(tile(page).getByRole('heading', { name: 'Bitcoin' })).toBeVisible()
  await expect(tile(page)).toContainText('Bitcoin to kryptowaluta, a nie spółka, więc nie składa raportów.')
  // Dziennych świec Bitcoina test ma 720, wszystkie po 50 000.
  await expect(tile(page).locator('.insight-swings')).toContainText(/Przez rok\s*0,00%/)
  expect(server.asked).toEqual([])
  await tile(page).getByRole('button', { name: 'Toyota' }).click()
  await expect(name(page)).toHaveText('Toyota')
  await expect(tile(page)).toContainText('Japonia, Motoryzacja, Giełda w Nowym Jorku')
  await expect(row(page, 'revenue')).toBeVisible()
  expect(server.asked).toEqual(['TM'])
})
for (const [who, text] of [
  ['CD Projekt', 'CD Projekt składa raporty w Polsce'],
  ['Siemens', 'Siemens składa raporty w swoim kraju'],
  ['WIG20', 'WIG20 to indeks'],
  ['Srebro', 'Srebro to surowiec'],
  ['EUR/PLN', 'EUR/PLN to para walut'],
])
  test(`bez zgadywania: ${who} nie ma liczb z SEC i kafelek podaje powód`, async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, 'Zdania są te same.')
    await exchange(context)
    const server = await reports(context)
    await visit(page, '/#cfd-gra')
    await change(page, who)
    await button(page).click()
    await expect(tile(page)).toContainText(text)
    await expect(tile(page).locator('.insight-numbers')).toHaveCount(0)
    expect(server.asked).toEqual([])
  })

test('braki i nowszy raport są nazwane, a awaria ma ponowną próbę', async ({ page, context }) => {
  await exchange(context)
  const none = { now: null, before: null, change: null, why: 'missing' }
  const server = await reports(context, (answer) => ({
    ...answer,
    lines: { ...answer.lines, fcf: { quarter: none, ttm: none, year: none } },
    newer: { form: '10-Q', period: '2026-12-26', filed: '2027-01-29', url: 'https://www.sec.gov/nowy.htm' },
  }))
  server.fail = true
  await visit(page, '/#cfd-gra')
  await change(page, 'apple')
  await button(page).click()
  await expect(tile(page).getByRole('alert')).toContainText('Nie udało się pobrać raportów.')
  server.fail = false
  await tile(page).getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(row(page, 'revenue')).toBeVisible()
  await expect(row(page, 'fcf')).toHaveCount(0)
  await expect(tile(page).getByRole('note')).toContainText('Spółka złożyła już nowszy raport')
  await expect(tile(page).getByRole('note').getByRole('link')).toHaveAttribute(
    'href',
    'https://www.sec.gov/nowy.htm',
  )
})

test('z kafelka przechodzi się do pełnego raportu i portfela, a powrót zastaje go otwartego', async ({
  page,
  context,
}) => {
  await exchange(context)
  await reports(context)
  await visit(page, '/#cfd-gra')
  await change(page, 'apple')
  await button(page).click()
  await tile(page).getByRole('button', { name: 'Pełny raport' }).click()
  await expect(title(page)).toHaveText('Analiza AI')
  await expect(page.locator('.firms > button')).toHaveText('Apple')
  await page.getByRole('button', { name: 'Wróć do gry' }).click()
  await expect(tile(page).getByRole('heading', { name: 'Apple' })).toBeVisible()
  await tile(page).getByRole('button', { name: 'Mój portfel' }).click()
  await expect(page.getByText('Nie masz teraz otwartych pozycji.')).toBeVisible()
})

test('zlecenie z wykresu działa przy otwartym kafelku, a schowane kafelki wracają, gdy są potrzebne', async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(isMobile, 'Na telefonie nie ma prawej kolumny.')
  await exchange(context)
  await reports(context)
  await visit(page, '/#cfd-gra')
  await button(page).click()
  await expect(tile(page)).toBeVisible()
  await quick(page).getByRole('button', { name: /^Kup/ }).click()
  await expect(page.getByRole('region', { name: 'Twoje pozycje' }).getByRole('listitem')).toHaveCount(1)
  await expect(tile(page)).toBeVisible()
  // Ten sam przycisk w menu z boku zamyka kafelek.
  await page
    .getByRole('navigation', { name: 'Menu gry' })
    .getByRole('button', { name: 'Analiza AI', exact: true })
    .click()
  await expect(tile(page)).toHaveCount(0)
})

test('na telefonie kafelek zamyka stuknięcie obok', async ({ page, context, isMobile }) => {
  test.skip(!isMobile)
  await exchange(context)
  await reports(context)
  await visit(page, '/#cfd-gra')
  await button(page).click()
  await expect(tile(page)).toBeVisible()
  await page.mouse.click(180, 70)
  await expect(tile(page)).toHaveCount(0)
  await expect(title(page)).toHaveText('Gra CFD')
})

test('„Wstecz” w kafelku wraca tam, skąd gracz przyszedł', async ({ page, context }) => {
  await exchange(context)
  await reports(context)
  await visit(page, '/#cfd-gra')
  await button(page).click()
  const back = tile(page).getByRole('button', { name: 'Wstecz' })
  await expect(back).toHaveAttribute('title', 'Wróć do poprzedniego widoku')
  // Spółka wybrana w kafelku: najpierw powrót do instrumentu, od którego gracz zaczął.
  await tile(page).getByRole('button', { name: 'Apple' }).click()
  await expect(tile(page).getByRole('heading', { name: 'Apple' })).toBeVisible()
  await expect(name(page)).toHaveText('Apple')
  await expect(back).toHaveAttribute('title', 'Wróć do: Bitcoin')
  await back.click()
  await expect(tile(page).getByRole('heading', { name: 'Bitcoin' })).toBeVisible()
  await expect(name(page)).toHaveText('Bitcoin')
  // A potem do tego, co stało w tym miejscu przed kafelkiem.
  await back.click()
  await expect(tile(page)).toHaveCount(0)
  await expect(button(page)).toBeFocused()
  await expect(button(page)).toHaveAttribute('aria-expanded', 'false')
  // Napis i oba przyciski mieszczą się w nagłówku kafelka.
  await button(page).click()
  const parts = await page
    .locator('.insight > header > *')
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect()).map(({ left, right }) => [left, right]),
    )
  expect(parts[0][1]).toBeLessThanOrEqual(parts[1][0])
  expect(parts[1][1]).toBeLessThanOrEqual(parts[2][0])
})

test.describe('z ruchem', () => {
  test.use({ reducedMotion: 'no-preference' })
  test('kafelek rozwija się i zwija płynnie, a potem stoi w pełnym rozmiarze', async ({ page, context }) => {
    await exchange(context)
    await reports(context)
    await visit(page, '/#cfd-gra')
    const height = () => page.locator('.insight').evaluate((node) => node.getAnimations().length)
    await button(page).click()
    await expect(page.locator('.insight')).toHaveClass(/rolling/)
    expect(await height()).toBeGreaterThan(0)
    await expect(page.locator('.insight')).not.toHaveClass(/rolling/)
    await expect(tile(page).getByRole('button', { name: 'Mój portfel' })).toBeVisible()
    await tile(page).getByRole('button', { name: 'Zamknij: Analiza AI' }).click()
    await expect(tile(page)).toHaveCount(0)
    await expect(page.locator('.insight')).toBeHidden()
  })
})

test('kliknięcie w nazwę nad wykresem zmienia instrument: kraj, skrót, grupa i klawiatura', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context)
  await visit(page, '/#cfd-gra')
  await expect(name(page)).toHaveText('Bitcoin')
  await expect(name(page)).toHaveAttribute('title', 'Zmień instrument. Kursy z giełdy Kraken.')
  await expect(page.locator('.desk-chart > header')).not.toContainText('Prawdziwy kurs')
  await name(page).click()
  const find = picker(page).getByRole('searchbox'),
    rows = picker(page).getByRole('listitem')
  // Na telefonie pole samo nie dostaje fokusu, bo klawiatura zasłoniłaby listę.
  if (isMobile) await expect(find).not.toBeFocused()
  else await expect(find).toBeFocused()
  await find.fill('japonia')
  await expect(rows).toHaveText([
    ...[/JP225/, /Japonia ETF/, /Toyota/, /Sony/, /Mitsubishi UFJ/],
    ...[/Honda/, /Sumitomo Mitsui/, /Mizuho/, /Nomura/, /Kioxia/],
  ])
  await find.fill('nie ma takiego')
  await expect(picker(page)).toContainText('Nie ma instrumentu „nie ma takiego”.')
  await find.fill('')
  await picker(page).getByRole('button', { name: 'Surowce', exact: true }).click()
  await expect(rows).toHaveCount(14)
  await find.focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(rows.nth(1).getByRole('button')).toBeFocused()
  const second = await rows.nth(1).locator('b').innerText()
  await page.keyboard.press('Enter')
  await expect(picker(page)).toHaveCount(0)
  await expect(name(page)).toHaveText(second)
  await expect(name(page)).toBeFocused()
  await name(page).click()
  await page.keyboard.press('Escape')
  await expect(picker(page)).toHaveCount(0)
  await expect(name(page)).toHaveText(second)
  expect(await fits(page)).toBe(true)
})
test('lista obok wykresu też znajduje spółki po kraju', async ({ page, context }) => {
  await exchange(context)
  await visit(page, '/#cfd-gra')
  await list(page).getByRole('searchbox').fill('chiny')
  // Czternaście spółek z Nowego Jorku, jedna 24/7, trzy indeksy z Hongkongu i fundusz.
  await expect(list(page).locator('.desk-asset')).toHaveCount(19)
  await expect(list(page).locator('.desk-asset').filter({ hasText: 'Hang Seng' })).toHaveCount(3)
  await expect(list(page).locator('.desk-abroad .flag')).toHaveCount(15)
})

test.describe('bez przeglądarki', () => {
  test.skip(({ isMobile, browserName }) => isMobile || browserName === 'webkit', 'Same rachunki i katalog.')
  const today = Math.floor(DAY / 864e5) * 864e5
  const bars = (closes: number[]): Candle[] =>
    closes.map((c, i) => ({ t: today - (closes.length - 1 - i) * 864e5, o: c, h: c + 1, l: c - 1, c }))

  test('wahania kursu zgadzają się z policzonymi na kartce', () => {
    // 199 dni po 100, szczyt 125, spadek do 50, odbicie do 80 i spokój do dziś.
    const closes = [...Array(199).fill(100), 125, 50, ...Array(199).fill(80)]
    const swings = swingsOf(bars(closes), 80, DAY)!
    expect([swings.low, swings.high]).toEqual([49, 126])
    expect(swings.place).toBeCloseTo((80 - 49) / (126 - 49), 10)
    expect(swings.drop.v).toBeCloseTo(-0.6, 10)
    expect(swings.drop.to - swings.drop.from).toBe(864e5)
    expect(swings.month).toBeCloseTo(0, 10)
    expect(swings.year).toBeCloseTo(-0.2, 10)
  })
  test('krótka historia nie udaje roku, a bardzo krótka nie daje żadnych liczb', () => {
    expect(swingsOf(bars(Array(LEAST_BARS - 1).fill(100)), 100, DAY)).toBeUndefined()
    const young = swingsOf(bars(Array(100).fill(100)), 110, DAY)!
    expect(young.year).toBeUndefined()
    expect(young.month).toBeCloseTo(0.1, 10)
    // Kurs z tej chwili bywa wyżej niż szczyt ostatniej świecy.
    expect(young.high).toBe(110)
    expect(young.place).toBe(1)
    // Świece sprzed roku się nie liczą.
    expect(swingsOf(bars([900, ...Array(380).fill(100)]), 100, DAY)!.high).toBe(101)
    // Dawno zawieszone notowania nie mają zmiany z miesiąca.
    expect(swingsOf(bars(Array(100).fill(100)), 100, DAY + 40 * 864e5)!.month).toBeUndefined()
  })
  test('każda spółka z analizą jest w grze, a każda zagraniczna ma swój kraj i flagę', () => {
    const flags = JSON.parse(readFileSync(new URL('../src/flagi.json', import.meta.url), 'utf8')) as object
    expect(covered).toHaveLength(278)
    for (const id of covered) {
      const { group, market, old } = assetOf(id)
      expect([group, market, !!old], id).toEqual(['Akcje', 'usa', false])
    }
    // Akcje z Nowego Jorku mają analizę, poza sześcioma bez liczb w SEC, a z innych giełd żadna.
    const silent = offered.filter(
      ({ id, market, group }) => covers(id) !== (group === 'Akcje' && market === 'usa'),
    )
    expect(silent.map(({ id }) => id).sort()).toEqual(['ANT', 'CBRS', 'CNI', 'IBN', 'SKHY', 'SPCX'])
    const abroad = offered.filter(({ land }) => land)
    expect(new Set(abroad.map(({ land }) => land)).size).toBeGreaterThanOrEqual(20)
    for (const { id, land } of abroad) expect(Object.keys(flags), id).toContain(land)
    expect(homeOf(assetOf('TM'))).toBe('JP')
    expect(homeOf(assetOf('SIE'))).toBe('DE')
    expect(homeOf(assetOf('AAPL'))).toBe('US')
    expect(homeOf(assetOf('CDR'))).toBe('PL')
    expect(homeOf(assetOf('BTC'))).toBeUndefined()
    expect(new Set(assets.map(({ id }) => id)).size).toBe(assets.length)
  })
})
