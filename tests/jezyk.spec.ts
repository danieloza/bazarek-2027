import { readFileSync } from 'node:fs'
import en from '../src/lang/en'
import { wanted } from '../src/lang/choose'
import { texts } from '../scripts/teksty.mjs'
import { expect, test, type Page } from './base'
import { DAY, exchange, visit } from './cfd.base'

// Strona po polsku i po angielsku: komplet tekstów, wybór języka i to, że język nie zmienia niczego poza słowami.
const languages = (page: Page) => page.locator('.langs').filter({ visible: true })
// Na telefonie przełącznik jest w menu, a w ciasnym nagłówku stoi tylko drugi język.
async function speak(page: Page, name: 'PL' | 'EN') {
  const phone = page.locator('.hamburger'),
    shut = async () => (await phone.isVisible()) && !(await languages(page).count())
  if (await shut()) await phone.click()
  await languages(page).getByRole('button', { name, exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', name.toLowerCase())
  if ((await phone.isVisible()) && !(await shut())) await phone.click()
}

test('każdy tekst strony ma angielską wersję, a słownik nie ma martwych wpisów', () => {
  const used = texts()
  expect(used.size).toBeGreaterThan(2000)
  expect([...used].filter(([text]) => !(text in en)).map(([text, where]) => `${where} ${text}`)).toEqual([])
  expect(Object.keys(en).filter((text) => !used.has(text))).toEqual([])
})

test('tłumaczenia mają te same wstawki co oryginał i ani jednej polskiej litery', () => {
  const slots = (text: string) => [...new Set(text.match(/\{\d+\}/g))].sort()
  const wrong = Object.entries(en).filter(
    ([from, to]) =>
      !to.trim() ||
      slots(from).some((slot) => !to.includes(slot)) ||
      slots(to).some((slot) => !from.includes(slot)),
  )
  expect(wrong).toEqual([])
  // Nazwy własne zostają w oryginale.
  const names = /Bąk|Mokry|Łódź|Kraków|Gdańsk|Poznań|Wrocław|Śląsk|Żabka|Tarnów|Toruń|Sącz|zł|ł\b/
  expect(Object.values(en).filter((text) => /[ąćęłńóśźż]/i.test(text) && !names.test(text))).toEqual([])
})

test('język wynika z adresu, potem z wyboru, potem z przeglądarki', () => {
  expect(wanted('en', 'pl', ['pl-PL'])).toBe('en')
  expect(wanted('pl', 'en', ['en-US'])).toBe('pl')
  expect(wanted(null, 'pl', ['en-US'])).toBe('pl')
  expect(wanted(null, null, ['pl-PL', 'en-US'])).toBe('pl')
  expect(wanted(null, null, ['en-GB'])).toBe('en')
  // Kto nie ma żadnego z naszych języków, dostaje angielski. Nieznany język z adresu się nie liczy.
  expect(wanted(null, null, ['de-DE', 'fr'])).toBe('en')
  expect(wanted('xx', null, ['pl'])).toBe('pl')
  expect(wanted('toString', 'constructor', ['pl'])).toBe('pl')
})

for (const [locale, title] of [
  ['pl-PL', 'Bazarek 2.0 i gra CFD'],
  ['en-US', 'Bazarek 2.0 and the CFD Trading Simulator'],
  ['de-DE', 'Bazarek 2.0 and the CFD Trading Simulator'],
])
  test.describe(() => {
    test.use({ locale })
    test(`przeglądarka ${locale} dostaje swój język razem z tytułem i opisem`, async ({ page }) => {
      await page.goto('/')
      await expect(page).toHaveTitle(title)
      const english = locale !== 'pl-PL'
      await expect(page.locator('html')).toHaveAttribute('lang', english ? 'en' : 'pl')
      for (const meta of ['meta[name="description"]', 'meta[property="og:description"]'])
        await expect(page.locator(meta)).toHaveAttribute('content', english ? /^Trade CFDs/ : /^Zagraj w CFD/)
    })
  })

test('wybrany język zostaje po odświeżeniu, a adres zmienia się razem z nim', async ({ page }) => {
  await page.goto('/')
  await speak(page, 'EN')
  await expect(page).toHaveTitle(/CFD Trading Simulator/)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.goto('/?lang=pl#zasady')
  await expect(page.locator('html')).toHaveAttribute('lang', 'pl')
  await expect(page.locator('#zasady')).toBeInViewport()
  await speak(page, 'EN')
  await expect(page).toHaveURL(/\?lang=en#/)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('link do części strony po angielsku trafia na miejsce', async ({ page }) => {
  for (const id of ['ranking', 'zasady', 'spolecznosci']) {
    await page.goto('about:blank')
    await page.goto('/?lang=en#' + id)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#' + id)).toBeInViewport()
    await expect
      .poll(() => page.locator('#' + id).evaluate((node) => Math.abs(node.getBoundingClientRect().top)))
      .toBeLessThan(160)
  }
})

test('zmiana języka w grze nie rusza pozycji, kwot ani wpisanego wkładu', async ({ page, context }) => {
  await exchange(context, { price: 50_000 })
  await visit(page, '/#cfd-gra', {
    cash: 7_000,
    open: [{ id: 'moja', asset: 'BTC', long: true, stake: 3000, lever: 5, entry: 49_000, at: DAY - 36e5 }],
  })
  const digits = async () =>
    (await page.locator('.desk-top dl > div').first().locator('dd').first().innerText()).replace(/\D/g, '')
  const saved = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('bazarek.2027.cfd.Gracz_Discord')!).account)
  await expect(page.locator('.desk-top h1')).toHaveText('Gra CFD')
  const field = page.locator('.desk-quick .desk-stake:not(.desk-lever) input')
  await field.fill('2350')
  await field.blur()
  await expect(field).toHaveValue('2\u00a0350')
  const [before, account] = [await digits(), await saved()]
  await speak(page, 'EN')
  await expect(page.locator('.desk-top h1')).toHaveText('CFD simulator')
  await expect(field).toHaveValue('2,350')
  await expect(page.getByRole('region', { name: 'Your positions' }).getByRole('listitem')).toHaveCount(1)
  expect(await digits()).toBe(before)
  expect(await saved()).toEqual(account)
  // Kwota z angielskim przecinkiem znaczy to samo co z polską spacją.
  await field.fill('1,500')
  await field.blur()
  await expect(field).toHaveValue('1,500')
  await speak(page, 'PL')
  await expect(field).toHaveValue('1\u00a0500')
  expect(await saved()).toEqual(account)
})

// Polskie słowa, których nie ma w żadnym angielskim tekście. Nazwy spółek i nicki zostają w oryginale.
const cut = (text: string) => text.toLowerCase().match(/[a-ząćęłńóśźż]{3,}/g) ?? []
const english = new Set(Object.values(en).flatMap(cut))
const polish = new Set(
  Object.entries(en)
    .flatMap(([from, to]) => (from === to ? [] : cut(from)))
    .filter((word) => !english.has(word)),
)
const json = (name: string) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'))
const strings = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Object.values(value ?? {}).flatMap(strings)
const own = [
  ...json('../public/stocks.json').stocks.flatMap((row: unknown[]) => row.slice(1, 3)),
  ...strings(json('../api/instruments.json')),
  ...[
    'Bielsku-Białej',
    'Wrocław',
    'Kraków',
    'Gdańsk',
    'Poznań',
    'Łódź',
    'Białystok',
    'Rzeszów',
    'Toruń',
    'Zielona Góra',
  ],
  ...[
    'Gorzów',
    'CD Projekt',
    'Polski',
    'ING Bank Śląski',
    'Dom Development',
    'Mokry Suchar',
    'Karol Kowalczyk',
    'Hot Rod',
  ],
]
  .filter(
    (name): name is string =>
      typeof name === 'string' && cut(name).some((word) => polish.has(word) || /[ąćęłńóśźż]/.test(word)),
  )
  .sort((a, b) => b.length - a.length)
const leaks = (seen: string[]) =>
  [...new Set(seen)].filter((text) => {
    const rest = own.reduce((left, name) => left.replaceAll(name, ' '), text).replace(/\S+_\d+/g, ' ')
    return cut(rest).some((word) => polish.has(word) || /[ąćęłńóśźż]/.test(word))
  })
const seen = (page: Page) =>
  page.evaluate(() =>
    [...document.body.querySelectorAll('*')]
      .filter((el) => !/^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName))
      .flatMap((el) => [
        ...[...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent!.trim()),
        ...['aria-label', 'aria-valuetext', 'title', 'alt', 'placeholder'].map(
          (name) => el.getAttribute(name) ?? '',
        ),
      ])
      .filter(Boolean),
  )

