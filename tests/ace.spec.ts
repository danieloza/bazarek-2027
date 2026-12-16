import { expect, test, type Page } from './base'
import { fourStocks } from './kreator'

const card = (page: Page) => page.locator('.wild-ace')
const turn = (page: Page) => card(page).evaluate((el) => Number(el.dataset.turn))
async function show(page: Page) {
  await page.goto('/')
  await card(page).evaluate((el) => {
    document.documentElement.style.scrollBehavior = 'auto'
    el.scrollIntoView({ block: 'center' })
  })
  await expect(card(page)).toHaveAttribute('data-gl', 'true')
}
// Ile kolorowych pikseli jest w środku karty. Zero oznacza, że nic się nie narysowało.
const painted = (page: Page) =>
  card(page)
    .locator('canvas')
    .evaluate(async (canvas: HTMLCanvasElement) => {
      await new Promise(requestAnimationFrame)
      const image = await createImageBitmap(canvas)
      const probe = document.createElement('canvas').getContext('2d')!
      probe.drawImage(
        image,
        image.width * 0.38,
        image.height * 0.3,
        image.width * 0.24,
        image.height * 0.4,
        0,
        0,
        40,
        40,
      )
      const data = probe.getImageData(0, 0, 40, 40).data
      let lit = 0
      for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 300) lit++
      return lit / 1600
    })

test('przy ograniczonym ruchu karta stoi, ale klik ją odwraca', async ({ page }) => {
  await show(page)
  await expect(card(page)).toHaveAttribute('data-face', '?')
  await page.waitForTimeout(600)
  expect(await turn(page)).toBe(0)
  await card(page).press('Enter')
  await expect(card(page)).toHaveAttribute('data-face', 'Krypto')
  for (const face of ['Kruszce', 'Mieszkania', 'Karty', 'Skórki', 'Penny stocks', '?']) {
    await card(page).press('Enter')
    await expect(card(page)).toHaveAttribute('data-face', face)
  }
})

// Ile ciemnych pikseli jest tam, gdzie sięga ikona, a sam napis już nie.
// Liczone ze zrzutu, bo płótno WebGL po narysowaniu klatki czyta się jako puste.
async function engraved(page: Page) {
  const shot = (await card(page).screenshot()).toString('base64')
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob())
    const probe = document.createElement('canvas').getContext('2d')!
    const [w, h] = [image.width, image.height]
    probe.drawImage(image, w * 0.3, h * 0.2, w * 0.4, h * 0.06, 0, 0, 60, 12)
    const pixels = probe.getImageData(0, 0, 60, 12).data
    let dark = 0
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] + pixels[i + 1] + pixels[i + 2] < 190) dark++
    return dark / 720
  }, shot)
}

test('każdy typ dzikiej karty ma wygrawerowaną ikonę', async ({ page }) => {
  await show(page)
  for (const face of ['Krypto', 'Kruszce', 'Mieszkania', 'Karty', 'Skórki', 'Penny stocks']) {
    await card(page).press('Enter')
    await expect(card(page)).toHaveAttribute('data-face', face)
    await expect.poll(() => engraved(page), { message: face }).toBeGreaterThan(0.1)
  }
})

