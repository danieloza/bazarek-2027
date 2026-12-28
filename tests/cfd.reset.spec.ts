import { expect, test, type Page } from './base'
import { chart, choose, exchange, join, kept, list } from './cfd.base'

// „Zresetuj wykres”: jedno kliknięcie wyplątuje z przesunięć, powiększeń i narzędzi, a niczego nie kasuje.
const reset = (page: Page) => page.getByRole('button', { name: 'Zresetuj wykres' })
const axis = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Skala wykresu' }).getByRole('button', { name, exact: true })
const newest = (page: Page) => page.getByRole('button', { name: 'Do najnowszych świec' })
const drawing = (page: Page, isMobile: boolean) =>
  isMobile ? page.getByRole('button', { name: 'Rysowanie' }).click() : Promise.resolve()
// Obraz wykresu co do piksela. Zegar stoi, więc zmienia go tylko gracz.
const picture = (page: Page, i = 0) =>
  chart(page)
    .nth(i)
    .evaluate((node) => (node as HTMLCanvasElement).toDataURL())
// Obraz, który już stoi. Zaraz po wejściu kurs jeszcze dojeżdża na miejsce, a taki wzorzec nigdy by nie wrócił.
async function settled(page: Page) {
  let last = ''
  await expect
    .poll(
      async () => {
        const now = await picture(page),
          same = now === last
        last = now
        return same
      },
      { intervals: [400], timeout: 10_000 },
    )
    .toBe(true)
  return last
}
// Przeciągnięcie palcem albo myszą, w częściach szerokości i wysokości wykresu.
async function drag(page: Page, from: [number, number], to: [number, number], i = 0) {
  const box = (await chart(page).nth(i).boundingBox())!,
    at = ([x, y]: [number, number]) => [box.x + box.width * x, box.y + box.height * y] as const
  await page.mouse.move(...at(from))
  await page.mouse.down()
  await page.mouse.move(...at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]))
  await page.mouse.move(...at(to))
  await page.mouse.up()
  // Kursor nad wykresem rysuje krzyżyk, więc na czas porównania odjeżdża.
  await page.mouse.move(1, 1)
}

test('zaplątany wykres wraca jednym kliknięciem do tego, co było na początku', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context, { still: true })
  await join(page)
  await choose(page, /^Złoto/)
  await expect(chart(page)).toHaveAccessibleName(/^Wykres: Złoto/)
  await expect(axis(page, 'Skala automatyczna')).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.move(1, 1)
  const before = await settled(page)

  for (let i = 0; i < 4; i++) await axis(page, 'Szersze świece').click()
  await axis(page, 'Skala logarytmiczna').click()
  await drag(page, [0.3, 0.7], [0.8, 0.75])
  await expect(newest(page)).toBeVisible()
  // Skala cen złapana i rozciągnięta.
  await drag(page, [0.97, 0.3], [0.97, 0.6])
  await expect(axis(page, 'Skala automatyczna')).toHaveAttribute('aria-pressed', 'false')
  await drawing(page, isMobile)
  await page.getByRole('button', { name: 'Linijka' }).click()
  await expect(page.locator('.desk-view')).toHaveClass(/busy/)
  expect(await picture(page)).not.toBe(before)

  await reset(page).click()
  await expect(axis(page, 'Skala automatyczna')).toHaveAttribute('aria-pressed', 'true')
  await expect(axis(page, 'Skala logarytmiczna')).toHaveAttribute('aria-pressed', 'false')
  await expect(newest(page)).toHaveCount(0)
  await expect(page.locator('.desk-view')).not.toHaveClass(/busy/)
  await page.mouse.move(1, 1)
  await expect.poll(async () => (await picture(page)) === before).toBe(true)
  // Czysty wykres o nic już nie pyta.
  await expect(page.getByRole('button', { name: 'Usuń je' })).toHaveCount(0)
  const look = await kept(page, 'cfd-wyglad')
  expect(look).toMatchObject({ slot: 8.5, scale: 'linear' })
  expect(look.cells[0]).toEqual({ asset: 'HLGOLD', step: '60000' })
})

test('reset tuż po kółku myszy też wraca do zwykłego powiększenia', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'Telefon nie ma kółka.')
  await exchange(context, { still: true })
  await join(page)
  await expect(chart(page)).toBeVisible()
  await page.mouse.move(1, 1)
  const before = await settled(page)
  const box = (await chart(page).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.8)
  await page.mouse.wheel(0, -900)
  // Powiększenie zapisuje się z opóźnieniem i nie może wrócić już po resecie.
  await reset(page).click()
  await page.mouse.move(1, 1)
  await page.waitForTimeout(400)
  expect(await picture(page)).toBe(before)
  expect((await kept(page, 'cfd-wyglad'))?.slot ?? 8.5).toBe(8.5)
})

