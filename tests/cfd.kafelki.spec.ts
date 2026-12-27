import { expect, test, type Page } from './base'
import { exchange, join, kept, list, mine, moves, quick, ranking, ticket } from './cfd.base'

// Kafelki: ukrywanie, przywracanie, przesuwanie i zlecenie, które wysuwa się przy transakcji.
const layout = (page: Page) => page.getByRole('dialog', { name: 'Układ strony' })
const board = (page: Page) => page.getByRole('group', { name: 'Układanie kafelków' })
const tile = (page: Page, name: string) => board(page).getByRole('group', { name, exact: true })
const open = (page: Page) => page.getByRole('button', { name: 'Układ strony' }).click()
const arrange = async (page: Page) => {
  await open(page)
  await layout(page).getByRole('button', { name: 'Przesuń kafelki' }).click()
  await expect(board(page)).toBeVisible()
}
const done = (page: Page) => board(page).getByRole('button', { name: 'Gotowe' }).click()
const at = async (node: ReturnType<typeof ranking>) => (await node.boundingBox())!
const drag = async (page: Page, name: string, onto: string, x: number, y: number) => {
  const from = await at(tile(page, name)),
    to = await at(tile(page, onto))
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width * x, to.y + to.height * y, { steps: 6 })
  await page.mouse.up()
}

test.beforeEach(async ({ context, page }) => {
  await exchange(context, { pin: false })
  await join(page)
})

test('kafelek ukryjesz i przywrócisz z ikony układu', async ({ page }) => {
  const width = async () => (await at(page.locator('.desk-chart'))).width
  await open(page)
  const flip = (name: string) => layout(page).getByRole('switch', { name }).click()
  for (const name of ['Ranking', 'Ruchy graczy', 'Zlecenie', 'Twoje pozycje']) await flip(name)
  for (const node of [ranking(page), moves(page), ticket(page), mine(page)]) await expect(node).toHaveCount(0)
  await expect(list(page)).toBeVisible()
  await page.reload()
  await expect(list(page)).toBeVisible()
  await expect(ranking(page)).toHaveCount(0)
  const wide = await width()
  // Lista zostaje otwarta, więc od razu można przywrócić kilka.
  await open(page)
  await expect(layout(page).getByRole('switch', { name: 'Ranking' })).toHaveAttribute('aria-checked', 'false')
  await flip('Ranking')
  await flip('Ruchy graczy')
  await expect(ranking(page)).toBeVisible()
  await expect(moves(page)).toBeVisible()
  expect(await width()).toBeLessThanOrEqual(wide)
  await layout(page).getByRole('button', { name: 'Przywróć domyślne' }).click()
  await expect(mine(page)).toBeVisible()
})

test('kafelki przeciągniesz myszką w inne miejsce', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Na telefonie kafelki stoją jeden pod drugim.')
  const chart = page.locator('.desk-chart')
  const before = await at(chart)
  await arrange(page)
  // Ranking na górę prawej kolumny, a pozycje na dół lewej.
  await drag(page, 'Ranking', 'Ruchy graczy', 0.5, 0.2)
  await drag(page, 'Twoje pozycje', 'Instrumenty', 0.5, 0.9)
  await done(page)
  await expect(board(page)).toHaveCount(0)
  const check = async () => {
    const [rank, feed, own, assets, middle] = await Promise.all(
      [ranking(page), moves(page), mine(page), list(page), chart].map(at),
    )
    expect(rank.x).toBeGreaterThan(middle.x + middle.width)
    expect(rank.y + rank.height).toBeLessThan(feed.y)
    expect(own.x).toBeLessThan(middle.x)
    expect(own.y).toBeGreaterThan(assets.y + assets.height)
    // Rząd pod wykresem jest pusty, więc wykres schodzi do samego dołu.
    expect(middle.height).toBeGreaterThan(before.height + 100)
  }
  await check()
  await page.reload()
  await expect(ranking(page)).toBeVisible()
  await check()

  // Puste miejsce czeka na kafelek, a wypełnione oddaje wykresowi szerokość.
  await arrange(page)
  const hole = board(page).locator('[data-void="low"]')
  await expect(hole).toBeVisible()
  const from = await at(tile(page, 'Ruchy graczy')),
    to = await at(hole)
  await page.mouse.move(from.x + 30, from.y + 60)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 })
  await page.mouse.up()
  await done(page)
  expect((await at(moves(page))).y).toBeGreaterThan((await at(chart)).y + (await at(chart)).height)
})

