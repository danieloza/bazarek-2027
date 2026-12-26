import { expect, pokaz, test, type Page } from './base'
import { cash, crews, percent, type Entry, type Stock } from '../src/model'
import { rankPlayers } from '../src/rank'
import { badgeIds, badgesOf, seasonOf } from '../src/season'
import { simulate } from '../src/simulation'
import { button, fourStocks, join, modal } from './kreator'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

const stock = (symbol: string, name: string, country: string, market: string): Stock =>
  ({ symbol, name, country, market }) as Stock
const picks = [
  stock('CDR', 'CD Projekt RED', 'PL', 'GPW'),
  stock('PKO', 'PKO Bank Polski', 'PL', 'GPW'),
  stock('NVDA', 'Nvidia', 'US', 'Nasdaq'),
  stock('TSM', 'Taiwan Semiconductor', 'US', 'NYSE'),
]
const entry: Entry = {
  picks,
  wild: 'Bitcoin (BTC)',
  category: 'Krypto',
  wildId: 'crypto:BTC',
  nick: 'Gracz_Discord',
  team: 'Patiro',
  reason: '',
  accepted: true,
  provider: 'Discord',
  lockedAt: '2026-12-14T08:00:00.000Z',
}
const panel = (page: Page) => page.locator('#panel')
// Wyniki całego roku widać w panelu dopiero po sezonie.
async function enter(page: Page, saved: Record<string, unknown>, stage = 'final') {
  await page.goto('/')
  await page.evaluate((all) => {
    for (const key in all) localStorage.setItem('bazarek.2027.' + key, JSON.stringify(all[key]))
  }, saved)
  await page.goto(`/?gracz&etap=${stage}#panel`)
}
const account = { account: { provider: 'Discord', since: '2026-12-14T07:00:00.000Z' }, provider: 'Discord' }
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
})

test('liczby w panelu są te same co w rankingu, w każdym miesiącu', async ({ page }) => {
  await enter(page, { ...account, entry })
  const players = simulate(entry)
  const self = players.find((p) => p.self)!
  const moments = seasonOf(players, self)
  await expect(panel(page).locator('h1')).toHaveText('Gracz_Discord')
  const slider = panel(page).getByRole('slider', { name: 'Miesiąc sezonu' })
  await expect(slider).toHaveValue('12')
  for (const month of [12, 7, 1]) {
    await slider.fill(String(month))
    const row = rankPlayers(players, false, month).find((r) => r.player === self)!
    await expect(panel(page).locator('.me-score > strong')).toHaveText(percent(self.series[month]))
    await expect(panel(page).locator('.me-score dd').first()).toContainText(`#${row.rank}/ ${players.length}`)
    await expect(panel(page).locator('.me-stock strong')).toHaveText([
      ...self.stocks.map((s) => percent(s.series[month])),
      percent(self.bonus[month]),
    ])
    await expect(panel(page).locator('.me-ladder .self')).toContainText(`#${row.rank}`)
    await expect(panel(page).locator('.me-ladder li')).toHaveCount(5)
    const { team } = moments[month - 1]
    await expect(panel(page).locator('.me-team strong')).toContainText(`#${team.place}z ${crews.length}`)
    const boss = players.find((p) => p.streamer && p.team === 'Patiro')!
    const since = badgesOf(self, boss, moments)
    await expect(panel(page).locator('.me-badges .got')).toHaveCount(
      badgeIds.filter((id) => since[id] && since[id] <= month).length,
    )
  }
  // W styczniu nie ma poprzedniego miesiąca, więc nie ma też strzałki.
  await expect(panel(page).locator('.me-climb')).toHaveCount(0)
  await expect(panel(page).locator('.me-story')).toContainText('Pierwszy miesiąc')
  // Strzałki na klawiaturze przesuwają miesiąc, a świeca działa jak przycisk.
  await slider.press('ArrowRight')
  await expect(panel(page).locator('.me-story')).toContainText('Luty.')
  const box = (await panel(page).locator('.me-candles').boundingBox())!
  await page.mouse.click(box.x + (box.width / 12) * 4.5, box.y + 40)
  await expect(panel(page).locator('.me-story')).toContainText('Maj.')

  // Wykres spółki otwiera się na tym samym miesiącu i idzie za suwakiem.
  await panel(page).getByRole('button', { name: 'CD Projekt RED, wykres' }).click()
  await expect(panel(page).locator('.stock-result small')).toContainText('Maj 2027')
  await slider.fill('9')
  await expect(panel(page).locator('.stock-result small')).toContainText('Wrzesień 2027')
  await panel(page).getByRole('button', { name: 'Zamknij wykres' }).click()
  await expect(panel(page).locator('.hold-expanded')).toHaveCount(0)
  expect(await fits(page)).toBe(true)
})

