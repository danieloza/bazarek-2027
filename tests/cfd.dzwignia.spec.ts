import { expect, test, type Page } from './base'
import { choose, exchange, join, kept, list, mine, quick, SAVE, ticket } from './cfd.base'

// Dźwignia wpisywana z klawiatury: na wykresie i w zleceniu.
const NAME = 'Dźwignia, wpisz liczbę'
const field = (page: Page) => ticket(page).getByRole('textbox', { name: NAME })
const nearby = (page: Page) => quick(page).getByRole('textbox', { name: NAME })
const buy = (page: Page) => ticket(page).locator('.desk-open')
const step = (page: Page, way: string) => quick(page).getByRole('button', { name: 'Dźwignia: ' + way })

test('dźwignię ×8 wpiszesz na wykresie i z nią kupisz', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  await expect(nearby(page)).toHaveValue('20')
  // Kliknięcie zaznacza całą liczbę, więc nowa ją zastępuje.
  await nearby(page).click()
  await page.keyboard.type('8')
  await expect(nearby(page)).toHaveValue('8')
  await expect(field(page)).toHaveValue('8')
  await expect(buy(page)).toHaveText('Kup ×8 za 1 000 $')
  // Żaden przycisk z listy nie udaje, że jest wybrany.
  await expect(
    ticket(page).getByRole('group', { name: 'Dźwignia' }).locator('[aria-pressed="true"]'),
  ).toHaveCount(0)
  await nearby(page).press('Enter')
  await expect(nearby(page)).not.toBeFocused()
  await expect(mine(page).getByRole('listitem')).toHaveCount(0)
  await quick(page).getByRole('button', { name: /^Kup/ }).click()
  await expect(mine(page).getByRole('listitem')).toContainText('Long ×8')
  expect((await kept(page, SAVE)).account.open[0].lever).toBe(8)
})

test('plus, minus i strzałki idą od wpisanej liczby do najbliższego stopnia', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  await field(page).fill('8')
  await step(page, 'więcej').click()
  await expect(nearby(page)).toHaveValue('10')
  await field(page).fill('8')
  await step(page, 'mniej').click()
  await expect(nearby(page)).toHaveValue('5')
  await field(page).fill('33')
  await field(page).press('ArrowUp')
  await expect(field(page)).toHaveValue('50')
  await field(page).press('ArrowDown')
  await expect(field(page)).toHaveValue('20')
  await ticket(page).getByRole('button', { name: '×100', exact: true }).click()
  await expect(field(page)).toHaveValue('100')
  await expect(step(page, 'więcej')).toBeDisabled()
  await nearby(page).fill('1')
  await expect(step(page, 'mniej')).toBeDisabled()
})

test('dźwigni ponad limit nie użyjesz i wiesz, ile możesz wpisać', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  for (const typed of ['101', '0', '']) {
    await nearby(page).fill(typed)
    await expect(quick(page)).toContainText('Wpisz dźwignię od ×1 do ×100.')
    await expect(nearby(page)).toHaveAccessibleDescription('Wpisz dźwignię od ×1 do ×100.')
    for (const name of [/^Kup/, /^Sprzedaj/])
      await expect(quick(page).getByRole('button', { name })).toBeDisabled()
    // Wyjście z pola niczego nie poprawia za gracza.
    await nearby(page).blur()
    await expect(nearby(page)).toHaveValue(typed)
  }
  await expect(field(page)).toHaveValue('20')
  await nearby(page).fill('7')
  await expect(quick(page).getByRole('button', { name: /^Kup/ })).toBeEnabled()
  // Litery, minus i przecinek w ogóle się nie wpisują.
  await nearby(page).fill('-1a2')
  await expect(nearby(page)).toHaveValue('12')
})

test('przy szerokim spreadzie limit jest niższy, a wpisana dźwignia po powrocie wraca', async ({
  page,
  context,
}) => {
  await exchange(context)
  await join(page)
  await field(page).fill('33')
  const find = list(page).getByRole('searchbox', { name: 'Szukaj instrumentu' })
  await find.fill('sushi')
  await find.press('Enter')
  await expect(page.locator('#desk-asset')).toHaveText('Sushi')
  await expect(field(page)).toHaveValue('20')
  await field(page).fill('21')
  await expect(ticket(page)).toContainText('Wpisz dźwignię od ×1 do ×20.')
  await expect(buy(page)).toBeDisabled()
  await field(page).fill('13')
  await expect(buy(page)).toContainText('Kup ×13')
  await find.fill('')
  await choose(page, /^Bitcoin/)
  await expect(field(page)).toHaveValue('13')
})

test('pole dźwigni mieści się na każdym ekranie', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  await field(page).fill('100')
  for (const box of [ticket(page), quick(page)])
    expect(
      await box.evaluate((node) =>
        [...node.querySelectorAll<HTMLElement>('input, button')]
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => (e as HTMLInputElement).value || e.textContent),
      ),
    ).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
