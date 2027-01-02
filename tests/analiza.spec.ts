import type { BrowserContext } from '@playwright/test'
import { chart, choose, DAY, exchange, MINUTE, title, visit } from './cfd.base'
import { candlesAt, priceAt } from './cfd.prices'
import { expect, test, type Page } from './base'
import { answerOf } from './company.base'
import { assetOf } from '../src/cfd/market'
import { covered } from '../src/cfd/company'
import { riskOf } from '../src/cfd/risk'
import { sectorOf } from '../src/cfd/sectors'

// Zakładka „Analiza AI” na wycinku prawdziwych raportów Apple. SEC, giełdy i model są podstawione.
const region = (page: Page, name: string | RegExp) => page.getByRole('region', { name })
const figures = (page: Page) => region(page, 'Liczby z raportów')
const line = (page: Page, id: string) => page.locator(`tr[data-row='${id}']`)
// Nazwa spółki nad raportem i tabela, którą otwiera.
const firm = (page: Page) => page.locator('.firms > button')
const table = (page: Page) => page.getByRole('dialog', { name: 'Wybierz spółkę' })
const firms = (page: Page) => table(page).getByRole('list', { name: 'Spółki' }).getByRole('button')
async function swap(page: Page, text: string) {
  await firm(page).click()
  await table(page).getByRole('searchbox').fill(text)
  await table(page).getByRole('searchbox').press('Enter')
  await expect(table(page)).toHaveCount(0)
  await expect(firm(page)).toBeFocused()
}
type Answer = Awaited<ReturnType<typeof answerOf>>

// Co odpowiada nasz serwer. change zmienia odpowiedź, a fail udaje awarię.
async function reports(context: BrowserContext, change: (answer: Answer) => unknown = (answer) => answer) {
  const state = {
    asked: [] as string[],
    fail: false,
    note: { text: 'Prosty opis.' as string | null, model: 'maly-model' },
  }
  const made = change(await answerOf('AAPL'))
  await context.route('**/api/company-facts**', async (route) => {
    const url = new URL(route.request().url())
    state.asked.push(url.search)
    if (state.fail) return route.fulfill({ status: 503 })
    await route.fulfill({ json: url.searchParams.has('note') ? state.note : made })
  })
  return state
}
// Z menu otwiera się kafelek, a dopiero z niego pełny raport.
async function enter(page: Page, isMobile: boolean, menu = 'Menu gry', name = 'Analiza AI') {
  await expect(page.locator('.desk-top h1')).toBeVisible()
  if (isMobile) await page.getByRole('button', { name: menu }).click()
  await page.getByRole('navigation', { name: menu }).getByRole('button', { name, exact: true }).click()
  await page
    .getByRole('complementary', { name })
    .getByRole('button', { name: /^(Pełny raport|Raporty spółek|Company reports)$/ })
    .click()
  await expect(title(page)).toHaveText(name)
}
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

