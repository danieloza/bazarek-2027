import { expect, test, type Page } from './base'
import { crews, type Entry } from '../src/model'
import { button, fourStocks, join, modal, pick } from './kreator'
import { exchange, watchCircle } from './cfd.base'
import { clean } from './start.base'

// Strona dla graczy po zamknięciu projektu: sezonu 2027 nie będzie, więc nie ma terminów, wyników ani nagród.
// Skład i karta działają dalej dla zabawy. Widoki z wynikami sprawdzają testy trybu pokazowego (pokaz w base.ts).
const entry: Entry = {
  picks: [
    { symbol: 'CDR', name: 'CD Projekt RED', country: 'PL', market: 'GPW' },
    { symbol: 'XTB', name: 'XTB', country: 'PL', market: 'GPW' },
    { symbol: 'NVDA', name: 'NVIDIA', country: 'US', market: 'Nasdaq' },
    { symbol: 'AAPL', name: 'Apple', country: 'US', market: 'Nasdaq' },
  ],
  nick: 'Gracz_Discord',
  team: 'Franio',
  wild: 'Złoto',
  wildId: 'metal:Au',
  category: 'Metale szlachetne',
  reason: '',
  provider: 'Discord',
  accepted: true,
  lockedAt: '2026-12-14T08:00:00.000Z',
}
const signIn = (page: Page, saved: Entry | null = entry, prefix = 'bazarek.2027.') =>
  page.addInitScript(
    ([e, prefix]) => {
      localStorage.setItem(prefix + 'provider', '"Discord"')
      if (e) localStorage.setItem(prefix + 'entry', JSON.stringify(e))
    },
    [saved, prefix] as const,
  )
const at = (page: Page, time: string) => page.clock.setFixedTime(new Date(time))

test.beforeEach(({ page }) => at(page, '2026-12-26T12:00:00+01:00'))

for (const [when, time] of [
  ['dziś', '2026-12-26T12:00:00+01:00'],
  ['po dawnym starcie', '2027-02-12T12:00:00+01:00'],
])
  test('strona mówi wprost, że sezonu nie będzie, i niczego nie odlicza: ' + when, async ({ page }) => {
    await at(page, time)
    await page.goto('/')
    await expect(page.locator('#kropka h2')).toHaveText('Stawiamy kropkę')
    await expect(page.locator('#kropka')).toContainText('Sezon 2027 na tej stronie się nie odbędzie')
    await expect(page.locator('#ranking .season-line')).toContainText('ranking zostaje na zerze')
    await expect(page.locator('.hero-caption .pill')).toContainText('Zbuduj skład')
    await expect(page.locator('.signup-clock, .rules-clock, .rules-season, .cheque')).toHaveCount(0)
    await clean(page)
  })

test('kropka prowadzi do gry CFD, a kto już gra, wchodzi prosto do niej', async ({ page, context }) => {
  await exchange(context)
  await page.goto('/')
  await page.locator('#kropka').getByRole('button', { name: 'Poznaj grę CFD' }).click()
  await expect(page).toHaveURL(/#cfd$/)
  await signIn(page)
  await page.addInitScript(() =>
    localStorage.setItem(
      'bazarek.2027.cfd.Gracz_Discord',
      JSON.stringify({ accepted: '2026-12-01T10:00:00Z' }),
    ),
  )
  await page.goto('/?gram')
  await page.locator('#kropka').getByRole('button', { name: 'Graj w CFD' }).click()
  await expect(page).toHaveURL(/#cfd-gra$/)
})

test('kropka rozlewa się na cały ekran i odsłania stronę CFD', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const dot = page.locator('.finale-dot')
  await dot.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  // Najazd powiększa kropkę. Playwright czeka, aż stanie, i przewija przy tym stronę, więc czekamy przed pomiarem.
  await dot.hover()
  await dot.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
  const seen = await watchCircle(page, '.finale-dot', '.cfd-splash, .cfd-wait')
  await dot.click()
  await expect(page).toHaveURL(/#cfd$/)
  await expect.poll(seen).toEqual(['rusza z przycisku', 'gotowe'])
  await expect(page.locator('.dip')).toHaveCount(0)
})

test('pusty ranking i porównania pokazują same zera', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.locator('.stage-switch, .sample')).toHaveCount(0)
  await expect(page.locator('.graph .chart-stats strong')).toHaveText('0,00%')
  await expect(page.locator('.gauge-front strong')).toHaveText('0%')

  for (const view of ['Gracze', 'Streamerzy', 'Dzikie karty']) {
    await page.locator('#gracze .tabs').getByRole('button', { name: view, exact: true }).click()
    await expect(page.locator('.podium-card b')).toHaveText(Array(3).fill('Wolne miejsce'))
    await expect(page.locator('#gracze .person')).toHaveCount(0)
    await expect(page.locator('.rank-empty')).toBeVisible()
  }
  await expect(page.locator('#gracze .csv, #gracze .paging')).toHaveCount(0)

  await expect(page.locator('#porownania .cmp-crowd h4 strong')).toHaveText('0')
  await expect(page.locator('#porownania .cmp-people .win')).toHaveCount(0)
  await expect(page.locator('#porownania .cmp-counts button b small').first()).toHaveText('0,00%')

  await expect(page.locator('#spolecznosci .group-name b')).toHaveText(crews)
  await expect(page.locator('#spolecznosci summary > strong')).toHaveCount(0)
  await expect(page.locator('#spolecznosci .winner, #spolecznosci .medal')).toHaveCount(0)
  await clean(page)
  expect(errors).toEqual([])
})