for (const [place, hash] of [
  ['na stronie głównej', '#start'],
  ['w kokpicie', '#panel'],
  ['w grze', '#cfd'],
  ['na stronie o grze', '#poznaj-cfd'],
  ['w regulaminie', '#regulamin'],
])
  test(`po angielsku nie ma polskich słów ${place}, od razu i po zmianie języka`, async ({
    page,
    context,
  }) => {
    await exchange(context)
    await page.goto('/?demo=true&lang=en' + hash)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading').first()).toBeAttached()
    await page.waitForTimeout(1500)
    expect(leaks(await seen(page))).toEqual([])
    // Ten sam ekran, tylko zaczęty po polsku. Teksty z tabel i z pamięci muszą się zmienić razem z resztą.
    await page.goto('about:blank')
    await page.goto('/?demo=true&lang=pl' + hash)
    await expect(page.getByRole('heading').first()).toBeAttached()
    await page.waitForTimeout(1000)
    expect(leaks(await seen(page)).length).toBeGreaterThan(5)
    await speak(page, 'EN')
    await page.waitForTimeout(500)
    expect(leaks(await seen(page))).toEqual([])
  })

test('kto czyta po angielsku, widzi przy osi wykresu strefę czasową', async ({ page, context }) => {
  await exchange(context)
  await page.goto('/?demo=true&lang=en#cfd')
  const zone = page.getByTitle('Chart times are in Warsaw time')
  await expect(zone.first()).toHaveText('CET')
  await speak(page, 'PL')
  await expect(page.locator('.desk-axis').first()).toBeVisible()
  await expect(page.locator('.desk-axis span')).toHaveCount(0)
})