test('raport Apple: liczby z 10-K, daty i odnośniki do SEC', async ({ page, context, isMobile }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await exchange(context)
  const server = await reports(context)
  await visit(page, '/#cfd-gra')
  await enter(page, isMobile)
  // Na wykresie jest Bitcoin, który raportów nie składa.
  await expect(page.locator('.probe-pick')).toContainText('Bitcoin nie składa raportów w SEC')
  await expect(firm(page)).toHaveText('Apple')
  // Po wyborze spółki uwaga o Bitcoinie znika.
  await swap(page, 'microsoft')
  await expect(firm(page)).toHaveText('Microsoft')
  await expect(page.locator('.probe-pick')).not.toContainText('Bitcoin')
  await swap(page, 'AAPL')

  const brief = region(page, 'Ostatnie wyniki')
  await expect(brief).toContainText('Kwartał do 26 września 2026')
  await expect(brief).toContainText(/Przychody wyniosły 114,5\smld\s\$, o 11,7% więcej niż rok wcześniej\./)
  await expect(brief).toContainText(/Zysk netto wyniósł 30,7\smld\s\$, czyli 26,8% przychodów\./)
  await expect(brief.getByRole('button')).toHaveCount(0)

  // Każdy wiersz ma liczbę teraz, rok wcześniej, zmianę i raport.
  await expect(line(page, 'revenue')).toContainText(/114,5\smld\s\$\s*102,5\smld\s\$\s*\+11,7%/)
  await expect(line(page, 'operMargin')).toContainText(/31,1%\s*31,6%\s*-0,5\sp\.p\./)
  await figures(page).getByRole('button', { name: 'Rok', exact: true }).click()
  await expect(line(page, 'revenue')).toContainText(/478,8\smld\s\$\s*416,2\smld\s\$\s*\+15,1%/)
  await expect(line(page, 'fcf')).toContainText(/136,1\smld\s\$/)
  await expect(line(page, 'debt')).toContainText(/80,1\smld\s\$\s*98,7\smld\s\$\s*-18,8%/)
  await expect(line(page, 'revenue').getByRole('link')).toHaveAccessibleName(
    'Źródło: raport 10-K złożony 3 listopada 2026',
  )
  const links = await page
    .locator('.probe a')
    .evaluateAll((all) =>
      all.map((a) => [(a as HTMLAnchorElement).href, (a as HTMLAnchorElement).rel] as const),
    )
  expect(links.length).toBeGreaterThan(20)
  for (const [href, rel] of links) {
    expect(href).toMatch(/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/320193\//)
    expect(rel).toBe('noreferrer')
  }
  expect(server.asked).toEqual(['?id=AAPL', '?id=MSFT'])
  expect(await fits(page)).toBe(true)

  await page.getByRole('button', { name: 'Wróć do gry' }).click()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(chart(page).first()).toBeVisible()
  expect(errors).toEqual([])
})

test('wykres: kolumna mówi swoje liczby, a scenariusze są podpisane jako założenia', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context)
  await reports(context)
  await visit(page, '/#cfd-gra')
  await enter(page, isMobile)
  const read = page.locator('.probe-chart .probe-read')
  await expect(read).toContainText('Rok obrotowy do 26 września 2026')
  const columns = page.getByRole('list', { name: 'Przychody i zysk' }).getByRole('button')
  await expect(columns).toHaveCount(8)
  await columns.first().click()
  await expect(read).toContainText('Rok obrotowy do 25 września 2021')
  await expect(read).toContainText(/365,8\smld\s\$/)
  await columns.last().click()
  await expect(read).toContainText('Założenie: scenariusz optymistyczny')

  // Założenia mają konkretny rok spółki i raport, a wynik zgadza się z ręcznym przeliczeniem.
  const bad = region(page, 'Scenariusz pesymistyczny'),
    good = region(page, 'Scenariusz optymistyczny')
  await expect(bad).toContainText('Przychody spadają o 2,8%, jak w roku obrotowym do 30 września 2023.')
  await expect(bad).toContainText(/465,4\smld\s\$/)
  await expect(good).toContainText('Przychody rosną o 15,1%, jak w roku obrotowym do 26 września 2026.')
  await expect(good).toContainText(/550,9\smld\s\$/)
  await expect(bad).toContainText('W ostatnich raportach nie ma na to mocnego sygnału.')
  await expect(page.locator('.probe-cases')).toContainText('To przeliczenie, a nie prognoza')
  await expect(page.locator('.probe-cases')).toContainText('Nie mówi nic o kursie akcji.')
  // Te same lata są też w tabeli, każdy ze swoim raportem.
  await page.getByText('Lata w tabeli').click()
  await expect(page.locator('.probe-more tbody tr')).toHaveCount(6)
  await expect(page.locator('.probe-more tbody tr').first().getByRole('link')).not.toHaveCount(0)
})