test('pusta lista graczy i team ze społeczności prowadzą do kreatora', async ({ page }) => {
  await page.goto('/')
  await page.locator('.rank-empty button').click()
  await expect(modal(page)).toContainText('GPW')
  await button(page, 'Zamknij').click()
  const team = page.locator('#spolecznosci details').filter({ hasText: 'Nitro' })
  const more = page.locator('#spolecznosci .fold-more')
  if (await more.isVisible()) await more.click()
  await team.locator('summary').click()
  await expect(team).toContainText('Weź ten team do swojego składu.')
  await team.getByRole('button', { name: 'Zagraj w tym teamie' }).click()
  await expect(modal(page)).toBeVisible()
  await button(page, 'Zamknij').click()
  await expect(page.locator('#kropka h3')).toHaveText('Twoja ekipa: Nitro')
})

test('adres z etapem niczego nie podgląda', async ({ page }) => {
  for (const stage of ['trwa', 'final']) {
    await page.goto('/?etap=' + stage)
    await expect(page.locator('#kropka h2')).toHaveText('Stawiamy kropkę')
    await expect(page.locator('#gracze .person')).toHaveCount(0)
  }
})

test('zatwierdzony skład staje w rankingu z zerem, a panel nie udaje sezonu', async ({ page }) => {
  await signIn(page)
  await page.goto('/')
  const row = page.locator('#gracze .person')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Gracz_Discord (Ty)')
  await expect(row.locator('.rank-row > strong')).toHaveText('0,00%')
  await expect(page.locator('.podium-card b')).toHaveText(Array(3).fill('Wolne miejsce'))
  await expect(page.locator('.member-line small').first()).toHaveText('Discord')
  // Klik w wynik, bo na telefonie środek wiersza zajmuje nick, a on prowadzi do profilu. Przycisk leży na całym
  // wierszu, stąd „force”.
  await row.locator('.rank-row > strong').click({ force: true })
  await expect(row.locator('.detail')).toContainText('NVDA 0,00%')
  await clean(page)
  await page.locator('#gracze .tabs').getByRole('button', { name: 'Dzikie karty', exact: true }).click()
  await expect(row).toContainText('Złoto')
  await expect(row.locator('.rank-row > strong')).toHaveText('0,00%')
  const own = page.locator('#spolecznosci details.own')
  await expect(own.locator('.group-name b')).toHaveText('Franio')
  const more = page.locator('#spolecznosci .fold-more')
  if (await more.isVisible()) await more.click()
  await own.locator('summary').click()
  await expect(own).toContainText('To Twoja ekipa.')

  await page.goto('/#panel')
  await expect(page.locator('.me-nick h1')).toHaveText('Gracz_Discord')
  await expect(page.locator('.me-story')).toContainText('Zmienisz go, kiedy chcesz')
  await expect(page.locator('.me-peek, .me-popular')).toHaveCount(0)
  await clean(page)
  // Własny profil prowadzi do panelu, a cudzego jeszcze nie ma.
  await page.goto('/#gracz/Franio')
  await expect(page).toHaveURL(/#ranking$/)
})

test('skład da się zatwierdzić i zmienić także po dawnym terminie', async ({ page }) => {
  await at(page, '2027-02-12T12:00:00+01:00')
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  await clean(page)
  await fourStocks(page)
  await button(page, 'Dalej').click()
  await clean(page)
  await button(page, 'Pomiń').click()
  await expect(modal(page).locator('.team-lead')).toContainText('Jego twarz trafi na Twoją kartę')
  await clean(page)
  await button(page, 'Ortis').click()
  await button(page, 'Dalej').click()
  await join(page, 'Discord')
  await expect(modal(page).locator('.vow')).toContainText('kiedy chcesz')
  await clean(page)
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Zatwierdź skład').click()
  await expect(modal(page).locator('.lineup-head h2')).toHaveText('Skład gotowy')
  await expect(modal(page).locator('.lineup-head')).toContainText('Zmienisz go w swoim panelu, kiedy chcesz')
  await clean(page)

  await button(page, 'Wejdź do swojego panelu').click()
  await page.locator('#panel').getByRole('button', { name: 'Zmień skład' }).click()
  await pick(page, 'PKO')
  for (let i = 0; i < 4; i++) await button(page, 'Dalej').click()
  await button(page, 'Pomiń').click()
  await button(page, 'Dalej').click()
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Zapisz zmiany').click()
  await expect(modal(page).getByRole('heading', { name: 'Zmiany zapisane' })).toBeVisible()
  await expect(modal(page).locator('.lineup .ticket')).toContainText('PKO')
  await clean(page)
})

test('panel bez składu i ze składem nie liczy czasu', async ({ page }) => {
  await signIn(page, null)
  await page.goto('/#panel')
  await expect(page.locator('.me-story')).toHaveText('Konto masz. Teraz złóż skład i zrób swoją kartę.')
  await expect(page.locator('.me-steps')).toContainText('Zmienisz go potem, kiedy chcesz')
  await clean(page)
  await signIn(page)
  await page.goto('/?sklad#panel')
  await expect(page.locator('.me-story')).toHaveText('Skład zatwierdzony. Zmienisz go, kiedy chcesz.')
  await clean(page)
})

test('konto i wybory z wersji pokazowej nie wracają', async ({ page }) => {
  await signIn(page, entry, 'bazarek.27.')
  await page.goto('/')
  await expect(page.locator('#gracze .person')).toHaveCount(0)
  await expect(page.locator('.member-line')).toHaveCount(0)
  await expect(page.locator('#kropka h3')).toHaveText('Wybierz ekipę')
})

test('logowanie mówi wprost, gdzie jest konto, i nie zaprasza streamerów', async ({ page }) => {
  // Adres panelu bez konta sam otwiera logowanie.
  await page.goto('/#panel')
  await expect(modal(page)).toContainText('Strona nie łączy się z platformami i nie prosi o hasło')
  await expect(modal(page)).toContainText('konto i skład zapisują się tylko w tej przeglądarce')
  await expect(modal(page)).not.toContainText(/streamer/i)
  await expect(modal(page).getByRole('textbox')).toHaveCount(0)
  await button(page, 'Discord').click()
  await expect(modal(page)).toContainText('Taki nick dostaniesz na tej stronie')
  await clean(page)
})

test('notowania i mapa pokazują giełdę, a nie symulację', async ({ page }) => {
  await page.goto('/#wykresy')
  await expect(page.locator('#wykresy .hold-name h4')).toBeVisible()
  await expect(page.locator('#wykresy .tabs button')).toHaveText(['Notowania', /Wykres/])
  // Nikt nie gra, więc lista nie powołuje się na wybory graczy.
  await expect(page.locator('#wykresy .stock-count')).toHaveText('Najbardziej znane spółki')
  await page.goto('/#atlas')
  await expect(page.locator('.atlas')).toBeVisible()
  await clean(page)
  await page.goto('/#heatmapa')
  await expect(page.locator('.atlas')).toBeVisible()
  await clean(page)
})
