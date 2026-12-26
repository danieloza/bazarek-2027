import { expect, pokaz, test, type Page } from './base'
import { benchmarks, regions } from '../src/indices'
import { indices, last, listingPath } from '../src/simulation'
import { unfold } from './kreator'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
const painted = (page: Page, selector: string) =>
  expect
    .poll(() =>
      page
        .locator(selector)
        .first()
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBeGreaterThan(0)

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
})

test('38 indeksów z co najmniej 30 krajów i wszystkich kontynentów', () => {
  expect(benchmarks).toHaveLength(38)
  expect(new Set(benchmarks.map((b) => b.name)).size).toBe(38)
  expect(new Set(benchmarks.map((b) => b.country)).size).toBeGreaterThanOrEqual(30)
  for (const region of regions)
    expect(
      benchmarks.some((b) => b.region === region),
      region,
    ).toBe(true)
  for (const b of benchmarks) {
    expect(b.series, b.name).toHaveLength(13)
    expect(b.series[0], b.name).toBe(0)
    expect(b.series.every(Number.isFinite), b.name).toBe(true)
  }
})

test('kafelek „Powyżej S&P 500” po kliknięciu pokazuje indeksy innych krajów', async ({ page }) => {
  await page.goto('/#ranking')
  const tile = page.locator('.gauge')
  const front = tile.locator('.gauge-front')
  await expect(front).toContainText('Powyżej S&P 500')
  await front.click()
  await expect(tile.getByRole('option')).toHaveCount(38)
  await expect(front).toHaveJSProperty('inert', true)
  await tile.getByRole('combobox').fill('japonia')
  await expect(tile.getByRole('option')).toHaveText([/Nikkei 225/])
  await tile.getByRole('option').click()
  await expect(front).toContainText('Powyżej Nikkei 225')
  await expect(front).toBeFocused()
  // Liczba na kafelku zgadza się z wynikami w tabeli.
  const csv = page.waitForEvent('download')
  await page.getByRole('button', { name: 'CSV' }).click()
  const text = await (await csv).createReadStream().then(async (s) => {
    let all = ''
    for await (const part of s) all += part
    return all
  })
  const scores = text.trim().split(/\r?\n/).slice(1)
  expect(scores).toHaveLength(300)
  const shown = Number((await tile.locator('.gauge-count').innerText()).split(' ')[0])
  const results = scores.map((line) =>
    Number(
      line
        .replace(/"/g, '')
        .match(/(-?\d+[.,]\d+)\s*%?\s*$/)![1]
        .replace(',', '.'),
    ),
  )
  const line = last(indices['Nikkei 225'])
  // Wyniki w pliku są zaokrąglone, stąd margines dla graczy tuż przy granicy.
  expect(Math.abs(results.filter((r) => r > line).length - shown)).toBeLessThanOrEqual(2)
  await front.click()
  await page.keyboard.press('Escape')
  await expect(front).toBeFocused()
  await front.click()
  await tile.getByRole('button', { name: 'Wróć do wyniku' }).click()
  await expect(front).toBeFocused()
  await expect(front).toContainText('Powyżej Nikkei 225')
  expect(await fits(page)).toBe(true)
})

test('wybór indeksu na wykresie: klawiatura, kraj i powrót', async ({ page }) => {
  await page.goto('/#ranking')
  const button = page.locator('.bento .index-picker > button')
  await button.click()
  const list = page.locator('.bento .index-pop')
  await expect(list).toContainText('Indeks odniesienia')
  await expect(list.getByRole('option')).toHaveCount(38)
  await expect(list.getByRole('option', { name: /WIG20/ })).not.toContainText('%')
  const search = list.getByRole('combobox')
  await search.fill('niemcy')
  await expect(list.getByRole('option').first()).toContainText('DAX')
  await search.press('Enter')
  await expect(button).toContainText('DAX')
  await expect(list).toHaveCount(0)
  await button.click()
  await search.fill('xyzxyz')
  await expect(list).toContainText('Nie mamy takiego indeksu')
  await search.press('Escape')
  await expect(button).toBeFocused()
})

test('rozkład wyników porównuje graczy z indeksami z wybranego regionu', async ({ page }) => {
  await page.goto('/#porownania')
  const rows = page.locator('.cmp-scroll button')
  await expect(rows).toHaveCount(38)
  const azja = benchmarks.filter((b) => b.region === 'Azja i Pacyfik')
  await unfold(page, '.cmp-distribution')
  await page.locator('.cmp-regions').getByRole('button', { name: 'Azja i Pacyfik' }).click()
  await expect(rows).toHaveCount(azja.length)
  for (const b of azja) await expect(page.locator('.cmp-scroll')).toContainText(b.name)
  for (const label of await rows.evaluateAll((all) => all.map((r) => r.getAttribute('aria-label')!))) {
    const [above, below] = label.match(/\d+(?=(, poniżej|$))/g)!.map(Number)
    expect(above + below, label).toBeLessThanOrEqual(300)
    expect(above + below, label).toBeGreaterThan(275)
  }
  expect(await fits(page)).toBe(true)
})

test('loga spółek są w każdej zakładce rankingu i w składach na koniec roku', async ({ page }) => {
  await page.goto('/#gracze')
  for (const [tab, count] of [
    ['Gracze', 40],
    ['Streamerzy', 40],
  ] as const) {
    await page.getByRole('button', { name: tab, exact: true }).click()
    await expect(page.locator('.person .row-picks .company-logo')).toHaveCount(count)
    await expect(page.locator('.person .row-picks .company-logo').first()).toBeVisible()
    await painted(page, '.person .row-picks .company-logo img')
  }
  await page.getByRole('button', { name: 'Dzikie karty', exact: true }).click()
  await unfold(page, '.standings')
  expect(
    await page.locator('.person .rank-row :is(.company-logo, .stamp):visible').count(),
  ).toBeGreaterThanOrEqual(10)
  await expect(page.locator('.cmp-picks tbody tr').first().locator('td .company-logo')).not.toHaveCount(0)
  for (const row of await page.locator('.cmp-picks tbody tr').all())
    expect(await row.locator('td:not(.cmp-wild) .company-logo').count()).toBe(4)
  await unfold(page, '.cmp-picks')
  await page.locator('.cmp-picks .company-logo').first().scrollIntoViewIfNeeded()
  await painted(page, '.cmp-picks .company-logo img')
})

test('wykres spółki pokazuje miesiąc, wynik i dwie linie odniesienia', async ({ page }) => {
  await page.goto('/#wykresy')
  await page.locator('#wykresy').getByRole('button', { name: 'Symulacja' }).click()
  const chart = page.locator('.stock-history')
  await expect(chart).toBeVisible()
  const slider = page.getByLabel('Miesiąc notowań spółki')
  const side = chart.locator('.stock-side')
  // Suwak zmienia opis miesiąca. Czekamy na nowy tekst, bo WebKit rysuje go klatkę później.
  await slider.fill('12')
  const end = await side.innerText()
  await slider.fill('0')
  await expect(side).not.toHaveText(end)
  const [country, symbol] = (await page
    .locator('#wykresy .hold-logo [data-stock]')
    .getAttribute('data-stock'))!.split(':')
  expect(Number.isFinite(last(listingPath({ symbol, country })))).toBe(true)
  expect(await fits(page)).toBe(true)
})

test('wskaźnik pokazuje, ilu graczy na stu pokonało indeks i kto ile zarobił', async ({ page }) => {
  await page.goto('/?etap=final#porownania')
  await unfold(page, '.cmp-distribution')
  const crowd = page.locator('.cmp-crowd')
  const lit = crowd.locator('.cmp-people .win')
  await expect(crowd.locator('.cmp-people i')).toHaveCount(100)
  for (const name of ['S&P 500', 'sWIG80', 'Nasdaq-100']) {
    const row = page.locator('.cmp-scroll button').filter({ has: page.getByText(name) })
    await row.click()
    const above = Number((await row.getAttribute('aria-label'))!.match(/powyżej (\d+)/)![1])
    await expect(crowd.locator('h4')).toContainText(name)
    await expect(crowd.locator('p')).toContainText(`Dokładnie ${above} z 300`)
    await expect(lit).toHaveCount(Math.round(above / 3))
    await expect(crowd.locator('h4 strong')).toHaveText(String(Math.round(above / 3)))
    await expect(crowd.locator('li em')).toHaveText(name)
  }
  const total = async () =>
    (await crowd.locator('li b').allInnerTexts()).reduce((sum, text) => sum + parseInt(text), 0)
  expect(await total()).toBe(300)
  await page.locator('.cmp-switch button').last().click()
  await expect(crowd.locator('p')).toContainText('z 108')
  expect(await total()).toBe(108)
  expect(await fits(page)).toBe(true)
})

test('dymek na wykresie mieści nazwę i wynik w każdym miesiącu, także przy krawędziach', async ({ page }) => {
  await page.goto('/?etap=final#ranking')
  const month = page.locator('.plot-area input').first()
  await month.scrollIntoViewIfNeeded()
  await month.focus()
  const tip = page.locator('.plot-tip').first()
  for (let m = 0; m <= 12; m++) {
    await month.fill(String(m))
    await expect(tip.locator('small')).toHaveText(m ? /\p{L}{3}/u : 'Start')
    const box = await tip.evaluate((e) => {
      const tile = e.closest('.tile')!.getBoundingClientRect()
      const { left, right, width } = e.getBoundingClientRect()
      return {
        wide: width > 120,
        inside: left >= tile.left && right <= tile.right,
        // Wynik ma być widoczny w całości. Długi nick może się skrócić.
        values: [...e.querySelectorAll('b')].every((b) => b.getBoundingClientRect().right <= right),
      }
    })
    expect(box, `miesiąc ${m}`).toEqual({ wide: true, inside: true, values: true })
  }
})
