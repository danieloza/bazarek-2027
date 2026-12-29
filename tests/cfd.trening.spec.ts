import { expect, test } from './base'
import { chart, exchange, kept, mine, SAVE, ticket, title, visit } from './cfd.base'
import { anyStart, createDrill, LEAD, LEAST_LEFT, LENGTH, spanOf, startOn } from '../src/cfd/drill'
import { assetOf, type Candle } from '../src/cfd/market'

const HOUR = 36e5
const from = Date.parse('2026-11-02T00:00:00+01:00')
// Płaska historia co godzinę. Test zmienia tylko świece, o które mu chodzi.
const flat = (count: number, own: Record<number, Partial<Candle>> = {}): Candle[] =>
  Array.from({ length: count }, (_, i) => ({ t: from + i * HOUR, o: 100, h: 100, l: 100, c: 100, ...own[i] }))
const btc = assetOf('BTC')
const order = { asset: 'BTC', long: true, stake: 1000, lever: 10 }

test('trening zaczyna się tylko tam, gdzie jest dość świec przed nim i po nim', () => {
  expect(spanOf(flat(LEAD + LEAST_LEFT - 1))).toBeUndefined()
  const tape = flat(500)
  expect([anyStart(tape, () => 0), anyStart(tape, () => 0.999999)]).toEqual([LEAD, 500 - LEAST_LEFT])
  // 120 godzin to 5 dni, więc 9 listopada zaczyna się 168. świecą, a za wczesny i za późny dzień się przycina.
  expect(startOn(tape, '2026-11-09')).toBe(168)
  expect(startOn(tape, '2026-11-02')).toBe(LEAD)
  expect(startOn(tape, '2027-01-01')).toBe(500 - LEAST_LEFT)
})

test('wykres nie pokazuje przyszłości, a trening kończy się po 150 świecach', () => {
  const tape = flat(500),
    drill = createDrill(btc, HOUR, tape, 200)
  expect(drill.view().list).toHaveLength(200)
  drill.next()
  expect(drill.view().list).toEqual(tape.slice(0, 201))
  for (let i = 0; i < 400; i++) drill.next()
  const { over, done, total, list } = drill.view()
  expect({ over, done, total, count: list.length }).toEqual({
    ...{ over: true, done: LENGTH, total: LENGTH, count: 200 + LENGTH },
  })
})

test('take profit działa po swoim poziomie, a przeskoczony stop loss po cenie otwarcia', () => {
  const up = createDrill(btc, HOUR, flat(300, { 201: { o: 100, h: 112, l: 100, c: 108 } }), 200)
  up.open({ ...order, tp: 0.5 })
  up.next()
  expect(up.view().account.open).toHaveLength(1)
  up.next()
  expect(up.view().account.closed[0]).toMatchObject({ why: 'tp', pnl: 500 })
  expect(up.view().said).toMatchObject({ tone: 'plus', text: 'Take profit: +500,00\u00a0$.' })
  // Strata miała się skończyć na 20%, ale świeca otworzyła się 5% niżej, więc przy dźwigni ×10 jest połowa.
  const down = createDrill(btc, HOUR, flat(300, { 200: { o: 95, h: 95, l: 94, c: 95 } }), 200)
  down.open({ ...order, sl: -0.2 })
  down.next()
  const [trade] = down.view().account.closed
  expect(trade.why).toBe('sl')
  expect(trade.pnl).toBeCloseTo(-505.7, 0)
})

test('zlecenie, noc, część pozycji i wyzerowanie liczą się jak w grze', () => {
  const drill = createDrill(btc, HOUR, flat(400, { 203: { l: 90 }, 330: { l: 1, c: 50 } }), 200)
  drill.place(order, 95)
  for (let i = 0; i < 5; i++) drill.next()
  expect(drill.view().account.open[0]).toMatchObject({ entry: 95, stake: 1000 })
  const [{ id }] = drill.view().account.open
  drill.close(id, 0.25)
  expect(drill.view().account.open[0].stake).toBe(750)
  for (let i = 0; i < 30; i++) drill.next()
  // Doba to jedna noc po 0,05% kwoty, którą obraca pozycja.
  expect(drill.view().account.open[0].paid! % 0.005).toBeCloseTo(0)
  expect(drill.view().account.open[0].paid).toBeGreaterThan(0)

  const all = createDrill(btc, HOUR, flat(400, { 201: { l: 80, c: 80 } }), 200)
  all.open({ ...order, stake: 10_000 })
  all.next()
  all.next()
  expect(all.view()).toMatchObject({ over: true, value: 0, result: -100 })
  // Po końcu nic już nie rusza rachunku.
  all.open(order)
  expect(all.view().account.open).toEqual([])
})

