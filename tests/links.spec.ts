import { expect, test } from './base'

for (const reducedMotion of ['reduce', 'no-preference'] as const)
  for (const id of ['ranking', 'porownania', 'spolecznosci', 'zasady'])
    test(`link do #${id} otwiera sekcję tuż pod paskiem (${reducedMotion})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion })
      await page.goto('/#' + id)
      await expect(page.locator('.mast.dark')).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      const distance = () =>
        page.evaluate((target) => {
          const tape = document.querySelector('.market-tape--gpw')!.getBoundingClientRect()
          return Math.abs(document.getElementById(target)!.getBoundingClientRect().top - tape.bottom)
        }, id)
      await expect.poll(distance).toBeLessThan(2)
    })

test('adres bez sekcji i nieznana sekcja zostawiają intro na górze', async ({ page }) => {
  for (const url of ['/', '/#nie-ma-takiej', '/#start']) {
    await page.goto('about:blank')
    await page.goto(url)
    await expect(page.locator('.hero-caption .pill')).toBeInViewport()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await expect(page.locator('.mast.dark')).toHaveCount(0)
  }
})