test('braki, stare dane i nowszy raport są nazwane, a nie ukryte', async ({ page, context, isMobile }) => {
  await exchange(context)
  const none = { now: null, before: null, change: null, why: 'missing' }
  const empty = { quarter: none, ttm: none, year: none }
  await reports(context, (answer) => ({
    ...answer,
    ...{ old: true, scenarios: { none: 'short' } },
    newer: { form: '10-Q', period: '2026-12-26', filed: '2027-01-29', url: 'https://www.sec.gov/nowy.htm' },
    lines: { ...answer.lines, capex: empty, fcf: empty },
    state: { ...answer.state, debt: none, netDebt: none },
  }))
  await visit(page, '/#cfd-gra')
  await enter(page, isMobile)
  const warning = region(page, 'Ile sprzedaje i ile z tego zostaje').getByRole('note')
  await expect(warning).toContainText('Spółka złożyła już nowszy raport')
  await expect(warning).toContainText('Tu są liczby do 26 września 2026.')
  await expect(warning.getByRole('link')).toHaveAttribute('href', 'https://www.sec.gov/nowy.htm')
  await expect(line(page, 'fcf')).toContainText(/brak\s*brak\s*brak/)
  await expect(figures(page).getByRole('note')).toHaveText(
    'Brak w danych SEC: Inwestycje, Wolne przepływy pieniężne, Dług finansowy, Dług netto.',
  )
  // Zdania o długu nie da się złożyć, więc go nie ma. Scenariuszy też nikt nie zgaduje.
  await expect(region(page, 'Ostatnie wyniki')).not.toContainText('Dług')
  await expect(page.getByText('scenariusz byłby zgadywaniem')).toBeVisible()
  await expect(region(page, /^Scenariusz/)).toHaveCount(0)
  await expect(page.getByRole('list', { name: 'Przychody i zysk' }).getByRole('button')).toHaveCount(6)
})

for (const [what, more, text] of [
  [
    'stare liczby',
    { old: true },
    'Ostatnie liczby są z 26 września 2026, więc mogły się już zdezaktualizować.',
  ],
  [
    'niesprawdzona lista raportów',
    { checked: false },
    'Nie udało się sprawdzić, czy spółka złożyła nowszy raport.',
  ],
  ['świeże liczby', {}, ''],
] as const)
  test(`${what}: strona ${text ? 'ostrzega' : 'nie straszy bez powodu'}`, async ({
    page,
    context,
    isMobile,
  }) => {
    await exchange(context)
    await reports(context, (answer) => ({ ...answer, ...more }))
    await visit(page, '/#cfd-gra')
    await enter(page, isMobile)
    await expect(region(page, 'Ostatnie wyniki')).toContainText('114,5')
    const warning = region(page, 'Ile sprzedaje i ile z tego zostaje').getByRole('note')
    if (text) await expect(warning).toHaveText(text)
    else await expect(warning).toHaveCount(0)
  })

test('bank nie ma wierszy, które u banku nic nie znaczą, i strona mówi dlaczego', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context)
  await reports(context, (answer) => ({
    ...answer,
    bank: true,
    lines: { ...answer.lines, gross: null, oper: null, cfo: null, capex: null, fcf: null },
    margins: { ...answer.margins, gross: null, oper: null },
    state: { ...answer.state, cash: null, debt: null, netDebt: null },
  }))
  await visit(page, '/#cfd-gra')
  await enter(page, isMobile)
  await expect(line(page, 'revenue')).toBeVisible()
  for (const id of ['operMargin', 'fcf', 'debt', 'netDebt']) await expect(line(page, id)).toHaveCount(0)
  await expect(figures(page).getByRole('note')).toHaveCount(0)
  await expect(figures(page)).toContainText(/bank/i)
})

test('gdy SEC milczy, jest powód i ponowna próba, a nie puste miejsce', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context)
  const server = await reports(context)
  server.fail = true
  await visit(page, '/#cfd-gra')
  await enter(page, isMobile)
  await expect(page.getByRole('alert')).toContainText('Nie udało się pobrać raportów.')
  server.fail = false
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(region(page, 'Ostatnie wyniki')).toContainText('114,5')
})