test('konto, karta i wylogowanie', async ({ page }) => {
  await enter(page, { ...account, entry })
  const back = panel(page).locator('.me-back')
  await expect(back).toHaveAttribute('inert', '')
  await panel(page).getByRole('button', { name: 'Dane konta' }).click()
  await expect(back).not.toHaveAttribute('inert', '')
  await expect(back).toContainText('Discord')
  await expect(back).toContainText('14 grudnia 2026')
  await expect(back).toContainText('Patiro')
  await panel(page).getByRole('button', { name: 'Pokaż kartę' }).click()
  await expect(back).toHaveAttribute('inert', '')
  await panel(page).getByRole('button', { name: 'Dane konta' }).click()
  await back.getByRole('button', { name: 'Wyloguj', exact: true }).click()
  await expect(panel(page)).toHaveCount(0)
  await expect(page.locator('.hero-caption .pill')).toBeVisible()
  await expect(page.locator('.mast .login').first()).toContainText('Zaloguj się')
  // Skład zostaje przypisany do konta.
  expect(await page.evaluate(() => localStorage.getItem('bazarek.2027.entry'))).toContain('CDR')
})

test('logowanie otwiera panel, a menu, cofanie i logo z niego wychodzą', async ({ page, isMobile }) => {
  await page.goto('/')
  const pill = page.locator('.mast .login').first()
  await pill.click()
  await join(page, 'Twitch')
  await expect(page).toHaveURL(/#panel$/)
  await expect(panel(page).locator('h1')).toHaveText('Gracz_Twitch')
  await expect(page.locator('main[hidden]')).toHaveCount(1)
  await expect(page.locator('.hero-caption .pill')).toBeHidden()
  await page.reload()
  await expect(panel(page).locator('h1')).toHaveText('Gracz_Twitch')

  if (isMobile) await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.locator('.mast').getByRole('link', { name: 'Społeczności' }).click()
  await expect(panel(page)).toHaveCount(0)
  await expect(page.locator('#spolecznosci h2')).toBeInViewport()
  await page.goBack()
  await expect(panel(page)).toBeVisible()
  await page.locator('.mast .brand').click()
  await expect(panel(page)).toHaveCount(0)
  await expect(page.locator('.hero-caption .pill')).toBeInViewport()
  await pill.click()
  await expect(panel(page)).toBeVisible()
})

test('„Znajdź gracza” prowadzi z panelu do wyszukiwarki w rankingu', async ({ page }) => {
  await enter(page, { ...account, entry })
  await panel(page).getByRole('link', { name: 'Znajdź gracza' }).click()
  await expect(panel(page)).toHaveCount(0)
  await expect(page.locator('#nick-search')).toBeInViewport()
})

test('przed zatwierdzeniem panel prowadzi krok po kroku', async ({ page }) => {
  await enter(page, account, 'przed')
  const steps = panel(page).locator('.me-steps button')
  await expect(steps).toHaveCount(4)
  await expect(steps.nth(0)).toBeEnabled()
  await expect(steps.nth(2)).toBeDisabled()
  await expect(steps.nth(3)).toBeDisabled()
  await expect(panel(page).locator('.me-popular li')).toHaveCount(10)
  await panel(page).getByRole('button', { name: 'Zbuduj skład' }).click()
  await fourStocks(page)
  await button(page, 'Zamknij').click()
  await expect(panel(page).locator('.me-steps .done')).toHaveCount(1)
  await expect(steps.nth(0)).toContainText('CDR, XTB, NVDA, AAPL')
  await steps.nth(2).click()
  await button(page, 'Nitro').click()
  await button(page, 'Dalej').click()
  await button(page, 'Zamknij').click()
  await expect(panel(page).locator('.me-card')).toContainText('Team Nitro')
  await panel(page).getByRole('button', { name: 'Sprawdź i zatwierdź' }).click()
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Zatwierdź skład').click()
  await button(page, 'Wejdź do swojego panelu').click()
  await expect(modal(page)).toBeHidden()
  // Przed startem panel odlicza, a wyniki są dopiero w przykładowym sezonie.
  await expect(panel(page).getByRole('heading', { name: 'Twój skład' })).toHaveCount(0)
  await panel(page).getByRole('button', { name: 'Zobacz przykładowy sezon' }).click()
  await expect(panel(page).getByRole('heading', { name: 'Twój skład' })).toBeVisible()
  await expect(panel(page).locator('.me-wild')).toContainText('Grasz bez dzikiej karty.')
  expect(await fits(page)).toBe(true)
})

test('po terminie gracz bez składu ogląda sezon z trybun', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-04T12:00:00+01:00'))
  await enter(page, account, 'trwa')
  await expect(panel(page)).toContainText('Zapisy na sezon 2027 są zamknięte')
  await expect(panel(page).getByRole('button', { name: /skład|zatwierdź/i })).toHaveCount(0)
  await expect(panel(page).locator('.me-card')).toContainText('Na trybunach')
  await panel(page).getByRole('button', { name: 'Dane konta' }).click()
  await expect(panel(page).getByRole('button', { name: 'Wyloguj', exact: true })).toBeVisible()
  await panel(page).getByRole('link', { name: 'Zobacz ranking' }).click()
  await expect(page.locator('#ranking h2').first()).toBeInViewport()
})