test('reset zostawia rysunki i wskaźniki, a usuwa je dopiero na prośbę i da się to cofnąć', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context, { still: true })
  await join(page)
  await expect(chart(page)).toBeVisible()
  await drawing(page, isMobile)
  await page.getByRole('button', { name: 'Linie', exact: true }).click()
  await page.getByRole('dialog', { name: 'Linie' }).getByRole('button', { name: 'Linia pozioma' }).click()
  const box = (await chart(page).boundingBox())!
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.6)
  const shapes = async () => ((await kept(page, 'cfd-rysunki.BTC')) ?? []).length
  await expect.poll(shapes).toBe(1)
  await page.getByRole('button', { name: 'Wskaźniki, strategie i szablony' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /RSI/ }).first().click()
  await page.keyboard.press('Escape')
  const studies = async () => (await kept(page, 'cfd-wyglad')).studies.length
  await expect.poll(studies).toBe(1)

  await reset(page).click()
  const left = page.getByRole('status').filter({ hasText: 'Na wykresie zostały rysunki i wskaźniki.' })
  await expect(left).toBeVisible()
  expect([await shapes(), await studies()]).toEqual([1, 1])
  await page.getByRole('button', { name: 'Usuń je' }).click()
  await expect.poll(shapes).toBe(0)
  expect(await studies()).toBe(0)
  await page.getByRole('button', { name: 'Cofnij', exact: true }).click()
  await expect.poll(shapes).toBe(1)
  expect(await studies()).toBe(1)
  // Pasek znika sam i nie zasłania wykresu.
  await reset(page).click()
  await expect(left).toBeVisible()
  await expect(left).toHaveCount(0, { timeout: 11_000 })
})

test('przy kilku wykresach reset przesuwa tylko ten wybrany', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'Na telefonie cztery wykresy są za małe do przeciągania.')
  await exchange(context, { still: true })
  await join(page)
  await page.getByRole('button', { name: 'Liczba wykresów' }).click()
  await page.getByRole('button', { name: 'Dwa wykresy obok siebie' }).click()
  await expect(chart(page)).toHaveCount(2)
  await drag(page, [0.3, 0.7], [0.8, 0.7], 1)
  await drag(page, [0.3, 0.7], [0.8, 0.7], 0)
  await expect(newest(page)).toHaveCount(2)
  await reset(page).click()
  await expect(newest(page)).toHaveCount(1)
  await list(page)
    .getByRole('button', { name: /^Bitcoin/ })
    .click()
  await expect(newest(page)).toHaveCount(1)
})

test('wykres wraca płynnie, a złapany w drodze od razu słucha gracza', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'no-preference' })
  const page = await context.newPage()
  await exchange(context, { still: true })
  await join(page)
  await expect(chart(page)).toBeVisible()
  // Po wejściu do gry wykres rysuje się od lewej, a tam, gdzie go jeszcze nie ma, nie da się go złapać.
  await expect(page.locator('#cfd-gra')).not.toHaveClass(/landing/)
  await page.mouse.move(1, 1)
  const before = await settled(page)
  await drag(page, [0.2, 0.7], [0.8, 0.7])
  const far = await picture(page)
  expect(far === before, 'przeciągnięcie przesuwa wykres').toBe(false)
  // Klatki w drodze: żadna nie jest ani początkiem, ani końcem. Czas strony płynie przy tym dziesięć razy wolniej,
  // bo zajęty komputer potrafi przeskoczyć półsekundową drogę jedną klatką.
  const between = await reset(page).evaluate(
    async (button, ends) => {
      const canvas = document.querySelector<HTMLCanvasElement>('.desk-canvas')!,
        shots = new Set<string>(),
        now = performance.now.bind(performance),
        frame = requestAnimationFrame,
        began = now(),
        slow = (t: number) => began + (t - began) / 10
      performance.now = () => slow(now())
      window.requestAnimationFrame = (run) => frame((t) => run(slow(t)))
      ;(button as HTMLElement).click()
      while (shots.size < 3 && now() < began + 5000) {
        await new Promise<number>((done) => frame(done))
        const shot = canvas.toDataURL()
        if (!ends.includes(shot)) shots.add(shot)
      }
      performance.now = now
      window.requestAnimationFrame = frame
      return shots.size
    },
    [far, before],
  )
  expect(between).toBe(3)
  await expect.poll(async () => (await picture(page)) === before).toBe(true)

  await drag(page, [0.2, 0.7], [0.8, 0.7])
  await reset(page).click()
  await drag(page, [0.2, 0.7], [0.7, 0.7])
  await page.waitForTimeout(700)
  await expect(newest(page)).toBeVisible()
  await context.close()
})