test('model językowy: tylko na prośbę, podpisany, a zmyślona liczba odrzuca cały tekst', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context)
  const server = await reports(context, (answer) => ({ ...answer, explains: true }))
  await visit(page, '/#cfd-gra')
  await enter(page, isMobile)
  const brief = region(page, 'Ostatnie wyniki'),
    button = brief.getByRole('button', { name: 'Wyjaśnij prościej' })
  await expect(button).toBeVisible()
  expect(server.asked).toEqual(['?id=AAPL'])
  await button.click()
  await expect(brief.locator('blockquote')).toContainText('Prosty opis.')
  await expect(brief.locator('blockquote')).toContainText('Napisał to model językowy maly-model')
  expect(server.asked).toEqual(['?id=AAPL', '?id=AAPL&note=pl'])
  server.note = { text: null, model: 'maly-model' }
  await page.getByRole('button', { name: 'Mój portfel' }).click()
  await page.getByRole('button', { name: 'Spółka', exact: true }).click()
  await button.click()
  await expect(brief).toContainText('Tekst modelu nie przeszedł kontroli')
  await expect(brief.locator('blockquote')).toHaveCount(0)
})

test('gość po angielsku: ta sama analiza, bez polskich słów i bez serwera gry', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context)
  await reports(context)
  const asked: string[] = []
  page.on('request', (r) => asked.push(new URL(r.url()).pathname))
  await page.goto('/?demo=true&lang=en#cfd')
  await enter(page, isMobile, 'Game menu', 'AI analysis')
  await expect(region(page, 'Latest results')).toContainText(
    'Revenue was $114.5B, 11.7% more than a year earlier.',
  )
  const words = await page.locator('.desk.probing').innerText()
  // Nazwy spółek z Polski mają polskie litery, więc lista wyboru się nie liczy.
  expect(words.replace(/^.*option.*$/gm, '')).not.toMatch(/[ąćęłńóśźż]/i)
  await page.getByRole('button', { name: 'My portfolio' }).click()
  await expect(page.getByText('You have no open positions right now.')).toBeVisible()
  expect(asked.filter((path) => /^\/api\/(cfd|konto)/.test(path))).toEqual([])
  expect(await fits(page)).toBe(true)
})

