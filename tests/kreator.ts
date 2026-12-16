import { expect, type Page } from './base'
import { countryName } from '../src/countries'

export const modal = (page: Page) => page.getByRole('dialog')
export const button = (page: Page, name: string) => modal(page).getByRole('button', { name, exact: true })

export async function pick(page: Page, ticker: string) {
  const first = modal(page).locator('.stock-list button').first()
  await modal(page).getByRole('textbox').fill(ticker)
  await expect(first.locator('b')).toHaveText(ticker)
  await first.click()
  await expect(first).toHaveAttribute('aria-pressed', 'true')
}
// Dwie spółki z GPW i dwie ze świata. Kreator zostaje na czwartej pozycji.
export async function fourStocks(page: Page, tickers = ['CDR', 'XTB', 'NVDA', 'AAPL']) {
  for (const [i, ticker] of tickers.entries()) {
    if (i) await button(page, 'Dalej').click()
    await pick(page, ticker)
  }
}
// Konto zakłada się raz, w dwóch kliknięciach.
export async function join(page: Page, platform: string) {
  await button(page, platform).click()
  await button(page, 'Załóż konto').click()
}

// Na telefonie długie części zaczynają się zwinięte. Na większym ekranie nie ma czego rozwijać.
export async function unfold(page: Page, section: string) {
  const more = page.locator(section + ' .fold-more')
  if (await more.isVisible()) await more.click()
}

// Filtry kreatora. Pusta nazwa zdejmuje filtr.
async function filter(page: Page, button: RegExp, list: string, name: string) {
  await modal(page).getByRole('button', { name: button }).click()
  await modal(page)
    .getByRole('option')
    .filter({ has: page.getByText(name, { exact: true }) })
    .click()
  await expect(modal(page).getByRole('listbox', { name: list })).toHaveCount(0)
}
export const country = (page: Page, code: string) =>
  filter(page, /^Kraj: /, 'Kraje', code ? countryName(code) : 'Wszystkie kraje')
export const kind = (page: Page, name: string) =>
  filter(page, /^Branża: /, 'Branże', name || 'Wszystkie branże')
