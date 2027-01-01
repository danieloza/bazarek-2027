import { expect, test, type Page } from './base'
import { button, fourStocks, join, modal } from './kreator'

const platforms = ['Discord', 'Twitch', 'Kick', 'YouTube']
const pill = (page: Page) => page.locator('.mast .login').first()
const owner = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('bazarek.2027.account') ?? 'null')?.provider)

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
})

test('konto zakłada się raz, tylko przez jedną z czterech platform', async ({ page }) => {
  await page.goto('/')
  await pill(page).click()
  await expect(modal(page).locator('.providers button')).toHaveText(platforms)
  // Samo obejrzenie platformy niczego jeszcze nie przesądza.
  await button(page, 'Kick').click()
  expect(await owner(page)).toBeUndefined()
  await button(page, 'Inna platforma').click()
  await join(page, 'Discord')
  await expect(page.locator('#panel h1')).toHaveText('Gracz_Discord')
  expect(await owner(page)).toBe('Discord')

  await page.getByRole('button', { name: 'Dane konta' }).click()
  await page.getByRole('button', { name: 'Wyloguj', exact: true }).click()
  await pill(page).click()
  await expect(modal(page)).toContainText('Masz już konto przez Discord')
  for (const name of platforms.slice(1)) await expect(button(page, name)).toBeDisabled()
  await button(page, 'Discord').click()
  await expect(page.locator('#panel h1')).toHaveText('Gracz_Discord')
})

test('X nie ma na liście ani w zasadach, ale konto założone przez X dalej działa', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#zasady')).toContainText('Discord, Twitch, Kick lub YouTube')
  await expect(page.locator('#zasady')).not.toContainText('YouTube lub X')
  await pill(page).click()
  await expect(modal(page).locator('.providers button')).toHaveText(platforms)
  await page.evaluate(() =>
    localStorage.setItem('bazarek.2027.account', JSON.stringify({ provider: 'X', since: '2027-01-01' })),
  )
  await page.reload()
  await pill(page).click()
  await expect(modal(page)).toContainText('Masz już konto przez X')
  for (const name of platforms) await expect(button(page, name)).toBeDisabled()
  await button(page, 'X').click()
  await expect(page.locator('#panel h1')).toHaveText('Gracz_X')
})

test('skład układa się przed logowaniem, ale zatwierdza dopiero z kontem', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  await fourStocks(page)
  await button(page, 'Dalej').click()
  await button(page, 'Pomiń').click()
  await button(page, 'Ortis').click()
  await button(page, 'Dalej').click()
  await expect(modal(page).locator('.ticket > div')).toHaveCount(5)
  await expect(modal(page).locator('.game-footer')).toContainText('Potrzebne konto')
  await modal(page).getByRole('checkbox').check()
  await expect(button(page, 'Zatwierdź skład')).toBeDisabled()

  // Ułożony skład czeka, także gdy konto powstaje poza kreatorem.
  await button(page, 'Zamknij').click()
  await pill(page).click()
  await join(page, 'Twitch')
  await expect(page.locator('#panel .me-steps .done')).toHaveCount(2)
  await page.locator('#panel').getByRole('button', { name: 'Sprawdź i zatwierdź' }).click()
  await expect(modal(page).locator('.ticket')).toContainText('NVDA')
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Zatwierdź skład').click()
  await expect(modal(page).locator('.lineup-head')).toContainText('Gracz_Twitch')
})

test('druga karta nie założy drugiego konta', async ({ page, context }) => {
  await page.goto('/')
  const second = await context.newPage()
  // Karta, do której nie dotarła wiadomość o koncie z pierwszej.
  await second.addInitScript(() =>
    window.addEventListener('storage', (e) => e.stopImmediatePropagation(), { capture: true }),
  )
  await second.goto('/')
  await pill(second).click()
  await button(second, 'Kick').click()
  await pill(page).click()
  await join(page, 'Discord')
  await button(second, 'Załóż konto').click()
  expect(await owner(second)).toBe('Discord')
  await expect(second.locator('.mast .login').first()).not.toContainText('Gracz_Kick')
  expect(await second.evaluate(() => localStorage.getItem('bazarek.2027.provider'))).not.toContain('Kick')
})

test('konto z poprzedniej wersji zostaje przy swojej platformie', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bazarek.2027.provider', '"YouTube"'))
  await page.goto('/')
  await expect(pill(page)).toContainText('Gracz_YouTube')
  await pill(page).click()
  await expect(page.locator('#panel h1')).toHaveText('Gracz_YouTube')
})
