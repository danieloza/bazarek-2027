import { test, expect, type Page } from './base'

const opener = (page: Page) => page.getByRole('button', { name: 'Spekulujesz? Obejrzyj film' })
const film = (page: Page) => page.getByRole('dialog', { name: 'Film: Spekulujesz – Bankrutujesz!' })
const asked: string[] = []

test.beforeEach(async ({ page }) => {
  asked.length = 0
  // Testy nie odtwarzają filmu z YouTube, sprawdzają tylko, o co i kiedy strona prosi.
  await page.route(/youtube|ytimg|google/, (route) => {
    asked.push(route.request().url())
    return route.fulfill({ contentType: 'text/html', body: '<body style="background:#123">film</body>' })
  })
  await page.goto('/')
  await expect(opener(page)).toBeVisible()
})

test('film: YouTube dopiero po kliknięciu, zamykanie i powrót fokusu', async ({ page }) => {
  expect(asked).toEqual([])
  const ways = [
    () => page.keyboard.press('Escape'),
    () => page.getByRole('button', { name: 'Zamknij film' }).click(),
    () => page.mouse.click(6, 400),
  ]
  for (const leave of ways) {
    asked.length = 0
    await opener(page).click()
    await expect(film(page)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Zamknij film' })).toBeFocused()
    const frame = film(page).locator('iframe')
    await expect(frame).toHaveAttribute(
      'src',
      /^https:\/\/www\.youtube-nocookie\.com\/embed\/yMjtz8bpIdQ\?autoplay=1/,
    )
    await expect(frame).toHaveAttribute('allow', /autoplay/)
    await expect(frame).toHaveCSS('opacity', '1')
    expect(asked).toHaveLength(1)
    await expect(film(page).getByRole('link')).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=yMjtz8bpIdQ',
    )
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')
    await leave()
    await expect(film(page)).toHaveCount(0)
    // Bez ramki nic nie gra w tle.
    await expect(page.locator('iframe')).toHaveCount(0)
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
    await expect(opener(page)).toBeFocused()
  }
})

test('film: napis, ekran i stopka mieszczą się w każdym oknie', async ({ page }) => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [507, 900],
    [844, 390],
    [768, 1024],
    [1366, 768],
    [2560, 1300],
  ]) {
    await page.setViewportSize({ width, height })
    await opener(page).click()
    const boxes = await film(page)
      .locator('h2, .film-screen, .film-foot, .film-close')
      .evaluateAll((all) => all.map((e) => e.getBoundingClientRect().toJSON()))
    expect(boxes).toHaveLength(4)
    const letters = await film(page)
      .locator('h2 i')
      .evaluateAll((all) => all.map((e) => e.getBoundingClientRect().toJSON()))
    for (const box of [...boxes, ...letters]) {
      expect(box.left, width + '×' + height).toBeGreaterThanOrEqual(0)
      expect(box.top, width + '×' + height).toBeGreaterThanOrEqual(0)
      expect(box.right, width + '×' + height).toBeLessThanOrEqual(width)
      expect(box.bottom, width + '×' + height).toBeLessThanOrEqual(height)
    }
    const [close, title, screen] = await Promise.all(
      ['.film-close', 'h2', '.film-screen'].map(async (s) => (await film(page).locator(s).boundingBox())!),
    )
    const over = (a: typeof close, b: typeof close) =>
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    expect(over(close, title) || over(close, screen), 'przycisk zasłania: ' + width + '×' + height).toBe(
      false,
    )
    expect(screen.width / screen.height).toBeCloseTo(16 / 9, 1)
    await page.keyboard.press('Escape')
    await expect(film(page)).toHaveCount(0)
  }
})

test.describe('z ruchem', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.addInitScript(() => {
      const log: string[] = ((window as any).sounds = [])
      const { play, pause } = HTMLMediaElement.prototype
      HTMLMediaElement.prototype.play = function () {
        log.push('play ' + this.currentSrc.split('/').pop() + (this.loop ? ' w pętli' : ''))
        this.addEventListener('ended', () => log.push('koniec'), { once: true })
        return play.call(this)
      }
      HTMLMediaElement.prototype.pause = function () {
        log.push('pauza')
        return pause.call(this)
      }
    })
    await page.reload()
  })
  const sounds = (page: Page) => page.evaluate(() => (window as any).sounds as string[])
  const logo = (page: Page) => page.locator('.mast .brand')

  test('okno z filmem: krach na płótnie, potem film, na końcu czysto', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize({ width: 844, height: 390 })
    await opener(page).click()
    const lit = () =>
      film(page)
        .locator('canvas')
        .evaluate((c: HTMLCanvasElement) => {
          const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
          let n = 0
          for (let i = 3; i < data.length; i += 64) if (data[i] > 40) n++
          return n
        })
    await expect.poll(lit, { intervals: [60] }).toBeGreaterThan(200)
    await expect(film(page).locator('iframe')).toHaveCSS('opacity', '1')
    await expect.poll(lit, { timeout: 9000 }).toBe(0)
    // Okno stoi równo z ekranem, nic go nie przewinęło.
    expect((await film(page).locator('.film-night').boundingBox())!.y).toBe(0)
    await page.getByRole('button', { name: 'Zamknij film' }).click()
    await expect(film(page)).toHaveCount(0)
    await expect(opener(page)).toBeFocused()
    expect(errors).toEqual([])
  })

  test('głos leci raz na lot loga, podwójny klik go nie powtarza', async ({ page }) => {
    expect(await sounds(page)).toEqual([])
    await logo(page).dblclick()
    await expect(page.locator('.flight')).toHaveCount(1)
    await expect(page.locator('.flight')).toHaveCount(0, { timeout: 15000 })
    await expect.poll(() => sounds(page)).toEqual(['play bajka-zabawa-gra.mp3', 'koniec'])
    await page.waitForTimeout(400)
    expect(await sounds(page)).toHaveLength(2)
    await logo(page).click()
    await expect.poll(() => sounds(page), { timeout: 15000 }).toHaveLength(4)
  })

  test('przerwany lot wycisza głos, także przez otwarcie filmu', async ({ page }) => {
    await logo(page).click()
    await page.waitForTimeout(300)
    await page.keyboard.press('ArrowDown')
    await expect.poll(() => sounds(page)).toEqual(['play bajka-zabawa-gra.mp3', 'pauza'])
    await expect(page.locator('.flight')).toHaveCount(0)
    await logo(page).click()
    await page.waitForTimeout(300)
    await opener(page).click({ force: true })
    await expect.poll(async () => (await sounds(page)).at(-1)).toBe('pauza')
  })
})

test('bez animacji logo jest zwykłym linkiem i nic nie gra', async ({ page }) => {
  await page.evaluate(() => {
    HTMLMediaElement.prototype.play = () => {
      document.title = 'gra'
      return Promise.resolve()
    }
    scrollTo(0, 3000)
  })
  await page.locator('.mast .brand').click()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await expect(page).not.toHaveTitle('gra')
})