test('wybrana dzika karta jest na karcie, a zatwierdzona już się nie zmienia', async ({ page }) => {
  const draft = {
    picks: [],
    wild: 'Ethereum (ETH)',
    wildId: 'crypto:ETH',
    category: 'Krypto',
    nick: '',
    team: '',
    reason: '',
    accepted: false,
  }
  await page.addInitScript((d) => localStorage.setItem('bazarek.27.draft', JSON.stringify(d)), draft)
  await show(page)
  await expect(card(page)).toHaveAttribute('data-face', 'Twoja karta')
  await card(page).press('Enter')
  await expect(card(page)).toHaveAttribute('data-face', 'Krypto')

  const stock = (symbol: string, country: string) => ({ symbol, name: symbol, country, market: 'X' })
  const entry = {
    ...draft,
    picks: [stock('CDR', 'PL'), stock('XTB', 'PL'), stock('NVDA', 'US'), stock('AAPL', 'US')],
    nick: 'Gracz_Kick',
    provider: 'Kick',
    // Literówka z poprzedniej wersji, w zapisanych składach zamieniana na Lewus.
    team: 'Lewu',
    lockedAt: '2026-12-13T12:00:00.000Z',
  }
  // Skład widać tylko zalogowanemu właścicielowi.
  await page.evaluate((e) => {
    localStorage.setItem('bazarek.27.entry', JSON.stringify(e))
    localStorage.setItem('bazarek.27.provider', JSON.stringify('Kick'))
  }, entry)
  await show(page)
  for (let i = 0; i < 3; i++) {
    await expect(card(page)).toHaveAttribute('data-face', 'Twoja karta')
    await card(page).press('Enter')
  }
  await page.locator('.wild-promo .pill').click()
  await expect(page.getByRole('dialog')).toContainText('Lewus')
})

test.describe('z ruchem', () => {
  test.use({ reducedMotion: 'no-preference' } as object)
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'no-preference' }))

  test('karta wlatuje, daje się obrócić i nie przewija przy tym strony', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await show(page)
    await expect.poll(() => painted(page), { timeout: 9000 }).toBeGreaterThan(0.3)
    const box = (await card(page).boundingBox())!
    const y = box.y + box.height / 2
    const scroll = await page.evaluate(() => scrollY)
    await page.mouse.move(box.x + 12, y)
    await expect(card(page)).toHaveAttribute('data-rest', '', { timeout: 20000 })
    const before = await turn(page)
    await page.mouse.down()
    await page.mouse.move(box.x + 12 + box.width, y, { steps: 12 })
    await expect(card(page)).toHaveAttribute('data-held', '')
    await page.waitForTimeout(250)
    await page.mouse.up()
    // Przesunięcie o szerokość karty to pół obrotu, więc leży tyłem i sama nie wraca.
    await expect.poll(() => turn(page)).toBe(before + 1)
    await page.waitForTimeout(700)
    expect(await turn(page)).toBe(before + 1)
    expect(await page.evaluate(() => scrollY)).toBe(scroll)
    expect(errors).toEqual([])
  })

  test('karta co kilka sekund obraca się sama', async ({ page }) => {
    await show(page)
    await page.mouse.move(2, 2)
    await expect(card(page)).toHaveAttribute('data-face', 'Krypto', { timeout: 20000 })
  })
})

test('bez WebGL zostaje płaska karta', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      ...rest: unknown[]
    ) {
      return kind === 'webgl2' ? null : (real as Function).call(this, kind, ...rest)
    } as typeof real
  })
  await page.goto('/')
  await card(page).scrollIntoViewIfNeeded()
  await expect(page.locator('.ace-flat strong')).toBeVisible()
  await expect(card(page)).not.toHaveAttribute('data-gl', 'true')
})

test('dziesięć teamów ma zdjęcie, a nazwa to Lewus', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  const dialog = page.getByRole('dialog')
  await fourStocks(page)
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click()
  await dialog.getByRole('button', { name: '3 Team', exact: true }).click()
  const photos = dialog.locator('.team-card img')
  await expect(photos).toHaveCount(10)
  await expect
    .poll(() =>
      photos.evaluateAll((all) => all.filter((i) => (i as HTMLImageElement).naturalWidth > 600).length),
    )
    .toBe(10)
  for (const name of [
    'Patiro',
    'Kubon',
    'Xntentacion',
    'Lewus',
    'Nitro',
    'Ortis',
    'Franio',
    'Delord',
    'Karol Kowalczyk',
  ])
    await expect(
      dialog.getByRole('button', { name: 'Karta: Team ' + name, includeHidden: true }).locator('img'),
    ).toHaveCount(1)
  await expect(page.locator('body')).not.toContainText(/Lewu(?!s)/)
})
