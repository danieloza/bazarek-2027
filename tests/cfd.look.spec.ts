import { expect, test, type Page } from './base'
import { chart, choose, DAY, join, kept, mine, quick, ranking, ticket } from './cfd.base'

// Wykres, przyciski na nim i ustawienia wyglądu. Giełda milczy, a testy grają na złocie,
// którego kurs liczy sama strona.
const looks = (page: Page) => page.getByRole('dialog', { name: 'Wygląd' })
const dressing = (page: Page) => page.getByRole('button', { name: 'Wygląd', exact: true })

// Ile punktów wykresu ma dokładnie taki kolor.
const painted = (page: Page, hex: string) =>
  chart(page).evaluate((node, hex) => {
    const { width, height } = node as HTMLCanvasElement
    const { data } = (node as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, height)
    const want = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    let count = 0
    for (let i = 0; i < data.length; i += 4) if (want.every((v, k) => data[i + k] === v)) count++
    return count
  }, hex)

test.beforeEach(async ({ context, page }) => {
  await context.route('https://api.kraken.com/**', (route) => route.abort())
  await context.routeWebSocket(/ws\.kraken\.com/, () => {})
  await context.clock.install({ time: DAY })
  await join(page)
  await choose(page, /^Złoto/)
  await expect(chart(page)).toHaveAccessibleName(/^Wykres: Złoto/)
})

test('na komputerze cała gra mieści się w oknie', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Na telefonie panele stoją jeden pod drugim.')
  for (const [width, height] of [
    [1178, 700],
    [1366, 650],
    [1483, 856],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const all = [
              ...document.querySelectorAll(
                '.desk-top, .desk-assets, .desk-chart, .desk-quick, .desk-mine, .desk-rank, .desk-ticket, .desk-moves',
              ),
            ]
            const outside = all.filter((node) => {
              const box = node.getBoundingClientRect()
              return box.top < 0 || box.left < 0 || box.right > innerWidth || box.bottom > innerHeight
            })
            // Listę instrumentów i zlecenie widać w całości, bez przewijania.
            const cut = [...document.querySelectorAll('.desk-rows, .desk-ticket')].filter(
              (node) => node.scrollHeight > node.clientHeight + 1,
            )
            const tall = document.querySelector('.desk-canvas')!.clientHeight >= 230
            return { panels: all.length, outside: outside.length, cut: cut.length, tall }
          }),
        `${width} na ${height}`,
      )
      .toEqual({ panels: 8, outside: 0, cut: 0, tall: true })
  }
})

test('na telefonie kup i sprzedaj widać bez przewijania', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Na komputerze widać całą grę.')
  await page.evaluate(() => scrollTo(0, 0))
  await expect(quick(page)).toBeInViewport({ ratio: 1 })
  // Przyciski nie zasłaniają świec, najwyżej godziny pod nimi.
  const view = (await chart(page).boundingBox())!,
    buttons = (await quick(page).boundingBox())!
  expect(view.y + view.height - buttons.y).toBeLessThan(24)
})

test('z wykresu kupisz, sprzedasz i zamkniesz pozycję', async ({ page }) => {
  await quick(page).getByRole('button', { name: 'Wkład: więcej' }).click()
  await quick(page).getByRole('button', { name: 'Dźwignia: więcej' }).click()
  // Zlecenie obok pokazuje te same kwoty.
  await expect(ticket(page).getByRole('button', { name: 'Kup ×50 za 1 500 $' })).toBeEnabled()
  await ticket(page).getByRole('group', { name: 'Stop loss' }).getByRole('button', { name: '-50%' }).click()
  await expect(quick(page).getByRole('button', { name: 'Stop loss -50%' })).toBeVisible()

  const buy = quick(page).getByRole('button', { name: /^Kup/ })
  await expect(buy).toHaveAccessibleName(/^Kup [\d\s]+,\d+\s\$: long ×50 za 1\s500\s\$$/)
  await buy.click()
  await expect(mine(page)).toContainText('Long ×50, wkład 1 500 $')
  await quick(page)
    .getByRole('button', { name: /^Sprzedaj/ })
    .click()
  await expect(mine(page)).toContainText('Short ×50, wkład 1 500 $')

  await page.getByRole('button', { name: 'Zamknij pozycję Long ×50, Złoto' }).click()
  await expect(mine(page).getByRole('button', { name: 'Historia (1)' })).toBeVisible()
  await expect(mine(page)).not.toContainText('Long ×50')
  await expect(mine(page)).toContainText('Short ×50, wkład 1 500 $')
})

test('szesnaście pozycji naraz nie zasłania się na wykresie', async ({ page }) => {
  const order = ticket(page)
  await order.getByRole('button', { name: '100', exact: true }).click()
  await order.getByRole('group', { name: 'Stop loss' }).getByRole('button', { name: '-25%' }).click()
  await order.getByRole('group', { name: 'Take profit' }).getByRole('button', { name: '+50%' }).click()
  for (let i = 0; i < 8; i++)
    for (const side of [/^Kup/, /^Sprzedaj/]) await quick(page).getByRole('button', { name: side }).click()
  await expect(mine(page).getByRole('button', { name: 'Otwarte (16)' })).toBeVisible()

  const pins = await page.locator('.desk-pin:visible').evaluateAll((nodes) => {
    const view = document.querySelector('.desk-canvas')!.getBoundingClientRect()
    return nodes
      .map((node) => node.getBoundingClientRect())
      .map((box) => ({ top: box.top - view.top, room: view.bottom - box.bottom, height: box.height }))
      .sort((a, b) => a.top - b.top)
  })
  expect(pins.length).toBeGreaterThan(5)
  pins.forEach((pin, i) => {
    expect(pin.top).toBeGreaterThan(-1)
    expect(pin.room).toBeGreaterThan(0)
    if (i) expect(pin.top - pins[i - 1].top).toBeGreaterThanOrEqual(pin.height)
  })
})

