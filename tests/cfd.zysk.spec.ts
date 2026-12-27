import { expect, test } from './base'
import { DAY, exchange, mine, notes, ticket, visit } from './cfd.base'

const old = { id: 'a', asset: 'BTC', long: true, stake: 10_000, lever: 20, entry: 50_000, at: DAY - 36e5 }
// Cały rachunek w jednej pozycji, która zarobiła na papierze drugie tyle.
const rich = { cash: 0, open: [old] }

test('zysk z otwartej pozycji od razu pracuje w następnej, a gdy zniknie, przepada cały rachunek', async ({
  page,
  context,
}) => {
  const market = await exchange(context, { price: 52_500 })
  await visit(page, '/#cfd-gra', rich)
  const form = ticket(page),
    top = page.locator('.desk-top')
  await expect(top).toContainText(/Wolne środki\s*9\s\d{3}\s\$\s*w\stym\s9\s\d{3}\s\$\sz\szysku/)
  await expect(mine(page)).toContainText(/Do margin call brakuje/)
  await form.getByRole('button', { name: 'Wszystko' }).click()
  // Wskazówka mówi wprost, czym to grozi i przy jakim kursie.
  const hint = form.locator('.desk-risk')
  await expect(hint).toContainText(/Grasz zyskiem, którego jeszcze nie masz w kieszeni/)
  await expect(hint).toContainText(/margin call zamknie cały rachunek/)
  await expect(hint).toHaveClass(/bold/)
  await form.getByRole('button', { name: /^Kup ×/ }).click()
  await expect(mine(page).getByRole('listitem')).toHaveCount(2)
  await expect(top).toContainText(/Wolne środki\s*0(,00)?\s\$/)
  await expect(mine(page).getByText(/Do margin call całego rachunku brakuje/)).toHaveCount(2)
  // Pierwsza pozycja jest wciąż na zero, a do jej własnego margin call brakuje jeszcze 5%.
  market.trade(50_300)
  await expect(notes(page)).toContainText('blisko margin call')
  await expect(mine(page).getByRole('listitem')).toHaveCount(2)
  market.trade(49_500)
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('Margin call')
  await expect(alert).toContainText('Kurs zawrócił i zabrał zysk, za który grasz. Zamknięte pozycje: 2.')
  await expect(top).toContainText(/Twój rachunek\s*0,00\s\$/)
  await expect(top).toContainText('-100')
  await expect(page.locator('.desk-out')).toContainText(/Zostało 9\sdni 7\sgodz\.$/)
  // Powiadomienia, które przyszły tuż przed margin call, nie zasłaniają przycisku.
  await alert.getByRole('button', { name: 'Rozłącz się' }).click({ timeout: 2500 })
  await expect(alert).toHaveCount(0)
})

test('kto gra tylko swoimi pieniędzmi, tego wspólny margin call nie dotyczy', async ({ page, context }) => {
  await exchange(context, { price: 52_500 })
  await visit(page, '/#cfd-gra', { cash: 5000, open: [{ ...old, stake: 5000 }] })
  const form = ticket(page),
    hint = form.locator('.desk-risk'),
    field = form.getByRole('textbox', { name: 'Wkład w dolarach' })
  await field.fill('5000')
  await expect(hint).toContainText('Obracasz kwotą')
  await expect(hint).not.toHaveClass(/bold/)
  await field.fill('5500')
  await expect(hint).toHaveClass(/bold/)
  await expect(hint).toContainText('margin call zamknie tę pozycję, a gdy zysk zniknie, cały rachunek')
})

test('gra ostrzega, gdy z zysku pod pozycjami zostają resztki', async ({ page, context }) => {
  const market = await exchange(context, { price: 52_500 })
  await visit(page, '/#cfd-gra', {
    cash: -9900,
    open: [{ ...old, id: 'b', stake: 9900, entry: 52_500, at: DAY - 18e5 }, old],
  })
  await expect(mine(page).getByRole('listitem')).toHaveCount(2)
  market.trade(50_300)
  await expect(notes(page)).toContainText('Cały rachunek blisko margin call')
  await expect(notes(page)).toContainText('Zamknij część pozycji, zanim gra zamknie wszystkie.')
})