for (const lang of ['pl', 'en'])
  test(`nagłówek mieści się na każdej szerokości: ${lang}`, async ({ page, context, isMobile }) => {
    await exchange(context)
    const widths = isMobile
      ? [320, 360, 390, 430, 480, 600, 768, 900]
      : [901, 968, 1024, 1140, 1280, 1366, 1500, 1600, 1920]
    for (const query of ['demo=true', 'demo=false'])
      for (const hash of ['#start', '#ranking', '#cfd']) {
        await page.goto('about:blank')
        await page.goto(`/?${query}&lang=${lang}${hash}`)
        await expect(page.locator('.mast .brand')).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        for (const width of widths) {
          await page.setViewportSize({ width, height: 800 })
          const tightest = () =>
            page.evaluate(() => {
              const boxes = [...document.querySelectorAll('.mast .brand, .mast nav, .mast-actions > *')]
                .map((el) => el.getBoundingClientRect())
                .filter((box) => box.width)
                .sort((a, b) => a.left - b.left)
              const gaps = boxes.slice(1).map((box, i) => box.left - boxes[i].right)
              return Math.round(Math.min(...gaps, innerWidth - boxes.at(-1)!.right))
            })
          await expect
            .poll(tightest, { message: `${query} ${hash}, okno ${width}` })
            .toBeGreaterThanOrEqual(5)
        }
      }
  })

test('strona /en ma angielski opis i obrazek dla podglądu linku, zanim ruszy kod', async ({ request }) => {
  const html = await (await request.get('/en.html')).text()
  expect(html).toContain('<html lang="en">')
  expect(html.match(/<title>([^<]+)/)?.[1]).toBe('Bazarek 2.0 and the CFD Trading Simulator')
  // Komentarze i skrypty zostają po polsku, bo nikt ich nie widzi.
  expect(html.replace(/<!--[^]*?-->|<(script|style)[^]*?<\/\1>/g, '')).not.toMatch(/[ąćęłńóśźż]/i)
  const image = html.match(/og:image" content="https:\/\/[^/]+(\/podglad-en-\w+\.jpg)"/)?.[1]
  expect((await request.get(image!)).headers()['content-type']).toBe('image/jpeg')
})

// Ile razy przeglądarka przeszła płynnie z obrazu na obraz i czy przyciski zostały po tym czyste.
const count = (page: Page) =>
  page.evaluate(() => {
    const go = document.startViewTransition,
      seen = window as unknown as { moves: number }
    seen.moves = 0
    document.startViewTransition = (update) => {
      seen.moves++
      return go.call(document, update)
    }
  })
const moves = (page: Page) => page.evaluate(() => (window as unknown as { moves: number }).moves)
test.describe('płynna zmiana języka', () => {
  test.use({ reducedMotion: 'no-preference' })
  test('stary język przechodzi w nowy, także przy szybkich kliknięciach', async ({ page, context }) => {
    await exchange(context)
    await page.goto('/?demo=true&lang=pl#ranking')
    await expect(page.locator('.mast .brand')).toBeVisible()
    await count(page)
    await speak(page, 'EN')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    expect(await moves(page)).toBe(1)
    await speak(page, 'PL')
    await speak(page, 'EN')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page).toHaveTitle(en['Bazarek 2.0 i gra CFD'])
    await expect(page.locator('.langs button[style*="view-transition-name"]')).toHaveCount(0)
  })
})
test('przy ograniczonym ruchu język zmienia się od razu, bez animacji', async ({ page, context }) => {
  await exchange(context)
  await page.goto('/?demo=true&lang=pl#ranking')
  await expect(page.locator('.mast .brand')).toBeVisible()
  await count(page)
  await speak(page, 'EN')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  expect(await moves(page)).toBe(0)
})
