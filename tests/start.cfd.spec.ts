import { expect, test } from './base'
import { exchange, join, list, moves, notes, ranking, ticket, title, visit } from './cfd.base'
import { clean } from './start.base'

// Gra CFD dla graczy: prawdziwe kursy i prawdziwe rachunki, bez wymyślonych rywali i ich ruchów.

test('strona o CFD mówi o grze, a nie o wersji pokazowej', async ({ page }) => {
  await page.goto('/#cfd')
  await expect(title(page).first()).toBeVisible()
  await expect(page.locator('main')).toContainText('10 000 wirtualnych dolarów')
  await clean(page)
})

test('ranking, ruchy i sentyment mają tylko to, co zrobił gracz', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  await expect(title(page)).toHaveText('Gra CFD')
  const rows = ranking(page).getByRole('listitem')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Gracz_Discord (Ty)')
  // Pierwsze miejsce ma limonkową cyfrę, a własny wiersz limonkowe tło.
  await expect(rows.locator('i')).toHaveText('1')
  const [digit, back] = await rows.evaluate((row) =>
    [row.querySelector('i')!, row].map((node, i) => getComputedStyle(node)[i ? 'backgroundColor' : 'color']),
  )
  expect(digit).not.toBe(back)
  await expect(rows).toContainText('0,00%')
  await expect(ranking(page)).toContainText('Wspólnego rankingu jeszcze nie ma')
  // W pierwszej rundzie nie ma jeszcze dawnych miesięcy, ale widać, kiedy rusza następny.
  await ranking(page).getByRole('button', { name: 'Grudzień', exact: true }).click()
  const months = page.getByRole('dialog', { name: 'Miesiące rankingu' })
  await expect(months.getByRole('button')).toHaveText([
    /^Grudzień 2026\s*trwa$/,
    /^Styczeń 2027\s*od 1 stycznia$/,
  ])
  await page.keyboard.press('Escape')
  await expect(months).toHaveCount(0)
  // Kursy w teście stoją w miejscu, więc rywali z rynku ciągnie w dół sam spread, a robota jeszcze zmiany stron.
  await expect(page.locator('.desk-top')).toContainText(/wyprzedzasz \d z 4 rywali/)
  await expect(ranking(page).locator('.desk-marks')).toContainText('Kup i trzymaj Bitcoina')
  await expect(ranking(page).locator('.desk-marks')).toContainText('Robot od średnich')
  await expect(moves(page)).toContainText('Tu pojawi się każde otwarcie i zamknięcie pozycji.')
  await clean(page)

  const sort = (name: string) => list(page).getByRole('button', { name, exact: true })
  const assets = list(page).getByRole('listitem')
  await sort('Sentyment').click()
  await expect(assets.first()).toContainText('Nikt nie ma tu pozycji')
  await ticket(page).getByRole('button', { name: 'Kup ×20 za 1 000 $' }).click()
  await expect(moves(page).getByRole('listitem')).toHaveCount(1)
  await expect(moves(page)).toContainText('Ty otwierasz long ×20, Bitcoin')
  await expect(assets.first()).toContainText('100% na wzrost, 0% na spadek')
  await expect(assets.nth(1)).toContainText('Nikt nie ma tu pozycji')
  await sort('Popularne').click()
  await expect(assets.first()).toContainText('Bitcoin')
  await expect(assets.first()).toContainText('Transakcje przez dobę: 1')
  await clean(page)
})

test('samotny gracz nie dostaje pochwał za miejsce, a po rundzie widzi swój stary wynik', async ({
  page,
  context,
}) => {
  const market = await exchange(context)
  await visit(page, '/#cfd-gra', {
    round: '2026-11',
    since: 0,
    cash: 14_000,
  })
  await expect(page.locator('.desk-top')).toContainText('10 000')
  await ranking(page).getByRole('button', { name: 'Grudzień', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Miesiące rankingu' })
    .getByRole('button', { name: /^Listopad/ })
    .click()
  await expect(ranking(page).getByRole('listitem')).toHaveCount(1)
  await expect(ranking(page).getByRole('listitem')).toContainText('40,00%')
  await expect(ranking(page)).not.toContainText('Zwycięzca')

  await ticket(page).getByRole('button', { name: 'Kup ×20 za 1 000 $' }).click()
  await expect(moves(page).getByRole('listitem')).toHaveCount(1)
  market.trade(51_000)
  await expect(page.locator('.desk-top')).toContainText('w tej rundzie')
  await market.pass(page, 6000)
  await expect(notes(page)).not.toContainText(/Prowadzisz|podium|pierwszej/)
  await clean(page)
})

test('gra bez rywali nie pobiera kursów, na których tylko oni by grali', async ({ page, context }) => {
  const market = await exchange(context)
  const hours: string[] = []
  page.on('request', (request) => {
    // Akcje i reszta idą przez naszą funkcję, krypto prosto z giełdy.
    if (/market-prices.*[?&]hours=|kraken.*[?&]interval=60\b/.test(request.url())) hours.push(request.url())
  })
  await visit(page, '/#cfd-gra')
  await expect(ranking(page).getByRole('listitem')).toHaveCount(1)
  await market.pass(page, 6000)
  expect(hours).toEqual([])
})
