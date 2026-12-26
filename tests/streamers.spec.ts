import { expect, pokaz, test, type Page } from './base'
import { cash, crews, empty, percent, type Entry } from '../src/model'
import { holdersOf } from '../src/season'
import { growth, months, simulate, teams, type Player } from '../src/simulation'
import { demoAddress, EMAIL, reserved, streamerFor } from '../src/streamers'
import { button, fourStocks, modal } from './kreator'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

const panel = (page: Page) => page.locator('#panel')
const pill = (page: Page) => page.locator('.mast .login').first()
const slider = (page: Page) => panel(page).getByRole('slider', { name: 'Miesiąc sezonu' })
const savedEntry = (page: Page): Promise<Entry> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('bazarek.2027.entry')!))

async function signIn(page: Page, address: string) {
  const toggle = modal(page).getByRole('button', { name: /Jesteś streamerem/ })
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
  await modal(page).getByLabel('Adres e-mail streamera').fill(address)
  await button(page, 'Wyślij link').click()
  await expect(modal(page).locator('.streamer-sent [role=status]')).toHaveText(
    `Jeśli ${address} jest na liście streamerów, czeka tam link do logowania.`,
  )
  await modal(page).getByRole('button', { name: 'Demo: otwórz skrzynkę' }).click()
}

async function openTeam(page: Page, team: string, entry?: Entry) {
  await page.addInitScript(
    (saved) => {
      for (const [key, value] of Object.entries(saved))
        localStorage.setItem('bazarek.2027.' + key, JSON.stringify(value))
    },
    { provider: EMAIL, streamer: team, ...(entry && { entry }) },
  )
  await page.goto('/?etap=final#panel')
  await expect(panel(page).locator('h1')).toContainText(team)
}

async function teamSections(page: Page) {
  for (const name of ['score', 'top', 'extra', 'duel', 'holdings'])
    await expect(panel(page).locator('.captain-' + name)).toBeVisible()
  await expect(panel(page).locator('.captain-top li')).toHaveCount(10)
  await expect(panel(page).locator('.captain-extra li')).toHaveCount(3)
  await expect(panel(page)).toContainText(/symulacja/i)
}

async function noLineup(page: Page) {
  await teamSections(page)
  await expect(panel(page).locator('.me-card .me-empty')).toHaveCount(4)
  await expect(panel(page).getByRole('heading', { name: 'Twój skład' })).toHaveCount(0)
  await expect(panel(page).locator('.me-squad, .me-badges, .captain-holdings .held')).toHaveCount(0)
  await expect(panel(page).locator('.captain-duel [data-better], .captain-duel [data-worse]')).toHaveCount(0)
}

async function privateAddress(page: Page, logs: string[]) {
  const rendered = await panel(page).innerHTML()
  const stored = await page.evaluate(() => JSON.stringify(localStorage))
  for (const text of [rendered, stored, ...logs]) expect(text).not.toMatch(/@streamer\.test/i)
}

async function checkMonth(page: Page, players: Player[], team: string, month: number) {
  await slider(page).fill(String(month))
  const groups = teams(players, month)
  const index = groups.findIndex((g) => g.team === team)
  const score = panel(page).locator('.captain-score')
  await expect(score.locator('[data-score]')).toHaveText(percent(groups[index].value))
  await expect(score.locator('[data-place]')).toHaveText('#' + (index + 1))
  const previous = month > 1 ? teams(players, month - 1).findIndex((g) => g.team === team) : index
  const change = previous - index
  const movement = score.locator('dd').last()
  if (!change) await expect(movement).toHaveText(month === 1 ? '—' : 'Bez zmian')
  else {
    await expect(movement).toContainText(String(Math.abs(change)))
    await expect(movement).toContainText(change > 0 ? 'w górę' : 'w dół')
  }

  const group = players.filter((p) => p.team === team)
  const order = group
    .map((p) => ({ nick: p.nick, result: growth(p.series, month) }))
    .sort((a, b) => b.result - a.result)
  const top = panel(page).locator('.captain-top li')
  const next = panel(page).locator('.captain-extra li')
  await expect(top).toContainText(order.slice(0, 10).map((p) => p.nick))
  await expect(next).toContainText(order.slice(10, 13).map((p) => p.nick))
  const values = top.locator('.captain-value')
  await expect(values).toHaveText(order.slice(0, 10).map((p) => percent(p.result)))
  await expect(next.locator('.captain-gap')).toHaveText(
    order.slice(10, 13).map((p) => (order[9].result - p.result).toFixed(2).replace('.', ',') + ' p.p.'),
  )
  // Średnia z ekranu, po zaokrągleniu każdego gracza, może różnić się o 0,01 p.p.
  const read = (text: string) => Number(text.replace(',', '.').replace('%', ''))
  const hundredths = (text: string) => Math.round(read(text) * 100)
  const sum = (await values.allTextContents()).reduce((s, value) => s + hundredths(value), 0)
  const shown = hundredths(await score.locator('[data-score]').innerText())
  expect(Math.abs(sum - 10 * shown), team + ', ' + months[month - 1]).toBeLessThanOrEqual(10)

  const self = group.find((p) => p.self)
  if (self) {
    const result = (p: Player) => Number(p.series[month].toFixed(2))
    const duel = panel(page).locator('.captain-duel')
    await expect(duel.locator('strong')).toHaveText(percent(result(self)))
    await expect(duel.locator('[data-better]')).toHaveText(
      String(group.filter((p) => result(p) > result(self)).length),
    )
    await expect(duel.locator('[data-worse]')).toHaveText(
      String(group.filter((p) => result(p) < result(self)).length),
    )
    await expect(duel).toContainText(group.sort((a, b) => b.series[month] - a.series[month])[0].nick)
  }
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
})

