import { expect, test } from './base'
import { exchange, visit } from './cfd.base'
import { fourStocks, join, button, modal } from './kreator'
import { clean } from './start.base'

const PORTFOLIO = 'https://danieloza.vercel.app/'

test('stopka prowadzi do regulaminu, a wstecz wraca na stronę', async ({ page }) => {
  await page.goto('/#zasady')
  await page.locator('footer').getByRole('link', { name: 'Regulamin' }).click()
  await expect(page).toHaveURL(/#regulamin$/)
  const terms = page.locator('main#regulamin')
  await expect(terms.getByRole('heading', { level: 1 })).toHaveText('Regulamin')
  await expect(page.locator('#start')).toBeVisible()
  // Regulamin zaczyna się od góry, a strona główna czeka schowana.
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await expect(page.locator('#zasady')).toBeHidden()
  for (const fact of [
    'nie jest oficjalna strona Bazarka Finansowego',
    'skończyły 18 lat',
    'Nagród nie ma',
    '10 000 $',
    'nie jest rekomendacją',
    'Nie wysyłamy ich na żaden serwer',
    'Kraken',
    'Yahoo Finance',
    'TradingView',
    'YouTube',
    'Vercel',
  ])
    await expect(terms).toContainText(fact)
  // Tylko paragraf o trybie gościa ma prawo mówić o wymyślonych graczach.
  const guest = terms.locator('section').filter({ hasText: 'Z linku z trybem gościa' })
  await guest.evaluate((node) => (node.id = 'o-gosciu'))
  // Data obowiązywania to jedyna data, którą regulamin ma prawo podać.
  await expect(terms.locator('.terms-date')).toHaveText(/^Obowiązuje od \d+ \p{L}+ 20\d\d\.$/u)
  await clean(page, '#o-gosciu, .terms-date')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.goBack()
  await expect(page.locator('#zasady')).toBeInViewport()
})

test('spis treści przewija do paragrafu i nie gubi regulaminu', async ({ page }) => {
  await page.goto('/#regulamin')
  const contents = page.getByRole('navigation', { name: 'Spis treści' })
  const headings = page.locator('main#regulamin').getByRole('heading', { level: 2 })
  const links = contents.getByRole('link')
  await expect(headings.first()).toBeVisible()
  const count = await headings.count()
  expect(count).toBeGreaterThan(7)
  await expect(links).toHaveCount(count)
  await links.last().click()
  await expect(headings.last()).toBeInViewport()
  await expect(headings.last()).toBeFocused()
  await expect(page).toHaveURL(/#regulamin$/)
  // Odświeżenie zostaje na regulaminie.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Regulamin')
})

test('konto, zatwierdzenie składu i warunki CFD odsyłają do regulaminu w nowej karcie', async ({
  page,
  context,
}) => {
  await exchange(context)
  await page.goto('/#panel')
  const link = modal(page).getByRole('link', { name: 'Regulamin' })
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveCSS('text-decoration-line', 'underline')
  const [terms] = await Promise.all([context.waitForEvent('page'), link.click()])
  await expect(terms.getByRole('heading', { level: 1 })).toHaveText('Regulamin')
  await terms.close()
  // Okno konta czeka tam, gdzie było.
  await expect(modal(page)).toBeVisible()

  await page.goto('/?sklad')
  await page.locator('.hero-caption .pill').click()
  await fourStocks(page)
  await button(page, 'Dalej').click()
  await button(page, 'Pomiń').click()
  await button(page, 'Ortis').click()
  await button(page, 'Dalej').click()
  await join(page, 'Discord')
  const vow = modal(page).locator('.vow').getByRole('link', { name: 'regulamin' })
  await expect(vow).toHaveAttribute('target', '_blank')
  await expect(vow).toHaveCSS('text-decoration-line', 'underline')

  await page.goto('/?gra#cfd-gra')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Warunki gry')
  await expect(page.locator('.desk-terms')).toContainText('zapisują się tylko w tej przeglądarce')
  await expect(page.locator('.desk-terms').getByRole('link', { name: 'regulamin' })).toHaveAttribute(
    'href',
    '#regulamin',
  )
  await clean(page)
})

test('znak „powered by DANIELOZA” stoi w stopce, na wykresie i na karcie gracza', async ({
  page,
  context,
}) => {
  await exchange(context)
  await page.goto('/')
  const sign = page.locator('footer').getByRole('link', { name: 'powered by DANIELOZA' })
  await expect(sign).toHaveAttribute('href', PORTFOLIO)

  await visit(page, '/?gra#cfd-gra')
  const mark = page.locator('.desk-view .desk-sign')
  await expect(mark).toBeVisible()
  await expect(mark).toHaveText('powered by DANIELOZA')
  // Znak leży pod świecami i nie łapie kliknięć.
  const middle = (await mark.boundingBox())!
  expect(
    await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)!.className,
      [middle.x + middle.width / 2, middle.y + middle.height / 2],
    ),
  ).toBe('desk-canvas')
})