test('kafelki przestawisz też strzałkami, a ukryty wraca z listy na dole', async ({ page, isMobile }) => {
  await arrange(page)
  const step = (name: string, way: string) => tile(page, name).getByRole('button', { name: way }).click()
  await step('Ranking', 'Dalej')
  await step('Zlecenie', 'Ukryj')
  await expect(tile(page, 'Zlecenie')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(board(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Układ strony' })).toBeFocused()
  await expect(ticket(page)).toHaveCount(0)
  const [rank, feed] = [await at(ranking(page)), await at(moves(page))]
  if (isMobile) expect(rank.y).toBeGreaterThan(feed.y)
  else {
    expect(rank.x).toBe(feed.x)
    expect(rank.y).toBeLessThan(feed.y)
  }
  await arrange(page)
  await board(page).getByRole('button', { name: 'Przywróć: Zlecenie' }).click()
  await expect(tile(page, 'Zlecenie')).toBeVisible()
  await board(page).getByRole('button', { name: 'Przywróć domyślne' }).click()
  await done(page)
  const { seats, pile, off } = await kept(page, 'cfd-wyglad')
  expect(seats).toEqual({ left: ['assets'], low: ['mine', 'rank'], right: ['ticket', 'moves'] })
  expect(pile).toEqual(['assets', 'chart', 'ticket', 'mine', 'rank', 'moves'])
  expect(off).toEqual([])
})

test('na telefonie kafelki przeciągniesz palcem w górę i w dół', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Na komputerze kafelki stoją wokół wykresu.')
  await arrange(page)
  // Wszystkie naraz mieszczą się na ekranie, więc nie trzeba przewijać z kafelkiem pod palcem.
  for (const name of ['Instrumenty', 'Wykres', 'Zlecenie', 'Twoje pozycje', 'Ranking', 'Ruchy graczy'])
    await expect(tile(page, name)).toBeInViewport({ ratio: 1 })
  await drag(page, 'Ranking', 'Wykres', 0.5, 0.9)
  await done(page)
  const [rank, chart, order] = await Promise.all(
    [ranking(page), page.locator('.desk-chart'), page.locator('.desk-order')].map(at),
  )
  expect(rank.y).toBeGreaterThan(chart.y + chart.height - 1)
  expect(rank.y).toBeLessThan(order.y)
})

test('każde ustawienie kafelków mieści się w oknie', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Na telefonie stronę się przewija.')
  await page.setViewportSize({ width: 1366, height: 700 })
  const sets = [
    { left: [], low: [], right: ['assets', 'ticket', 'mine', 'rank', 'moves'] },
    { left: ['ticket', 'moves'], low: ['assets', 'rank'], right: ['mine'] },
    { left: ['rank'], low: ['ticket', 'mine'], right: ['moves', 'assets'] },
    { left: [], low: ['moves'], right: [] },
  ]
  for (const plan of ['usual', 'tall', 'flat'])
    for (const pin of [true, false])
      for (const seats of sets) {
        await page.evaluate(
          ([look]) => localStorage.setItem('bazarek.2027.cfd-wyglad', look),
          [JSON.stringify({ seats, pin, plan, pile: seats.right.concat(seats.low, seats.left) })],
        )
        await page.reload()
        await expect(page.locator('.desk-order')).toBeVisible()
        const name = `${plan}, ${pin}, ${JSON.stringify(seats)}`
        await expect
          .poll(
            () =>
              page.evaluate(() => {
                const all = [
                  ...document.querySelectorAll<HTMLElement>(
                    '.desk-assets, .desk-chart, .desk-order, .desk-mine, .desk-rank, .desk-moves',
                  ),
                ]
                const boxes = all.map((node) => node.getBoundingClientRect())
                const out = all.filter((_, i) => {
                  const { top, left, right, bottom, width, height } = boxes[i]
                  return (
                    top < 0 ||
                    left < 0 ||
                    right > innerWidth + 1 ||
                    bottom > innerHeight + 1 ||
                    width < 30 ||
                    height < 30
                  )
                })
                const over = all.filter((_, i) =>
                  boxes.some(
                    (b, j) =>
                      j > i &&
                      Math.min(b.right, boxes[i].right) - Math.max(b.left, boxes[i].left) > 1 &&
                      Math.min(b.bottom, boxes[i].bottom) - Math.max(b.top, boxes[i].top) > 1,
                  ),
                )
                return [all.length, out.map((n) => n.className), over.map((n) => n.className)]
              }),
            name,
          )
          .toEqual([6, [], []])
      }
})

test('zlecenie wysuwa się przy transakcji i chowa po niej', async ({ page }) => {
  const slip = page.getByRole('button', { name: /^Zlecenie/ })
  const buy = ticket(page).getByRole('button', { name: /^Kup ×/ })
  await expect(slip).toHaveAttribute('aria-expanded', 'false')
  await expect(buy).toBeHidden()
  // Zmiana na wykresie wysuwa całe zlecenie z tą samą dźwignią.
  await quick(page).getByRole('button', { name: 'Dźwignia: więcej' }).click()
  await expect(slip).toHaveAttribute('aria-expanded', 'true')
  await expect(ticket(page).getByRole('button', { name: 'Kup ×50 za 1 000 $' })).toBeVisible()
  // Z klawiatury, bo Safari po kliknięciu nie ustawia fokusu na przycisku.
  await buy.press('Enter')
  await expect(mine(page).getByRole('listitem')).toHaveCount(1)
  await expect(slip).toHaveAttribute('aria-expanded', 'false')
  await expect(slip).toBeFocused()
  await expect(buy).toBeHidden()
  // Samo kupno z wykresu niczego nie wysuwa.
  await quick(page).getByRole('button', { name: /^Kup / }).click()
  await expect(mine(page).getByRole('listitem')).toHaveCount(2)
  await expect(slip).toHaveAttribute('aria-expanded', 'false')
  // Otworzysz je też sam, a przypięte zostaje na stałe.
  await slip.click()
  await ticket(page).getByRole('button', { name: 'Przypnij zlecenie' }).click()
  await expect(slip).toHaveCount(0)
  await buy.click()
  await expect(mine(page).getByRole('listitem')).toHaveCount(3)
  await page.reload()
  await expect(buy).toBeVisible()
  await ticket(page).getByRole('button', { name: 'Chowaj zlecenie' }).click()
  await expect(slip).toHaveAttribute('aria-expanded', 'false')
  await expect(buy).toBeHidden()
})