test('nicki streamerów są zastrzeżone także w przebraniu', () => {
  for (const name of crews) {
    expect(reserved(name), name).toBe(name)
    expect(streamerFor(demoAddress(name)), name).toBe(name)
  }
  for (const fake of [
    'PATIRO',
    'P4tiro',
    'Patiro_TV',
    'the real Delord',
    'D.e.l.o.r.d',
    'Dеlоrd',
    'Mokry5uchar',
  ])
    expect(reserved(fake), fake).toBeTruthy()
  for (const own of ['Gracz_Discord', 'Patryk', 'Delordian', 'Mika_244', 'Nitrogen'])
    expect(reserved(own), own).toBeUndefined()
})

// Oba widoki sprawdzamy względem tej samej tabeli dla wszystkich 144 par team / miesiąc.
test('Społeczności pokazują miejsca i wyniki wszystkich teamów przez cały sezon', async ({ page }) => {
  const players = simulate(null)
  await page.goto('/#spolecznosci')
  const groups = page.locator('#spolecznosci .groups')
  const rows = groups.locator('summary')
  for (let month = 1; month <= 12; month++) {
    if (month > 1) await groups.getByRole('button', { name: 'Następny miesiąc' }).click()
    const table = teams(players, month)
    await expect(rows.locator('.group-name b')).toHaveText(table.map((g) => g.team))
    await expect(rows.locator('.group-no')).toHaveText(table.map((_, i) => String(i + 1).padStart(2, '0')))
    await expect(rows.locator('strong')).toHaveText(table.map((g) => percent(g.value)))
  }
})

for (const team of crews) {
  test('panel streamera, 12 miesięcy i średnia dziesiątki – ' + team, async ({ page }) => {
    const players = simulate(null)
    await openTeam(page, team)
    await noLineup(page)
    const wins = months.map((_, i) => teams(players, i + 1)[0].team === team)
    const candles = panel(page).locator('.captain-chart .me-candle')
    expect(
      await candles.evaluateAll((items) => items.map((item) => item.classList.contains('captain-win'))),
    ).toEqual(wins)
    for (let month = 1; month <= 12; month++) await checkMonth(page, players, team, month)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    ).toBe(true)
  })
}

