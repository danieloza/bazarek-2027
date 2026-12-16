import { expect, test, type Page } from './base'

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
      ['Ranking', 'ranking', 'Ranking'],
    ]) {
      await nav(page, name)
      await expect(page.locator('.curtain')).toHaveCount(1)
      await expect(page.locator('.curtain b')).toHaveText(word.replace(' ', ' '))
      await expect(page.locator('.curtain')).toHaveCount(0, { timeout: 15000 })
      await expect(page).toHaveURL(new RegExp('#' + hash + '$'))
      const heading = page.locator(`#${hash} h2`).first()
      await expect(heading).toBeInViewport()
      await expect(heading).toHaveCSS('opacity', '1')
    }
    expect(errors).toEqual([])
  })

  test('„Spółki” otwierają pod zasłoną układanie składu, a podwójny klik nic nie psuje', async ({ page }) => {
    await page.goto('/')
    await page.evaluate(() => {
      const button = document.querySelector<HTMLButtonElement>('.nav-stocks')!
      button.click()
      button.click()
    })
    await expect(page.locator('.curtain')).toHaveCount(1)
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.locator('.curtain')).toHaveCount(0, { timeout: 15000 })
    await expect(page.locator('.stock-list button').first()).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Zamknij' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})

test('przy ograniczonym ruchu menu działa jak zwykłe linki', async ({ page }) => {
  await page.goto('/')
  await nav(page, 'Społeczności')
  await expect(page.locator('.curtain')).toHaveCount(0)
  await expect(page).toHaveURL(/#spolecznosci$/)
  await expect(page.locator('#spolecznosci h2').first()).toBeInViewport()
})