test('wygląd zmienia się od razu i zostaje po odświeżeniu', async ({ page }) => {
  const desk = page.locator('.desk')
  const css = (name: 'backgroundColor' | 'fontSize') => desk.evaluate((e, n) => getComputedStyle(e)[n], name)
  const size = parseFloat(await css('fontSize'))
  await expect.poll(() => painted(page, '#d0ff63')).toBeGreaterThan(50)

  await dressing(page).click()
  await looks(page).getByRole('button', { name: 'Zielony i czerwony' }).click()
  await expect.poll(() => painted(page, '#2fd07f')).toBeGreaterThan(50)
  await expect.poll(() => painted(page, '#d0ff63')).toBe(0)
  await looks(page).getByLabel('Wzrost').fill('#3366ff')
  await expect.poll(() => painted(page, '#3366ff')).toBeGreaterThan(50)
  for (const kind of ['Słupki', 'Linia', 'Obszar']) {
    await looks(page).getByRole('button', { name: kind }).click()
    await expect(looks(page).getByRole('button', { name: kind })).toHaveAttribute('aria-pressed', 'true')
  }
  await looks(page).getByRole('button', { name: 'Granatowe' }).click()
  await looks(page).getByRole('button', { name: 'Duża' }).click()
  await looks(page).getByRole('button', { name: 'Ranking' }).click()

  const changed = async () => {
    await expect.poll(() => css('backgroundColor')).toBe('rgb(15, 24, 48)')
    expect(parseFloat(await css('fontSize'))).toBeGreaterThan(size * 1.1)
    await expect(ranking(page)).toHaveCount(0)
    await expect.poll(() => painted(page, '#d0ff63')).toBe(0)
  }
  await changed()
  await page.keyboard.press('Escape')
  await expect(looks(page)).toHaveCount(0)
  await expect(dressing(page)).toBeFocused()
  await page.reload()
  await changed()

  await dressing(page).click()
  await looks(page).getByRole('button', { name: 'Przywróć domyślne' }).click()
  await expect(ranking(page)).toBeVisible()
  await expect.poll(() => css('backgroundColor')).toBe('rgb(16, 16, 21)')
  await expect.poll(() => painted(page, '#d0ff63')).toBeGreaterThan(50)
  // Kliknięcie obok zamyka panel.
  await page.getByRole('heading', { name: 'CFD demo' }).click()
  await expect(looks(page)).toHaveCount(0)
})

test('wysokość wykresu zmienisz uchwytem, a przyciskiem powiększysz go na całe okno', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Na telefonie wykres zajmuje całą szerokość.')
  const height = async () => (await chart(page).boundingBox())!.height
  const grip = page.getByRole('separator', { name: 'Wysokość wykresu' })
  const before = await height(),
    box = (await grip.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 60, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => Math.round(before - (await height()))).toBe(60)
  await page.reload()
  await expect.poll(async () => Math.round(before - (await height()))).toBe(60)
  await grip.press('ArrowDown')
  await expect.poll(async () => before - (await height())).toBeLessThan(50)

  await page.getByRole('button', { name: 'Powiększ wykres' }).click()
  await expect(mine(page)).toBeHidden()
  await expect(ticket(page)).toBeHidden()
  await expect(quick(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(mine(page)).toBeVisible()
  await expect(ticket(page)).toBeVisible()
})

test('kółko myszy zmienia szerokość świec i nie przewija strony', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Na telefonie szerokość świec zmieniają przyciski.')
  const slot = async () => (await kept(page, 'cfd-wyglad'))?.slot ?? 8.5
  await chart(page).hover()
  await page.mouse.wheel(0, 300)
  await expect.poll(slot).toBeLessThan(8)
  expect(await page.evaluate(() => scrollY)).toBe(0)
  const narrow = await slot()
  await page.getByRole('button', { name: 'Szersze świece' }).click()
  await expect.poll(slot).toBeGreaterThan(narrow)
})

test('żadna wielkość interfejsu nie wychodzi poza ekran', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Szerokości telefonów są na liście.')
  await quick(page).getByRole('button', { name: /^Kup/ }).click()
  for (const size of [0.88, 1, 1.15, 1.3]) {
    await page.evaluate((size) => {
      const key = 'bazarek.27.cfd-wyglad'
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), size }))
    }, size)
    await page.reload()
    await expect(chart(page)).toBeVisible()
    for (const width of [320, 390, 507, 651, 820, 900, 1139, 1140, 1178, 1483, 1920]) {
      await page.setViewportSize({ width, height: 800 })
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const cut = [
                ...document.querySelectorAll(
                  '.desk-top, .desk-status, .desk-find, .desk-chart, .desk-bar, .desk-tools, .desk-board, .desk-axis, .desk-quick, .desk-quick button, .desk-step output, .desk-ticket, .desk-ticket button, .desk-mine, .desk-rank, .desk-moves',
                ),
              ].filter((node) => node.scrollWidth > node.clientWidth + 1)
              return {
                page: document.documentElement.scrollWidth - innerWidth,
                cut: cut.map((node) => node.className || node.textContent),
              }
            }),
          `wielkość ${size}, ekran ${width}`,
        )
        .toEqual({ page: 0, cut: [] })
    }
  }
})