test('gracz trenuje na prawdziwej historii, a jego rachunek w rundzie stoi w miejscu', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context)
  await visit(page, '/#cfd-gra')
  if (isMobile) await page.getByRole('button', { name: 'Menu gry' }).click()
  await page.getByRole('button', { name: 'Trening na historii' }).last().click()
  await expect(title(page)).toHaveText('Trening')
  const setup = page.getByRole('form', { name: 'Nowy trening' })
  await setup.getByRole('combobox', { name: 'Instrument' }).selectOption('HLGOLD')
  await setup.getByRole('button', { name: 'Wybrany dzień' }).click()
  await setup.getByLabel('Dzień, od którego rusza trening').fill('2026-12-10')
  await setup.getByRole('button', { name: 'Zacznij trening' }).click()

  await expect(chart(page)).toHaveAccessibleName(/^Wykres: Złoto/)
  const progress = page.getByRole('progressbar', { name: 'Postęp treningu' })
  await expect(progress).toHaveAttribute('aria-valuenow', '0')
  await ticket(page)
    .getByRole('button', { name: /^Kup ×20/ })
    .click()
  await expect(mine(page)).toContainText('Long ×20')
  await page.getByRole('button', { name: 'Następna świeca' }).click()
  if (!isMobile) await page.keyboard.press('ArrowRight')
  else await page.getByRole('button', { name: 'Następna świeca' }).click()
  await expect(progress).toHaveAttribute('aria-valuenow', '2')
  await mine(page).getByRole('button', { name: 'Zamknij', exact: true }).click()
  await mine(page)
    .getByRole('button', { name: /^Historia/ })
    .click()
  // W trakcie treningu nie widać daty.
  await expect(mine(page)).toContainText(/dzień \d+, \d\d:\d\d/)
  await page.getByRole('button', { name: 'Odtwarzaj' }).click()
  await expect.poll(async () => Number(await progress.getAttribute('aria-valuenow'))).toBeGreaterThan(3)
  await page.getByRole('button', { name: 'Zakończ', exact: true }).click()
  await expect(page.getByText(/^Złoto od 10 grudnia 2026/)).toBeVisible()
  await expect(mine(page)).toContainText('10 grudnia 2026')

  await page.getByRole('button', { name: 'Zmień instrument' }).click()
  await expect(page.getByRole('region', { name: 'Ostatnie treningi' })).toContainText('10 grudnia 2026')
  await page.getByRole('button', { name: 'Wróć do gry' }).click()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(mine(page)).toContainText('Puste pole.')
  expect((await kept(page, SAVE)).account).toMatchObject({ cash: 10_000, open: [], closed: [] })
})

test('trening czeka, gdy gracz wróci na chwilę do gry', async ({ page, context, isMobile }) => {
  await exchange(context)
  await visit(page, '/#cfd-gra')
  const enter = async () => {
    if (isMobile) await page.getByRole('button', { name: 'Menu gry' }).click()
    await page.getByRole('button', { name: 'Trening na historii' }).last().click()
  }
  await enter()
  await page.getByRole('button', { name: 'Zacznij trening' }).click()
  await page.getByRole('button', { name: 'Następna świeca' }).click()
  await page.getByRole('button', { name: 'Wróć do gry' }).click()
  await expect(title(page)).toHaveText('Gra CFD')
  await enter()
  await expect(page.getByRole('progressbar', { name: 'Postęp treningu' })).toHaveAttribute(
    'aria-valuenow',
    '1',
  )
})

test('bez historii z giełdy trening mówi, co się stało, i pozwala spróbować jeszcze raz', async ({
  page,
  context,
  isMobile,
}) => {
  const feed = await exchange(context)
  await visit(page, '/#cfd-gra')
  if (isMobile) await page.getByRole('button', { name: 'Menu gry' }).click()
  await page.getByRole('button', { name: 'Trening na historii' }).last().click()
  feed.shares = false
  await page.getByRole('combobox', { name: 'Instrument' }).selectOption('DAX')
  await expect(page.getByText('Yahoo Finance nie podało historii.')).toBeVisible({ timeout: 15_000 })
  feed.shares = true
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(page.getByRole('button', { name: 'Zacznij trening' })).toBeEnabled({ timeout: 15_000 })
})
