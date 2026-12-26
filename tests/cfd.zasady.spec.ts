import { expect, test } from './base'
import { comeBack, DAY, exchange, join, MINUTE, mine, ticket, visit } from './cfd.base'

const at = DAY - 30 * MINUTE
const position = (more = {}) => ({
  id: 'a',
  asset: 'BTC',
  long: true,
  stake: 1000,
  lever: 10,
  entry: 50_000,
  night: 0.0005,
  at,
  seen: at,
  ...more,
})
const account = (more = {}) => ({
  round: '2026-12',
  since: at,
  cash: 9000,
  open: [position(more)],
  closed: [],
})

test('połowa pozycji zamyka się osobno, a druga połowa gra dalej', async ({ page, context }) => {
  await exchange(context)
  await comeBack(page, account())
  const row = mine(page).getByRole('listitem')
  await expect(row).toContainText('1 000 $')
  await row.getByRole('button', { name: 'Część pozycji, Bitcoin' }).click()
  await page.getByRole('dialog', { name: 'Część pozycji, Bitcoin' }).getByText('50% pozycji').click()
  await expect(row).toContainText('500 $')
  await expect(page.locator('.desk-top')).toContainText('w pozycjach 500 $')
  await mine(page).getByRole('button', { name: 'Historia (1)' }).click()
  // Połowa spreadu z wejścia, czyli z 3 $ na całej pozycji.
  await expect(mine(page).getByRole('listitem')).toContainText('-1,50 $')
  await page.reload()
  await expect(mine(page).getByRole('button', { name: 'Otwarte (1)' })).toBeVisible()
})

test('kroczący stop loss podnosi się z ceną i zamyka pozycję z zyskiem', async ({ page, context }) => {
  const market = await exchange(context)
  await comeBack(page, account())
  await mine(page).getByRole('button', { name: 'Stop loss, Bitcoin' }).click()
  const box = page.getByRole('dialog', { name: 'Stop loss, Bitcoin' })
  await box.getByRole('group', { name: 'Kroczący stop loss' }).getByRole('button', { name: '25%' }).click()
  await expect(box).toContainText('Poziom idzie za ceną w odstępie 25% wkładu.')
  await page.keyboard.press('Escape')
  // Cena rośnie o 6%, więc wynik dochodzi do 60% wkładu, a stop loss do 35%.
  market.trade(53_000)
  await expect(mine(page).getByRole('button', { name: 'Stop loss, Bitcoin' })).toContainText('+3')
  market.trade(51_000)
  await expect(mine(page).getByRole('button', { name: 'Historia (1)' })).toBeVisible()
  await mine(page).getByRole('button', { name: 'Historia (1)' }).click()
  await expect(mine(page).getByRole('listitem')).toContainText('stop loss')
  await expect(mine(page).getByRole('listitem').locator('.plus, [class*=plus]').first()).toBeVisible()
})

test('zlecenie mówi, ile kosztuje noc, i ma przełącznik kroczącego stop lossa', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  await ticket(page).getByRole('button', { name: '×10', exact: true }).click()
  await expect(ticket(page)).toContainText('a każda noc 5,00 $')
  const trail = ticket(page).getByRole('button', { name: 'Kroczący stop loss' })
  await expect(trail).toBeDisabled()
  await ticket(page)
    .getByRole('group', { name: 'Stop loss', exact: true })
    .getByRole('button', { name: '-25%' })
    .click()
  await trail.click()
  await expect(ticket(page)).toContainText('Stop loss idzie za ceną.')
  await ticket(page).getByRole('button', { name: /^Kup ×10/ }).click()
  await mine(page).getByRole('button', { name: 'Stop loss, Bitcoin' }).click()
  await expect(page.getByRole('dialog', { name: 'Stop loss, Bitcoin' })).toContainText(
    'Poziom idzie za ceną w odstępie 25% wkładu.',
  )
})

test('noce spędzone z pozycją widać w portfelu', async ({ page, context }) => {
  await exchange(context)
  const old = DAY - 3 * 864e5
  await comeBack(page, { ...account({ at: old, seen: DAY - MINUTE, billed: old }), since: old })
  await expect(mine(page).getByRole('listitem')).toContainText('Noce: -15,00 $.')
})

test('kto przyjął stare warunki, czyta nowe, a jego rachunek zostaje', async ({ page, context }) => {
  await exchange(context)
  await visit(page, '/#cfd-gra', null, {
    'cfd.Gracz_Discord': {
      accepted: '2026-12-01T00:00:00.000Z',
      account: { round: '2026-12', since: at, cash: 8123.45, open: [], orders: [], closed: [] },
    },
  })
  await expect(page.getByRole('heading', { name: 'Warunki gry' })).toBeVisible()
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(page.locator('.desk-top')).toContainText('8 123,45 $')
})
