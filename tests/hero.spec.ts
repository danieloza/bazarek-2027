import { expect, test } from './base'
import { CHARTS, place, zones } from '../src/components/ui/charts3d'

const size = (page: import('@playwright/test').Page) =>
  page.locator('.scene').evaluate((c) => [c.clientWidth, c.clientHeight])

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00')))

test('w tle intro widać wykresy 3D', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.track')).toHaveAttribute('data-gl', '', { timeout: 30000 })
  const [w, h] = await size(page)
  const taken = await page.locator('.stage').evaluate(zones)
  const shown = CHARTS.map((_, i) => place(i, 0, 0, w, h, taken)).filter((at) => at.half)
  expect(shown.length).toBeGreaterThanOrEqual(5)
  // Niebo nie ma limonki ani czerni, więc takie piksele w miejscu świec to wykres.
  const { x, y, half } = place(0, 0, 0, w, h, taken)
  const shot = await page.screenshot({
    clip: { x: x - half, y: y - half, width: half * 2, height: half * 2 },
    scale: 'css',
  })
  const lime = await page.evaluate(async (png) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + png
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    let count = 0
    for (let i = 0; i < data.length; i += 4) if (data[i + 1] > 150 && data[i + 2] < data[i + 1] - 60) count++
    return count / (data.length / 4)
  }, shot.toString('base64'))
  expect(lime).toBeGreaterThan(0.04)
})

test('wykresy w tle nie wchodzą na napisy ani przyciski intro', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const track = page.locator('.track')
  // Miejsce w intro, numer hasła i panelu oraz napis, który musi być ominięty.
  for (const [at, slide, end, text] of [
    [0, '0', '0', '.hero-caption p'],
    [0.163, '1', '0', '.hero-caption p'],
    [0.77, '3', '1', '.left-panel p'],
    [1, '3', '2', '.right-panel p'],
  ] as const) {
    await track.evaluate(
      (el, at) =>
        scrollTo({ top: (el.clientHeight - el.children[0].clientHeight) * at, behavior: 'instant' }),
      at,
    )
    await expect(track).toHaveAttribute('data-slide', slide)
    await expect(track).toHaveAttribute('data-end', end)
    await page.waitForTimeout(700)
    const [w, h] = await size(page)
    const taken = await page.locator('.stage').evaluate(zones)
    const middle = await page.locator(text).evaluate((el) => {
      const r = el.getBoundingClientRect(),
        stage = el.closest('.stage')!.getBoundingClientRect()
      return [r.left + r.width / 2 - stage.left, r.top + r.height / 2 - stage.top]
    })
    const near = taken.some(
      ([x0, y0, x1, y1]) =>
        x0 - 30 < middle[0] && middle[0] < x1 + 30 && y0 - 30 < middle[1] && middle[1] < y1 + 30,
    )
    expect(near, 'napis ' + text + ' jest na liście zajętych miejsc').toBe(true)
    let seen = 0,
      moments = 0
    for (let sec = 0; sec < 900; sec += 1.5) {
      moments++
      for (let i = 0; i < CHARTS.length; i++)
        for (const go of [at * 4, at * 5.6]) {
          const { x, y, half } = place(i, sec, go, w, h, taken)
          if (!half) continue
          seen++
          for (const [x0, y0, x1, y1] of taken) {
            const gap = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1))
            if (gap < half) throw Error(`wykres ${i} wchodzi na napis: ${slide}/${end}, ${sec} s`)
          }
        }
    }
    // Omijanie nie może opróżnić tła: średnio widać co najmniej trzy wykresy naraz.
    expect(seen / moments / 2).toBeGreaterThan(3)
  }
})
