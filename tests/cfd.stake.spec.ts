import { expect, test, type Page } from './base'
import { chart, exchange, join, kept, mine, quick, SAVE, ticket, visit } from './cfd.base'

// Wkład wpisywany z klawiatury: w zleceniu i na wykresie, na małym i na dużym rachunku.
const field = (page: Page) => ticket(page).getByRole('textbox', { name: 'Wkład w dolarach' })
const nearby = (page: Page) => quick(page).getByRole('textbox', { name: 'Wkład w dolarach' })
const buy = (page: Page) => ticket(page).locator('.desk-open')
// W polu stoi twarda spacja, żeby kwota się nie łamała.
const sum = (text: string) => text.replaceAll(' ', '\u00a0')

test('wkład wpiszesz z klawiatury i dokładnie za tyle kupisz', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  await expect(field(page)).toHaveValue(sum('1 000'))
  // Kliknięcie zaznacza całą kwotę, więc nowa ją zastępuje, a nie dopisuje się do starej.
  await field(page).click()
  await page.keyboard.type('2350')
  await expect(field(page)).toHaveValue(sum('2 350'))
  await expect(buy(page)).toHaveText('Kup ×20 za 2 350 $')
  // Przyciski na wykresie grają o tę samą kwotę.
  await expect(nearby(page)).toHaveValue(sum('2 350'))
  // Enter tylko zatwierdza kwotę. Pozycję otwiera przycisk.
  await field(page).press('Enter')
  await expect(field(page)).not.toBeFocused()
  await expect(mine(page).getByRole('listitem')).toHaveCount(0)
  await buy(page).click()
  await expect(mine(page).getByRole('listitem')).toContainText('wkład 2 350 $')
  expect((await kept(page, SAVE)).account.open[0].stake).toBe(2350)
})

test('za kwotę, której nie da się postawić, nie kupisz i wiesz dlaczego', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  const form = ticket(page)
  await expect(buy(page)).toBeEnabled()
  for (const [typed, reason] of [
    ['25000', 'Masz 10 000 $ wolnych środków, więc tyle możesz włożyć najwięcej.'],
    ['5', 'Najmniejszy wkład to 10 $.'],
    ['', 'Wpisz, ile chcesz włożyć.'],
  ]) {
    await field(page).fill(typed)
    await expect(form).toContainText(reason)
    await expect(field(page)).toHaveAttribute('aria-invalid', 'true')
    await expect(field(page)).toHaveAccessibleDescription(reason)
    await expect(buy(page)).toBeDisabled()
    // Wyjście z pola niczego nie poprawia za gracza.
    await field(page).blur()
    await expect(buy(page)).toBeDisabled()
    await expect(form.locator('.desk-chips [aria-pressed="true"]')).toHaveCount(0)
  }
  // Na wykresie dalej stoi ostatnia dobra kwota i gra za nią.
  await expect(nearby(page)).toHaveValue(sum('1 000'))
  await form.getByRole('button', { name: '500', exact: true }).click()
  await expect(field(page)).toHaveValue('500')
  await expect(field(page)).not.toHaveAttribute('aria-invalid', 'true')
  await expect(buy(page)).toHaveText('Kup ×20 za 500 $')
  await expect(buy(page)).toBeEnabled()
})

test('kursor zostaje na swoim miejscu, gdy między cyframi zmieniają się odstępy', async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(isMobile, 'Klawisze ze strzałkami są na komputerze.')
  await exchange(context)
  await join(page)
  const keys = async (...list: string[]) => {
    for (const key of list) await page.keyboard.press(key)
  }
  await field(page).fill('1234')
  await keys('Home', 'ArrowRight', '5', '6')
  await expect(field(page)).toHaveValue(sum('156 234'))
  await keys('Backspace', 'Backspace')
  await expect(field(page)).toHaveValue(sum('1 234'))
  // Odstęp nie zatrzymuje kasowania w żadną stronę.
  await keys('End', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'Backspace', 'Backspace')
  await expect(field(page)).toHaveValue('234')
  await field(page).fill('1234')
  await keys('Home', 'ArrowRight', 'Delete', 'Delete')
  await expect(field(page)).toHaveValue('134')
  // Strzałki w górę i w dół chodzą po okrągłych kwotach, tak jak plus i minus.
  await keys('ArrowUp')
  await expect(field(page)).toHaveValue('200')
  await keys('ArrowDown', 'ArrowDown')
  await expect(field(page)).toHaveValue('90')
})

test('kwotę wpiszesz też na wykresie, a zła zatrzymuje jego przyciski', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  const [sell, up] = [/^Sprzedaj/, /^Kup/].map((name) => quick(page).getByRole('button', { name }))
  await nearby(page).click()
  await page.keyboard.type('700')
  await expect(field(page)).toHaveValue('700')
  await nearby(page).fill('99999')
  await expect(quick(page)).toContainText('Masz 10 000 $ wolnych środków')
  await expect(sell).toBeDisabled()
  await expect(up).toBeDisabled()
  await quick(page).getByRole('button', { name: 'Wkład: więcej' }).click()
  await expect(nearby(page)).toHaveValue('800')
  await up.click()
  await expect(mine(page).getByRole('listitem')).toContainText('wkład 800 $')
})

test('na dużym rachunku kwoty dalej się mieszczą, a podpowiedzi rosną', async ({ page, context }) => {
  await exchange(context)
  await visit(page, '/#cfd-gra', { cash: 1_234_567.89 })
  const chips = ticket(page).locator('.desk-chips button')
  await expect(chips).toHaveText(['10 000', '50 000', '100 000', '250 000', 'Wszystko'])
  await field(page).fill('1050000')
  await expect(field(page)).toHaveValue(sum('1 050 000'))
  await expect(buy(page)).toHaveText('Kup ×20 za 1 050 000 $')
  await chips.last().click()
  await expect(field(page)).toHaveValue(sum('1 234 567,89'))
  // Żaden napis nie wychodzi poza swoje pole ani przycisk.
  for (const box of [ticket(page), quick(page)])
    expect(
      await box.evaluate((node) =>
        [...node.querySelectorAll<HTMLElement>('input, button, output')]
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => (e as HTMLInputElement).value || e.textContent),
      ),
    ).toEqual([])
  await expect(chart(page)).toBeVisible()
})
