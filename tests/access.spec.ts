import { expect, pokaz, test, type Locator, type Page } from './base'
import { cash, empty } from '../src/model'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

async function panel(page: Page) {
  const entry = {
    ...empty,
    nick: 'Gracz_Discord',
    provider: 'Discord',
    team: 'Patiro',
    accepted: true,
    lockedAt: '2026-12-19T13:00:00Z',
    picks: [cash(true), cash(true), cash(false), cash(false)],
  }
  await page.addInitScript((saved) => {
    localStorage.setItem('bazarek.2027.provider', JSON.stringify(saved.provider))
    localStorage.setItem('bazarek.2027.entry', JSON.stringify(saved))
  }, entry)
  await page.clock.setFixedTime(new Date('2026-12-25T13:00:00Z'))
  await page.goto('/?etap=final#panel')
  await expect(page.locator('.me-exit')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

test('320 px: odstęp od 2.0, nick, dostęp do wylogowania', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await panel(page)
  const bounds = await page.locator('.mast').evaluate((el) => {
    const rect = (selector: string) => el.querySelector(selector)!.getBoundingClientRect()
    return {
      gap: rect('.login').left - rect('.brand sup').right,
      right: rect('.hamburger').right,
      text: rect('.login span').width,
      overflow: document.documentElement.scrollWidth - innerWidth,
    }
  })
  expect(bounds.gap).toBeGreaterThanOrEqual(10)
  expect(bounds.right).toBeLessThanOrEqual(320)
  expect(bounds.text).toBeGreaterThanOrEqual(50)
  expect(bounds.overflow).toBe(0)
  await page.locator('.hamburger').click()
  await page.locator('.mast nav').getByRole('button', { name: 'Wyloguj się' }).click()
  await expect(page.locator('.mast .login').first()).toContainText('Zaloguj się')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bazarek.2027.entry')!).nick)).toBe(
    'Gracz_Discord',
  )
})

// Część silników nie ukrywa tyłu odwróconego elementu, więc druga strona musi zniknąć naprawdę.
test('karta gracza i kafelek indeksów pokazują tylko jedną stronę', async ({ page }) => {
  await panel(page)
  const front = page.locator('.me-front')
  const back = page.locator('.me-back')
  await expect(front).toBeVisible()
  await expect(back).toBeHidden()
  await page.getByRole('button', { name: 'Dane konta' }).click()
  await expect(back.getByRole('button', { name: 'Wyloguj', exact: true })).toBeVisible()
  await expect(front).toBeHidden()
  await page.getByRole('button', { name: 'Pokaż kartę' }).click()
  await expect(front).toBeVisible()
  await expect(back).toBeHidden()

  await page.goto('/#ranking')
  const tile = page.locator('.gauge')
  await expect(tile.locator('.gauge-front')).toBeVisible()
  await expect(tile.locator('.gauge-back')).toBeHidden()
  await tile.locator('.gauge-front').click()
  await expect(tile.getByRole('combobox')).toBeVisible()
  await expect(tile.locator('.gauge-front')).toBeHidden()
  await tile.getByRole('button', { name: 'Wróć do wyniku' }).click()
  await expect(tile.locator('.gauge-front')).toBeFocused()
  await expect(tile.locator('.gauge-back')).toBeHidden()
})

function contrast(a: string, b: string) {
  function light(rgb: string) {
    const c = rgb
      .match(/\d+/g)!
      .slice(0, 3)
      .map((v) => Number(v) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.05 + 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  }
  return Math.max(light(a), light(b)) / Math.min(light(a), light(b))
}

async function ring(control: Locator, background = 'rgb(16, 16, 21)') {
  await expect(control).toBeFocused()
  const style = await control.evaluate((el) => {
    const s = getComputedStyle(el)
    return { width: parseFloat(s.outlineWidth), color: s.outlineColor, ink: s.color, bg: s.backgroundColor }
  })
  expect(style.width).toBeGreaterThanOrEqual(2)
  expect(contrast(style.color, background)).toBeGreaterThanOrEqual(3)
  expect(contrast(style.ink, style.bg === 'rgba(0, 0, 0, 0)' ? background : style.bg)).toBeGreaterThanOrEqual(
    4.5,
  )
}

test('fokus klawiatury odcina się od tła panelu, karty i roku', async ({ page }) => {
  await panel(page)
  await page.keyboard.press('Tab')
  const share = page.locator('.me-share')
  await share.focus()
  await ring(share)
  await page.keyboard.press('Enter')
  const choice = page.locator('.share-form button').first()
  await expect(choice).toBeVisible()
  await choice.focus()
  await ring(choice, 'rgb(230, 226, 241)')
  await page.keyboard.press('Escape')
  await ring(share)
  const year = page.locator('.me-year')
  await year.focus()
  await ring(year)
  await page.keyboard.press('Enter')
  const close = page.locator('.year header button').last()
  await expect(close).toBeVisible()
  await close.focus()
  await ring(close)
  await page.keyboard.press('Escape')
  await ring(year)
})

test.describe('z ruchem', () => {
  test.use({ reducedMotion: 'no-preference' })
  test('kliknięcie logo uruchamia głos raz', async ({ page }) => {
    await page.addInitScript(() => {
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        const promise = play.call(this)
        if (this.src.endsWith('/bajka-zabawa-gra.mp3')) {
          const d = document.documentElement.dataset
          d.voiceCalls = String(Number(d.voiceCalls || 0) + 1)
          promise.then(
            () => (d.voice = 'ok'),
            (e) => (d.voice = e.name),
          )
        }
        return promise
      }
    })
    await page.goto('/#zasady')
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(2000)
    await page.locator('.mast .brand').click()
    await expect(page.locator('html')).toHaveAttribute('data-voice', 'ok')
    await expect(page.locator('html')).toHaveAttribute('data-voice-calls', '1')
  })
})
