import { expect, pokaz, test, type Page } from './base'

const nav = async (page: Page, name: string) => {
  const menu = page.locator('.hamburger')
  if (await menu.isVisible()) await menu.click()
  await page.locator('.mast nav').getByText(name, { exact: true }).click()
}

test.beforeEach(async ({ page }) => {
  await page.clock.setSystemTime(new Date('2026-12-20T12:00:00+01:00'))
})

test.describe('z ruchem', () => {
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'no-preference' }))

  test('każdy nagłówek menu zasłania stronę i odsłania właściwą sekcję', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    await page.locator('.mast .brand').waitFor()
    for (const [name, hash, word] of [
      ['Zasady', 'zasady', 'Zasady gry'],
      ['Porównania', 'porownania', 'Porównania'],
      ['Społeczności', 'spolecznosci', 'Społeczności'],
      ['Notowania', 'wykresy', 'Notowania'],
      ['Ranking', 'ranking', 'Ranking'],
    ]) {
      await nav(page, name)
      await expect(page.locator('.curtain')).toHaveCount(1)
      await expect(page.locator('.curtain b')).toHaveText(word.replace(' ', ' '))
      await expect(page.locator('.curtain')).toHaveCount(0, { timeout: 15000 })
      await expect(page).toHaveURL(new RegExp('#' + hash + '$'))
      const heading = page.locator(`#${hash} :is(h2, h3)`).first()
      await expect(heading).toBeInViewport()
      await expect(heading).toHaveCSS('opacity', '1')
    }
    expect(errors).toEqual([])
  })

  test('„Notowania” prowadzą do wyszukiwarki z kursami, a nie do układania składu', async ({ page }) => {
    await page.goto('/')
    const link = page.locator('.mast nav a[href="#wykresy"]')
    await link.evaluate((a: HTMLElement) => {
      a.click()
      a.click()
    })
    await expect(page.locator('.curtain')).toHaveCount(1)
    await expect(page.locator('.curtain')).toHaveCount(0, { timeout: 15000 })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('#wykresy .index-search input')).toBeInViewport()
    await expect(page.locator('#wykresy h3').first()).toBeInViewport()
    await expect(page.locator('.mast nav .active')).toHaveText('Notowania')
    // Tabela graczy pod notowaniami to znowu ranking.
    await page.locator('#gracze').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }))
    await expect(page.locator('.mast nav .active')).toHaveText('Ranking')
  })
})

test('nazwa spółki nad notowaniami jest czytelna przy każdej szerokości okna', async ({ page, isMobile }) => {
  test.skip(isMobile, 'szerokości zmienia test na komputerze')
  await page.goto(pokaz + '/#wykresy')
  await page.locator('.stock-results [data-stock="US:META"]').first().click()
  const name = page.locator('.hold-name h4, .hold-name h3').first()
  await expect(name).toHaveText('Meta Platforms')
  for (const width of [360, 390, 768, 820, 901, 1050, 1051, 1100, 1157, 1178, 1300, 1366, 1600]) {
    await page.setViewportSize({ width, height: 800 })
    // Wcześniej przyciski obok ściskały nazwę do zera.
    await expect
      .poll(() => name.evaluate((e) => Math.round(e.getBoundingClientRect().width)), {
        message: 'okno ' + width,
      })
      .toBeGreaterThan(140)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      'okno ' + width,
    ).toBeLessThanOrEqual(width)
  }
})

test('menu mieści się między logo a przyciskami, także z długim nickiem', async ({ page, isMobile }) => {
  test.skip(isMobile, 'na telefonie menu jest rozwijane')
  await page.goto('/#ranking')
  await expect(page.locator('.mast.dark')).toBeVisible()
  await page.evaluate(async () => {
    document.querySelector('.mast .login:not(.extra) span')!.textContent = 'Bardzo_Dlugi_Nick_24znak'
    document.querySelector('.mast .extra')!.firstChild!.textContent = 'Zapisy zamknięte'
    await document.fonts.ready
  })
  for (const width of [901, 967, 968, 1031, 1080, 1210, 1221, 1366]) {
    await page.setViewportSize({ width, height: 768 })
    const free = () =>
      page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        const nav = box('.mast nav')
        return Math.min(nav.left - box('.mast .brand').right, box('.mast-actions').left - nav.right)
      })
    // Zaznaczona pozycja ma nawiasy, które wystają o 9 pikseli.
    await expect.poll(free, { message: 'okno ' + width }).toBeGreaterThan(12)
  }
  await expect(page.locator('.mast nav > *')).toHaveText([
    'Ranking',
    'Notowania',
    'Porównania',
    'Społeczności',
    'Zasady',
  ])
})

test('przy ograniczonym ruchu menu działa jak zwykłe linki', async ({ page }) => {
  await page.goto('/')
  await nav(page, 'Społeczności')
  await expect(page.locator('.curtain')).toHaveCount(0)
  await expect(page).toHaveURL(/#spolecznosci$/)
  await expect(page.locator('#spolecznosci h2').first()).toBeInViewport()
})
