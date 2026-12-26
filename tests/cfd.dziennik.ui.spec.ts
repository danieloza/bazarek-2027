import { readFileSync } from 'node:fs'
import { expect, test } from './base'
import { DAY, exchange, ranking, visit } from './cfd.base'

const HOUR = 36e5
const closed = (id: string, asset: string, pnl: number, ago: number) => ({
  ...{ id, asset, long: true, stake: 1000, lever: 10, entry: 100, exit: 101, pnl, why: 'hand' },
  ...{ at: DAY - ago * HOUR, end: DAY - (ago - 2) * HOUR, seen: DAY },
})
const account = {
  since: DAY - 60 * HOUR,
  cash: 10_450,
  closed: [closed('c', 'BTC', 300, 10), closed('b', 'XAU', -150, 20), closed('a', 'BTC', 300, 30)],
}

test('dziennik pokazuje statystyki, a notatka zostaje po odświeżeniu', async ({ page, context, isMobile }) => {
  await exchange(context)
  await visit(page, '/#cfd-gra', account)
  const open = async () => {
    if (isMobile) await page.getByRole('button', { name: 'Menu gry' }).click()
    await page.getByRole('button', { name: 'Dziennik', exact: true }).last().click()
    return page.getByRole('dialog', { name: 'Dziennik rundy' })
  }
  let box = await open()
  await expect(box).toContainText('+4,50%')
  await expect(box).toContainText(/Skuteczność\s*67%\s*2 z 3 na plusie/)
  await expect(box).toContainText(/Średni zysk\s*\+300/)
  await expect(box).toContainText(/Średnia strata\s*-150/)
  await expect(box).toContainText(/Bitcoin\s*2 z 2 na plusie\s*\+600,00/)
  const note = box.getByPlaceholder('Dlaczego tak zagrałem?').first()
  await note.fill('Wybicie z kanału')
  await note.press('Enter')
  await page.reload()
  box = await open()
  await expect(box.getByPlaceholder('Dlaczego tak zagrałem?').first()).toHaveValue('Wybicie z kanału')
})

test('karta wyniku zapisuje się jako obraz do posta i na relację', async ({ page, context, isMobile }) => {
  await page.addInitScript(() => Object.assign(navigator, { canShare: undefined }))
  await exchange(context)
  await visit(page, '/#cfd-gra', account)
  if (isMobile) await page.getByRole('button', { name: 'Menu gry' }).click()
  await page.getByRole('button', { name: 'Dziennik', exact: true }).last().click()
  for (const [name, width, height] of [
    ['Do posta', 1080, 1080],
    ['Na relację', 1080, 1920],
  ] as const) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()])
    expect(file.suggestedFilename()).toBe('cfd-Gracz_Discord.png')
    // Wymiary stoją w nagłówku pliku PNG.
    const png = readFileSync(await file.path())
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, height])
  }
})

test('rywale z rynku stoją pod rankingiem i nie zajmują w nim miejsc', async ({ page, context }) => {
  await exchange(context)
  await visit(page, '/#cfd-gra', account)
  const marks = ranking(page).locator('.desk-marks')
  await expect(marks).toContainText('Rywale z rynku')
  await expect(marks.locator('dt')).toHaveCount(4)
  // Bitcoin w teście stoi w miejscu, więc trzymanie go kosztuje tylko spread i noce: 0,03% + 21 × 0,05%.
  await expect(marks.locator('div', { hasText: 'Kup i trzymaj Bitcoina' }).last()).toContainText('-1,11%')
  await expect(ranking(page).getByRole('listitem')).toHaveCount(1)
})
