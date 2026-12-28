import { readFileSync } from 'node:fs'
import { amount } from '../src/cfd/format'
import { leversOf } from '../src/cfd/ledger'
import { assetOf, assets } from '../src/cfd/market'
import { expect, test } from './base'
import { choose, exchange, join, list, mine, ticket } from './cfd.base'
import { priceAt, quoteAt } from './cfd.prices'

// Pary walut w grze CFD: katalog, lista, wyszukiwarka i kurs.
const pairs = assets.filter((asset) => asset.group === 'Waluty')
const DAY = 86_400_000

test('każda para ma nazwę ze swojego skrótu, flagi obu walut i pełną dźwignię', () => {
  const flags = JSON.parse(readFileSync('src/flagi.json', 'utf8')) as Record<string, string>
  expect(pairs).toHaveLength(20)
  for (const { id, name, icon, unit, market, digits, spread } of pairs) {
    expect(name).toBe(`${id.slice(0, 3)}/${id.slice(3)}`)
    // Dwie pierwsze litery waluty to kraj.
    expect(icon, id).toBe(`${id.slice(0, 2)},${id.slice(3, 5)}`)
    for (const code of icon.split(',')) expect(flags[code], code).toBeTruthy()
    expect(unit.length, id).toBeGreaterThan(0)
    expect(market, id).toBe('money')
    expect(leversOf(assetOf(id)).at(-1), id).toBe(100)
    // Jedna kreska kursu nie może kosztować więcej niż spread.
    expect(10 ** -digits / priceAt(id, Date.UTC(2026, 11, 22)), id).toBeLessThanOrEqual(spread)
  }
  // Te w danych źródła skaczą, choć prawdziwa cena stoi: qa/serwer/waluty-*.mjs.
  for (const id of ['GBPPLN', 'EURCZK', 'CHFJPY', 'EURJPY', 'GBPJPY', 'AUDJPY', 'USDTRY'])
    expect(
      pairs.some((pair) => pair.id === id),
      id,
    ).toBe(false)
})

test('na liście stoi sześć par, a reszta jest pod jednym kliknięciem', async ({ page, context }) => {
  const { now } = await exchange(context, { still: true })
  await join(page)
  const money = list(page).getByRole('region', { name: 'Waluty' })
  await expect(money.locator('.desk-asset > b')).toHaveText([
    'EUR/PLN',
    'USD/PLN',
    'CHF/PLN',
    'EUR/USD',
    'GBP/USD',
    'USD/JPY',
  ])
  await money.getByRole('button', { name: 'Pokaż wszystkie waluty (20)' }).click()
  const rows = list(page).locator('.desk-asset')
  await expect(rows).toHaveCount(20)
  for (const { id, name, digits } of pairs)
    await expect(rows.filter({ hasText: name })).toContainText(amount(quoteAt(id, now).price, digits))
  await expect(rows.locator('.flag svg')).toHaveCount(40)
})

test('walutę znajdziesz po jej nazwie, kupisz i dalej masz ją pod ręką', async ({ page, context }) => {
  const market = await exchange(context)
  market.set('AUDUSD', 0.65)
  await join(page)
  const find = list(page).getByRole('searchbox', { name: 'Szukaj instrumentu' }),
    rows = list(page).locator('.desk-asset')
  for (const [word, name] of [
    ['jen', 'USD/JPY'],
    ['forint', 'EUR/HUF'],
    ['peso', 'USD/MXN'],
    ['frank złoty', 'CHF/PLN'],
    ['dolar australijski', 'AUD/USD'],
  ]) {
    await find.fill(word)
    await expect(rows.first(), word).toContainText(name)
  }
  await find.press('Enter')
  await expect(page.locator('#desk-asset')).toHaveText('AUD/USD')
  await expect(page.locator('.desk-chart > header strong')).toHaveText('0,6500 $')
  await ticket(page)
    .getByRole('button', { name: /^Kup ×/ })
    .click()
  const row = mine(page).getByRole('listitem')
  await expect(row).toContainText('AUD/USD')
  market.set('AUDUSD', 0.6565)
  await market.pass(page, 11_000)
  await expect(row).toContainText('+195,96 $')
  await find.fill('')
  await choose(page, /^EUR\/PLN/)
  await expect(list(page).getByRole('region', { name: 'Waluty' })).toContainText('AUD/USD')
})

test('zmiana z tygodnia jest przy każdym instrumencie na liście', async ({ page, context }) => {
  const { now } = await exchange(context, { still: true })
  await join(page)
  await list(page).getByRole('button', { name: 'Personalizuj Market Watch' }).click()
  const box = page.getByRole('dialog', { name: 'Personalizuj Market Watch' })
  await box.getByRole('button', { name: '1W' }).click()
  await box.getByRole('button', { name: 'Potwierdź' }).click()
  const rows = list(page).locator('.desk-asset')
  await expect(rows.filter({ hasText: 'NVIDIA' })).toBeAttached()
  await expect(rows.filter({ hasText: '…' })).toHaveCount(0)
  // Od otwarcia pierwszego dnia, który zaczął się najwyżej tydzień temu.
  const from = Math.ceil((now - 7 * DAY) / DAY) * DAY,
    change = (priceAt('EURUSD', now) / priceAt('EURUSD', from) - 1) * 100
  const text = await rows.filter({ hasText: 'EUR/USD' }).locator('em').innerText()
  expect(Math.abs(parseFloat(text.replace(',', '.')) - change)).toBeLessThan(0.02)
})

test('instrument, którego strona jeszcze nie zna, nie zatrzymuje kursów', async ({ page, context }) => {
  await exchange(context, { still: true })
  await page.addInitScript(() => {
    const real = window.fetch
    window.fetch = async (...args) => {
      const answer = await real(...args)
      if (!String(args[0]).endsWith('market-prices?more=1') || !answer.ok) return answer
      const json = await answer.json()
      json.quotes = { NOWYXX: { price: 1, t: Date.now(), low: 1, high: 1, day: 0 }, ...json.quotes }
      return Response.json(json)
    }
  })
  await join(page)
  await expect(list(page).getByRole('listitem').filter({ hasText: 'NVIDIA' })).not.toContainText('…')
})
