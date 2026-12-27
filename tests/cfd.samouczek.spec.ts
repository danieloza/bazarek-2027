import { expect, test, type Page } from './base'
import { createAccount, DAY, exchange, join, kept, title, visit } from './cfd.base'

const tour = (page: Page) => page.getByRole('dialog', { name: 'Samouczek' })
const next = (page: Page) => tour(page).getByRole('button', { name: 'Dalej' })
const heading = (page: Page) => tour(page).getByRole('heading')
const wide = (page: Page) => page.viewportSize()!.width >= 1140
// Świeca doskoczyła, a dymek już stoi.
const settled = (page: Page) =>
  page.evaluate(async () => {
    const box = () =>
      ['.tour-hole', '.tour-bubble', '.tour-candle']
        .map((name) => document.querySelector(name)!.getBoundingClientRect())
        .map(({ x, y, width, height }) => [x, y, width, height].map(Math.round).join())
        .join(' ')
    let last = '',
      same = 0
    while (same < 6) {
      await new Promise((done) => requestAnimationFrame(done))
      const now = box()
      same = now === last ? same + 1 : 0
      last = now
    }
  })

test('po przyjęciu warunków świeca oprowadza po grze, a potem się nie narzuca', async ({ page, context }) => {
  await exchange(context, { tour: true, pin: false })
  await join(page)
  await expect(heading(page)).toHaveText('Siema, tu Świeca!')
  await expect(next(page)).toBeFocused()
  const seen: string[] = []
  for (let i = 1; ; i++) {
    await expect(tour(page)).toContainText(`Krok ${i} z 9`)
    await settled(page)
    seen.push(await heading(page).innerText())
    const [lit, bubble, screen] = await page.evaluate(() => [
      ...['.tour-hole', '.tour-bubble'].map((name) => {
        const { left, top, right, bottom } = document.querySelector(name)!.getBoundingClientRect()
        return { left, top, right, bottom }
      }),
      { left: 0, top: 0, right: innerWidth, bottom: innerHeight },
    ])
    // Dymek i podświetlenie są w całości na ekranie.
    for (const box of [lit, bubble]) {
      expect(box.left, seen.at(-1)).toBeGreaterThanOrEqual(-1)
      expect(box.top, seen.at(-1)).toBeGreaterThanOrEqual(-1)
      expect(box.right, seen.at(-1)).toBeLessThanOrEqual(screen.right + 1)
      expect(box.bottom, seen.at(-1)).toBeLessThanOrEqual(screen.bottom + 1)
    }
    expect(lit.right - lit.left).toBeGreaterThan(20)
    // Dymek nie zasłania tego, o czym mówi. Wykres jest tak duży, że świeca stoi na nim.
    const apart =
      bubble.left >= lit.right ||
      bubble.right <= lit.left ||
      bubble.top >= lit.bottom ||
      bubble.bottom <= lit.top
    if (i > 1 && wide(page)) expect(apart, seen.at(-1)).toBe(true)
    // Przy dźwigni zlecenie wysuwa się samo i potem samo się chowa.
    await expect(page.locator('.desk-order.folded')).toHaveCount(i === 5 ? 0 : 1)
    if (!(await next(page).count())) break
    await next(page).click()
  }
  expect(new Set(seen).size).toBe(9)
  await expect(tour(page).getByRole('button', { name: 'Gram!' })).toBeFocused()
  await tour(page).getByRole('button', { name: 'Gram!' }).click()
  await expect(tour(page)).toHaveCount(0)
  expect(await kept(page, 'cfd-samouczek')).toBe('koniec')
  await page.reload()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(tour(page)).toHaveCount(0)
})

test('samouczek da się wyłączyć od razu, a w menu gry czeka na później', async ({ page, context }) => {
  await exchange(context, { tour: true })
  await join(page)
  await tour(page).getByRole('button', { name: 'Wyłącz samouczek' }).click()
  await expect(tour(page)).toHaveCount(0)
  // Gra działa od razu.
  await page
    .getByRole('group', { name: 'Kup albo sprzedaj na wykresie' })
    .getByRole('button', { name: /^Kup/ })
    .click()
  await expect(page.locator('.desk-mine').getByRole('listitem')).toHaveCount(1)
  await page.reload()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(tour(page)).toHaveCount(0)
  if (!wide(page)) await page.locator('.desk-menu').click()
  await page
    .getByRole('navigation', { name: 'Menu gry' })
    .last()
    .getByRole('button', { name: 'Samouczek' })
    .click()
  await expect(heading(page)).toHaveText('Siema, tu Świeca!')
  await page.keyboard.press('Escape')
  await expect(tour(page)).toHaveCount(0)
})

test('po samouczku chodzi się też strzałkami, a przerwany czeka w tym samym miejscu', async ({
  page,
  context,
}) => {
  await exchange(context, { tour: true })
  await join(page)
  await expect(tour(page)).toContainText('Krok 1 z 9')
  await expect(tour(page).getByRole('button', { name: 'Wstecz' })).toHaveCount(0)
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await expect(tour(page)).toContainText('Krok 4 z 9')
  await page.keyboard.press('ArrowLeft')
  await expect(tour(page)).toContainText('Krok 3 z 9')
  await page.reload()
  await expect(tour(page)).toContainText('Krok 3 z 9')
  await tour(page).getByRole('button', { name: 'Wstecz' }).click()
  await expect(tour(page)).toContainText('Krok 2 z 9')
})

test('samouczek mówi tylko o tym, co widać, i ostrzega przed grą na zysku', async ({ page, context }) => {
  await context.addInitScript(() =>
    localStorage.setItem('bazarek.2027.cfd-wyglad', JSON.stringify({ off: ['rank', 'moves', 'ticket'] })),
  )
  await exchange(context, { tour: true })
  await join(page)
  await expect(tour(page)).toContainText('Krok 1 z 7')
  const said: string[] = []
  while (await next(page).count()) {
    said.push(await tour(page).innerText())
    await next(page).click()
  }
  const all = said.join(' ')
  expect(all).toContain('margin call zamknie cały rachunek')
  expect(all).not.toContain('ranking')
})

test('kto już gra, tego samouczek nie zaczepia', async ({ page, context }) => {
  await exchange(context, { tour: true })
  await visit(page, '/#cfd-gra', { since: DAY - 864e5 })
  await expect(title(page)).toHaveText('Gra CFD')
  await page.waitForTimeout(700)
  await expect(tour(page)).toHaveCount(0)
})

test('świeca skacze między panelami, a dymek wyskakuje dopiero, gdy doleci', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await exchange(context, { tour: true })
  await page.goto('/#cfd-gra')
  await createAccount(page)
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(next(page)).toBeVisible({ timeout: 12_000 })
  await settled(page)
  const at = () => page.evaluate(() => document.querySelector('.tour-candle')!.getBoundingClientRect().x)
  const from = await at()
  await page.evaluate(() => {
    const xs = ((window as unknown as { xs: number[] }).xs = [] as number[])
    const watch = () => {
      const node = document.querySelector('.tour-candle')
      if (!node) return
      xs.push(Math.round(node.getBoundingClientRect().x))
      requestAnimationFrame(watch)
    }
    watch()
  })
  await next(page).click()
  await settled(page)
  const to = await at(),
    xs = await page.evaluate(() => (window as unknown as { xs: number[] }).xs)
  if (Math.abs(to - from) > 80)
    expect(
      xs.filter((x) => Math.min(from, to) + 20 < x && x < Math.max(from, to) - 20).length,
    ).toBeGreaterThan(2)
})