test('gość na #panel widzi okno konta, a po zalogowaniu własny panel', async ({ page }) => {
  await page.goto('/#panel')
  await expect(modal(page).getByRole('heading', { name: 'Załóż konto' })).toBeVisible()
  await expect(panel(page)).toHaveCount(0)
  await join(page, 'YouTube')
  await expect(panel(page).locator('h1')).toHaveText('Gracz_YouTube')
  await expect(panel(page).locator('.captain-score')).toHaveCount(0)
})

test('sam zapis E-mail bez nazwy streamera nie otwiera panelu', async ({ page }) => {
  await enter(page, { provider: 'E-mail' })
  await expect(modal(page).getByRole('heading', { name: 'Załóż konto' })).toBeVisible()
  await expect(panel(page)).toHaveCount(0)
})

test('wylogowanie przy nicku lub w menu telefonu nie zmienia konta ani składu', async ({
  page,
  isMobile,
}) => {
  await enter(page, { ...account, entry })
  const logout = { name: 'Wyloguj się', exact: true }
  await expect(panel(page).getByRole('button', logout)).toBeVisible()
  if (isMobile) {
    await page.getByRole('button', { name: 'Menu', exact: true }).click()
    await page.locator('.mast nav').getByRole('button', logout).click()
  } else await panel(page).getByRole('button', logout).click()

  await expect(panel(page)).toHaveCount(0)
  await expect(page.getByRole('button', logout)).toHaveCount(0)
  await page.locator('.mast').getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(button(page, 'Twitch')).toBeDisabled()
  await button(page, 'Discord').click()
  await expect(panel(page).locator('h1')).toHaveText(entry.nick)
  await expect(panel(page).locator('.me-squad')).toBeVisible()
  const saved = await page.evaluate(() => ({
    provider: JSON.parse(localStorage.getItem('bazarek.2027.provider')!),
    account: JSON.parse(localStorage.getItem('bazarek.2027.account')!),
    entry: JSON.parse(localStorage.getItem('bazarek.2027.entry')!),
  }))
  expect(saved).toEqual({ ...account, entry })
})

test('cztery puste pola: zero przez cały rok, bez błędów w panelu', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await enter(page, {
    ...account,
    entry: { ...entry, picks: [cash(true), cash(true), cash(false), cash(false)], wild: '', wildId: '' },
  })
  await expect(panel(page).locator('.me-score > strong')).toHaveText('0,00%')
  await expect(panel(page).locator('.me-story')).toContainText('Wszystkie pola są puste')
  await expect(panel(page).locator('.me-cash')).toHaveCount(4)
  for (const month of ['1', '6']) {
    await panel(page).getByRole('slider', { name: 'Miesiąc sezonu' }).fill(month)
    await expect(panel(page).locator('.me-score > strong')).toHaveText('0,00%')
  }
  await expect(panel(page)).not.toContainText(/NaN|undefined|Infinity/)
  expect(errors).toEqual([])
})

test.describe('z ruchem', () => {
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'no-preference' }))

  test('„Odtwórz sezon” przechodzi od stycznia do grudnia i sam się kończy', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-20T12:00:00+01:00') })
    await enter(page, { ...account, entry })
    await page.clock.runFor(1500)
    const slider = panel(page).getByRole('slider', { name: 'Miesiąc sezonu' })
    await panel(page).getByRole('button', { name: 'Odtwórz sezon' }).click()
    await expect(slider).toHaveValue('1')
    await page.clock.runFor(2000)
    const middle = Number(await slider.inputValue())
    expect(middle).toBeGreaterThan(2)
    expect(middle).toBeLessThan(8)
    await page.clock.runFor(8000)
    await expect(slider).toHaveValue('12')
    await expect(panel(page).getByRole('button', { name: 'Odtwórz sezon' })).toBeVisible()
  })

  test('po założeniu konta kurtyna z nickiem odsłania panel', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    await page.locator('.mast .login').first().click()
    await join(page, 'Kick')
    await expect(panel(page).locator('h1')).toHaveText('Gracz_Kick')
    await expect(modal(page)).toBeHidden()
    await page.waitForTimeout(1800)
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await expect(panel(page).getByRole('button', { name: 'Zbuduj skład' })).toBeInViewport()
    expect(errors).toEqual([])
  })
})