test('streamer wchodzi e-mailem do panelu i zatwierdza własny skład bez ujawniania adresu', async ({
  page,
}) => {
  const logs: string[] = []
  page.on('console', (message) => logs.push(message.text()))
  page.on('pageerror', (error) => logs.push(error.message))
  await page.goto('/')
  await pill(page).click()
  await signIn(page, 'Patiro@Streamer.test')
  await modal(page).getByRole('button', { name: 'Wejdź jako Patiro' }).click()
  await expect(page).toHaveURL(/#panel$/)
  await expect(modal(page)).toBeHidden()
  await expect(panel(page).locator('h1')).toContainText('Patiro')
  await noLineup(page)
  await privateAddress(page, logs)
  await expect(panel(page).locator('.me-steps button')).toHaveCount(3)
  await expect(panel(page).locator('.me-card')).toContainText('Team Patiro')
  await panel(page).getByRole('button', { name: 'Zbuduj skład' }).click()
  await fourStocks(page)
  await button(page, 'Dalej').click()
  await button(page, 'Pomiń').click()
  await expect(modal(page).locator('.own-team')).toContainText('Patiro')
  await expect(modal(page).locator('.team-card')).toHaveCount(0)
  await button(page, 'Dalej').click()
  await expect(modal(page).locator('.nick')).toContainText('Zastrzeżony nick streamera')
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Zatwierdź skład').click()
  await button(page, 'Wejdź do swojego panelu').click()
  await expect(modal(page)).toBeHidden()
  await teamSections(page)
  const entry = await savedEntry(page)
  expect(entry).toMatchObject({ provider: EMAIL, streamer: true, team: 'Patiro', nick: 'Patiro' })
  expect(entry.picks.map((s) => s.symbol)).toEqual(['CDR', 'XTB', 'NVDA', 'AAPL'])
  const players = simulate(entry)
  const self = players.find((p) => p.self)!
  const mates = players.filter((p) => p.team === entry.team && !p.self)
  const inTopTen =
    months.findIndex(
      (_, i) => mates.filter((p) => growth(p.series, i + 1) > growth(self.series, i + 1)).length < 10,
    ) + 1
  expect(inTopTen).toBeGreaterThan(0)
  await checkMonth(page, players, 'Patiro', inTopTen)
  await expect(panel(page).locator('.captain-top li.self')).toContainText('Patiro')
  await expect(panel(page).locator('.me-stock strong')).toHaveText(
    self.stocks.map((s) => percent(s.series[inTopTen])),
  )
  const holdings = panel(page).locator('.captain-holdings')
  const common = [...holdersOf(players.filter((p) => p.team === entry.team))]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
  const names = common.map(([id]) => id.split(':')[1])
  await expect(holdings.locator('li > b')).toHaveText(names)
  await expect(holdings.locator('li > span:last-child')).toHaveText(
    common.map(([, count]) => new RegExp('^' + count + ' ')),
  )
  const held = names.filter((name) => entry.picks.some((s) => s.symbol === name))
  expect(held.length).toBeGreaterThan(0)
  await expect(holdings.locator('li.held > b')).toHaveText(held)
  await privateAddress(page, logs)

  // Zastępuje swojego symulowanego imiennika, więc nikogo nie przybywa.
  await page.locator('.mast .brand').click()
  await page.goto('/#ranking')
  await expect(page.locator('.paging')).toContainText('300 graczy')
  await page.getByRole('button', { name: 'Streamerzy', exact: true }).click()
  await expect(page.locator('.paging')).toContainText('12 streamerów')
  await page.getByRole('button', { name: /Moje miejsce/ }).click()
  await expect(page.locator('.my-row .rank-row')).toContainText('Patiro (Ty)')
  await pill(page).click()
  await expect(panel(page).locator('.me-squad')).toBeVisible()
  await panel(page).getByRole('button', { name: 'Wyloguj się', exact: true }).click()
  await expect(panel(page)).toHaveCount(0)
  await expect(pill(page)).toContainText('Zaloguj się')
  expect(await savedEntry(page)).toEqual(entry)
  await pill(page).click()
  await signIn(page, demoAddress('Nitro'))
  await expect(modal(page).locator('.streamer-sent')).toContainText('należy do konta Patiro')
  await expect(modal(page).getByRole('button', { name: /Wejdź jako/ })).toHaveCount(0)
  await button(page, 'Zmień adres').click()
  await signIn(page, demoAddress('Patiro'))
  await modal(page).getByRole('button', { name: 'Wejdź jako Patiro' }).click()
  await expect(panel(page).locator('.me-squad')).toBeVisible()
  await expect(panel(page).locator('.me-back')).toContainText('zatwierdzony 20 grudnia 2026')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bazarek.2027.provider')!))).toBe(EMAIL)
  expect(await savedEntry(page)).toEqual(entry)
  await privateAddress(page, logs)
})

test('panel streamera wraca po odświeżeniu, wstecz, dalej i kliknięciu nicka, a rewers wylogowuje', async ({
  page,
}) => {
  await page.goto('/')
  await pill(page).click()
  await signIn(page, demoAddress('Mystek'))
  await modal(page).getByRole('button', { name: 'Wejdź jako Mystek' }).click()
  await expect(panel(page).locator('h1')).toContainText('Mystek')
  await page.reload()
  await expect(panel(page).locator('h1')).toContainText('Mystek')
  await page.locator('.mast .brand').click()
  await expect(page.locator('.hero-caption .pill')).toBeInViewport()
  await page.goBack()
  await expect(panel(page).locator('h1')).toContainText('Mystek')
  await page.goForward()
  await expect(panel(page)).toHaveCount(0)
  await expect(pill(page)).toContainText('Mystek')
  await pill(page).click()
  await panel(page).getByRole('button', { name: 'Dane konta' }).click()
  const back = panel(page).locator('.me-back')
  await expect(back).not.toHaveAttribute('inert', '')
  await expect(back).toContainText('E-mail')
  await expect(back).toContainText('Mystek')
  await expect(back).toContainText('jeszcze nie zatwierdzony')
  await expect(back).not.toContainText('@')
  await back.getByRole('button', { name: 'Wyloguj', exact: true }).click()
  await expect(panel(page)).toHaveCount(0)
  await expect(pill(page)).toContainText('Zaloguj się')
  await page.goto('/#panel')
  await expect(modal(page).getByRole('heading', { name: 'Załóż konto' })).toBeVisible()
  await expect(panel(page)).toHaveCount(0)
})

test('po zamknięciu zapisów streamer bez składu nadal ogląda ekipę bez własnych odznak', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-04T12:00:00+01:00'))
  await openTeam(page, 'Spragno')
  await noLineup(page)
  await expect(panel(page).locator('.me-back')).toContainText('bez składu w sezonie 2027')
  await expect(panel(page).locator('.me-steps')).toHaveCount(0)
  await expect(panel(page).getByRole('button', { name: /zbuduj|dokończ|zatwierdź/i })).toHaveCount(0)
  await checkMonth(page, simulate(null), 'Spragno', 2)
})