// Portfel: long na CD Projekcie, short na Nvidii i Bitcoin.
const position = (id: string, asset: string, long: boolean, stake: number, lever: number, entry: number) => ({
  ...{ id, asset, long, stake, lever, entry },
  ...{ at: DAY - 5 * MINUTE, seen: DAY - MINUTE },
})
const now = (id: string) => priceAt(id, DAY)
const portfolio = [
  position('a', 'CDR', true, 1000, 5, now('CDR')),
  position('b', 'NVDA', false, 2000, 1, now('NVDA')),
  position('c', 'BTC', true, 300, 10, 50_000),
]
test('mój portfel: koncentracja, branże i ryzyko policzone w przeglądarce', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context, { still: true })
  await reports(context)
  const asked: URL[] = []
  page.on('request', (r) => asked.push(new URL(r.url())))
  await visit(page, '/#cfd-gra', { cash: 6700, open: portfolio })
  await enter(page, isMobile)
  asked.length = 0
  await page.getByRole('button', { name: 'Mój portfel' }).click()
  const split = region(page, 'Koncentracja i branże')
  // 5000 na CDR, 2000 na Nvidii i 3000 na Bitcoinie przy rachunku około 10 000.
  await expect(split.getByRole('listitem')).toContainText([/Gry.*50%/s, /Krypto.*30%/s, /Czipy.*20%/s])
  await expect(split).toContainText(/Kwota w grze do rachunku\s*×1,0/)
  await expect(split).toContainText(/Efektywna liczba pozycji\s*2,6\s*z 3 otwartych/)
  await expect(line(page, 'NVDA')).toContainText('Short')

  // Zmienność i obsunięcie zgadzają się z osobnym przeliczeniem na tych samych świecach.
  const flat = Array.from({ length: 720 }, (_, i) => {
    const t = (Math.floor(DAY / 864e5) - 719 + i) * 864e5
    return { t, o: 50_000, h: 50_000, l: 50_000, c: 50_000 }
  })
  const expected = riskOf(
    10_000,
    [5000, -2000, 3000].map((value, i) => {
      const id = portfolio[i].asset
      return { id, value, sector: sectorOf(assetOf(id)) }
    }),
    new Map([
      ['CDR', candlesAt('CDR', 86400, DAY)],
      ['NVDA', candlesAt('NVDA', 86400, DAY)],
      ['BTC', flat],
    ]),
    DAY,
  ).measured!
  const tile = (name: string) =>
    region(page, 'Ten sam portfel w przeszłości')
      .locator('.desk-tiles > div')
      .filter({ hasText: name })
      .locator('dd')
      .first()
  const read = async (name: string) =>
    Number((await tile(name).innerText()).replace(/[^\d,-]/g, '').replace(',', '.'))
  await expect(tile('Zmienność')).toHaveText(/\d%/)
  expect(expected.vol).toBeGreaterThan(0)
  // Spread i grosze przesuwają kwoty minimalnie, więc porównanie ma mały zapas.
  expect(Math.abs((await read('Zmienność')) - expected.vol * 100)).toBeLessThan(0.3)
  expect(Math.abs((await read('Największe obsunięcie')) - expected.drop.v * 100)).toBeLessThan(0.3)
  await expect(page.locator('.probe-curve svg')).toBeVisible()
  expect(await fits(page)).toBe(true)

  // Na zewnątrz idą tylko pytania o historię kursu: ani kwot, ani dźwigni, ani nicku.
  const outside = asked.filter(({ pathname, host }) => /^\/api\//.test(pathname) || host.includes('kraken'))
  expect(outside.length).toBeGreaterThan(0)
  for (const { searchParams } of outside)
    expect(['id', 'step', 'more', 'hours', 'pair', 'interval', 'since']).toEqual(
      expect.arrayContaining([...searchParams.keys()]),
    )
})

test('póki brakuje historii choć jednej pozycji, portfel nie podaje wyniku z reszty', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context, { still: true })
  await reports(context)
  let free = () => {}
  const held = new Promise<void>((done) => (free = done))
  await context.route('**/api/market-prices?id=NVDA&step=86400', async (route) => {
    await held
    await route.fallback()
  })
  const ready = page.waitForResponse((r) => r.url().includes('id=CDR&step=86400'))
  await visit(page, '/#cfd-gra', { cash: 6700, open: portfolio })
  await enter(page, isMobile)
  await page.getByRole('button', { name: 'Mój portfel' }).click()
  const past = region(page, 'Ten sam portfel w przeszłości')
  await ready
  await expect(past.getByRole('status')).toHaveText('Pobieram historię kursów Twoich pozycji.')
  await page.waitForTimeout(400)
  await expect(past.locator('.desk-tiles dd')).toHaveText(['…', '…', '…'])
  for (const id of ['CDR', 'BTC', 'NVDA']) await expect(line(page, id)).toContainText(/\d%\s*…\s*…/)
  await expect(region(page, 'Założenia i braki').getByRole('note')).toHaveCount(0)
  free()
  await expect(past.locator('.desk-tiles dd').first()).toHaveText(/^[1-9]\d?,\d%$/)
})
test('instrument bez historii: jest nazwany, a wynik mówi, jaką część portfela obejmuje', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context, { still: true })
  await reports(context)
  await context.route('**/api/market-prices?id=NVDA&step=86400', (route) => route.fulfill({ status: 503 }))
  await visit(page, '/#cfd-gra', { cash: 6700, open: portfolio })
  await enter(page, isMobile)
  await page.getByRole('button', { name: 'Mój portfel' }).click()
  await expect(region(page, 'Założenia i braki').getByRole('note')).toHaveText(
    'Bez historii: NVIDIA. Zmienność i obsunięcie obejmują 80% kwoty w grze.',
  )
  await expect(line(page, 'NVDA')).toContainText(/20%\s*brak\s*brak/)
})