test('puste pola streamera dają 0%, pojedynek liczy wyniki narastająco, a team miesięcznie', async ({
  page,
}) => {
  const entry: Entry = {
    ...empty,
    provider: EMAIL,
    team: 'Delord',
    nick: 'Delord',
    streamer: true,
    lockedAt: '2026-12-20T11:00:00Z',
    accepted: true,
    picks: [cash(true), cash(true), cash(false), cash(false)],
  }
  await openTeam(page, entry.team, entry)
  await teamSections(page)
  const players = simulate(entry)
  await expect(panel(page).locator('.me-cash')).toHaveCount(4)
  await expect(panel(page).locator('.captain-holdings .held')).toHaveCount(0)
  // Streamer nie ściga się sam ze sobą, więc odznaki za pokonanie streamera tu nie ma.
  await expect(panel(page).locator('.me-badges li')).toHaveCount(7)
  await expect(panel(page).locator('.me-badges')).not.toContainText('Streamer w tyle')
  for (const month of [1, 7, 12]) {
    await checkMonth(page, players, entry.team, month)
    await expect(panel(page).locator('.me-cash strong')).toHaveText(Array(4).fill('0,00%'))
  }
  await expect(panel(page)).not.toContainText(/NaN|undefined|Infinity/)
})

test('odtworzenie sezonu streamera przechodzi od stycznia do grudnia', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.clock.install({ time: new Date('2026-12-20T12:00:00+01:00') })
  await openTeam(page, 'Nitro')
  await page.clock.runFor(1500)
  const play = panel(page).getByRole('button', { name: 'Odtwórz sezon' })
  await play.click()
  await expect(slider(page)).toHaveValue('1')
  await page.clock.runFor(2000)
  const month = Number(await slider(page).inputValue())
  expect(month).toBeGreaterThan(1)
  expect(month).toBeLessThan(12)
  await page.clock.runFor(9000)
  await expect(slider(page)).toHaveValue('12')
  await expect(play).toBeVisible()
})

test('obcy adres i obcy skład nie wpuszczają na konto streamera', async ({ page }) => {
  await page.goto('/')
  await page.locator('.mast .login').first().click()
  await signIn(page, 'ktos@example.com')
  await expect(modal(page).locator('.streamer-sent')).toContainText('Skrzynka jest pusta')
  await expect(modal(page).getByRole('button', { name: /Wejdź jako/ })).toHaveCount(0)
  await button(page, 'Zmień adres').click()
  await expect(modal(page).getByLabel('Adres e-mail streamera')).toBeVisible()

  // Dopisanie nazwy streamera w pamięci przeglądarki do zwykłego konta nic nie daje.
  await page.evaluate(() => {
    localStorage.setItem('bazarek.2027.provider', '"Discord"')
    localStorage.setItem('bazarek.2027.streamer', '"Patiro"')
  })
  await page.reload()
  await expect(page.locator('.mast .login').first()).toContainText('Gracz_Discord')
})