test('tabela spółek: szukanie, branża, kolejność po zmianie kursu i klawiatura', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context)
  const server = await reports(context)
  await visit(page, '/#cfd-gra')
  await enter(page, isMobile)
  await firm(page).click()
  await expect(firm(page)).toHaveAttribute('aria-expanded', 'true')
  // Wszystkie spółki z raportami, alfabetycznie, z obecną w kadrze.
  await expect(firms(page)).toHaveCount(covered.length)
  await expect(table(page).getByRole('status')).toHaveText(`${covered.length} spółek`)
  await expect(firms(page).first()).toContainText('3M')
  const current = table(page).locator('.firm[aria-current="true"]')
  await expect(current).toContainText('Apple')
  await expect(current).toBeInViewport({ ratio: 0.9 })
  await expect(current).toContainText(/Technologie.*\d+,\d\d\s\$\s*[+-]?\d+,\d\d%/)
  if (isMobile) await expect(current).toBeFocused()
  else {
    await expect(table(page).getByRole('searchbox')).toBeFocused()
    await expect(current).toContainText('Stany Zjednoczone')
  }
  expect(await fits(page)).toBe(true)
  const box = (await table(page).boundingBox())!,
    { width, height } = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(width)
  expect(box.y + box.height).toBeLessThanOrEqual(height)

  // Branża zawęża listę, a „Dziś” ustawia ją od największego wzrostu, potem od największego spadku.
  await table(page).getByRole('button', { name: 'Finanse', exact: true }).click()
  await expect(table(page).getByRole('status')).toHaveText(/^\d+ sp/)
  const few = await firms(page).count()
  expect(few).toBeGreaterThan(3)
  expect(few).toBeLessThan(covered.length / 3)
  const days = async () =>
    (await table(page).locator('.firm em').allTextContents()).map((text) =>
      Number(text.replace('%', '').replace(',', '.').replace('−', '-')),
    )
  const today = table(page).getByRole('button', { name: 'Dziś' })
  await today.click()
  await expect(today).toHaveAttribute('title', 'Od największego wzrostu')
  const up = await days()
  expect(up).toEqual([...up].sort((a, b) => b - a))
  await today.click()
  const down = await days()
  expect(down).toEqual([...down].sort((a, b) => a - b))
  await today.click()
  await expect(today).toHaveAttribute('title', 'Ustaw według zmiany kursu')

  // Szukanie po kraju obejmuje wszystkie branże. Strzałki chodzą po wierszach, a Escape zamyka.
  const search = table(page).getByRole('searchbox')
  await search.fill('japonia')
  await expect(firms(page).first()).toContainText('Japonia')
  await expect(firms(page).filter({ hasText: 'Toyota' })).toHaveCount(1)
  await search.fill('nic takiego')
  await expect(firms(page)).toHaveCount(0)
  await expect(table(page)).toContainText('Nie ma tu spółki „nic takiego”.')
  await search.press('Enter')
  await expect(table(page)).toBeVisible()
  await search.fill('')
  await search.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(firms(page).nth(1)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(table(page)).toHaveCount(0)
  await expect(firm(page)).toBeFocused()
  await expect(firm(page)).toHaveText('Apple')
  await swap(page, 'toyota')
  await expect.poll(() => server.asked.at(-1)).toBe('?id=TM')
})

test('spółka z wykresu otwiera się od razu', async ({ page, context, isMobile }) => {
  await exchange(context)
  const server = await reports(context)
  await visit(page, '/#cfd-gra')
  await expect(title(page)).toHaveText('Gra CFD')
  await choose(page, /^NVIDIA/)
  await enter(page, isMobile)
  await expect(firm(page)).toHaveText('NVIDIA')
  await expect.poll(() => server.asked).toEqual(['?id=NVDA'])
  await expect(page.locator('.probe-pick')).toContainText('Dane są prawdziwe, gra jest na niby.')
})
