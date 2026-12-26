import { expect, test, type Page } from './base'
import { crews, type Entry } from '../src/model'
import { button, modal } from './kreator'
import { clean } from './start.base'

// Strona dla graczy tuż przed startem: bez wymyślonego sezonu, wszyscy mają zero.
// Widoki, które czekają na prawdziwe wyniki, sprawdzają testy trybu pokazowego (pokaz w base.ts).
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

test('gość widzi stronę tuż przed startem: zapisy, puste podium i same zera', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.locator('#zapisy h2')).toHaveText('Startujemy 4 stycznia')
  await expect(page.locator('#ranking .season-line')).toHaveText(
    'Gra rusza 4 stycznia o 9:00, razem z giełdami. Na starcie wszyscy mają zero.',
  )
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
  await expect(page.locator('#spolecznosci summary > strong')).toHaveText(Array(12).fill('0,00%'))
  await expect(page.locator('.cheque')).toContainText('najlepszy team stycznia')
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
  await expect(team).toContainText('Nikt jeszcze nie gra w tym teamie.')
  await team.getByRole('button', { name: 'Zagraj w tym teamie' }).click()
  await expect(modal(page)).toBeVisible()
  await button(page, 'Zamknij').click()
  await expect(page.locator('#zapisy h3')).toHaveText('Grasz dla: Nitro')
})

test('adres z etapem niczego nie podgląda', async ({ page }) => {
  for (const stage of ['trwa', 'final']) {
    await page.goto('/?etap=' + stage)
    await expect(page.locator('#zapisy h2')).toHaveText('Startujemy 4 stycznia')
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
  await expect(own).toContainText('Grasz w tym teamie.')

  await page.goto('/#panel')
  await expect(page.locator('.me-nick h1')).toHaveText('Gracz_Discord')
  await expect(page.locator('.me-story')).toContainText('Do końca 30 grudnia możesz go jeszcze zmienić')
  await expect(page.locator('.me-peek, .me-popular')).toHaveCount(0)
  await clean(page)
  // Własny profil prowadzi do panelu, a cudzego jeszcze nie ma.
  await page.goto('/#gracz/Franio')
  await expect(page).toHaveURL(/#ranking$/)
})

test('między końcem zapisów a startem skład czeka zamknięty', async ({ page }) => {
  await at(page, '2027-01-02T12:00:00+01:00')
  await signIn(page)
  await page.goto('/')
  await expect(page.locator('#zapisy')).toContainText('Składy są zamknięte')
  await clean(page)
  await page.goto('/#panel')
  await expect(page.locator('.me-story')).toContainText('Skład zamknięty na cały rok')
  await clean(page)
})

test('po starcie bez wyników strona dalej niczego nie zmyśla', async ({ page }) => {
  await at(page, '2027-02-12T12:00:00+01:00')
  await signIn(page)
  await page.goto('/')
  await expect(page.locator('#zapisy h2')).toHaveText('Gramy od 4 stycznia')
  await expect(page.locator('.signup-clock')).toHaveCount(0)
  await expect(page.locator('#ranking .season-line')).toHaveText(
    'Gra trwa od 4 stycznia. Pierwsze wyniki pojawią się tutaj, gdy je policzymy.',
  )
  await expect(page.locator('#gracze .rank-row > strong')).toHaveText('0,00%')
  // Start już był, więc nic go nie zapowiada.
  await expect(page.locator('main')).not.toContainText(/ruszą 4\s+stycznia|po starcie/)
  await clean(page)
  await page.goto('/#panel')
  await expect(page.locator('.me-story')).toHaveText(
    'Gra trwa. Skład jest zamknięty na cały rok i liczy się od ceny otwarcia giełd 4 stycznia.',
  )
  await expect(page.locator('.rules-clock')).toHaveCount(0)
  // Bez przycisku i odliczania wejście do CFD stoi od lewej, równo z tekstem.
  const left = (selector: string) =>
    page.locator(selector).evaluate((node) => Math.round(node.getBoundingClientRect().left))
  expect(await left('.me-cfd')).toBe(await left('.me-story'))
  await clean(page)
})

test('gość po starcie nie widzi zaproszenia do zapisów', async ({ page }) => {
  await at(page, '2027-01-12T12:00:00+01:00')
  await page.goto('/')
  await expect(page.locator('#gracze .rank-empty')).toBeVisible()
  await expect(page.locator('#gracze .rank-empty button')).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText(/ruszą 4\s+stycznia|po starcie|Zbuduj skład|Zagraj/)
  await clean(page)
})

test('konto i wybory z wersji pokazowej nie wracają', async ({ page }) => {
  await signIn(page, entry, 'bazarek.27.')
  await page.goto('/')
  await expect(page.locator('#gracze .person')).toHaveCount(0)
  await expect(page.locator('.member-line')).toHaveCount(0)
  await expect(page.locator('#zapisy h3')).toHaveText('Dla kogo grasz?')
})

test('logowanie mówi wprost, gdzie jest konto, a streamer nie wejdzie bez linku', async ({ page }) => {
  // Adres panelu bez konta sam otwiera logowanie.
  await page.goto('/#panel')
  await expect(modal(page)).toContainText('konto i skład zapisują się tylko w tej przeglądarce')
  await button(page, 'Jesteś streamerem? Wejdź przez e-mail').click()
  await expect(modal(page)).toContainText(
    'Link do logowania wyślemy na adres, który masz podany u organizatora',
  )
  await expect(modal(page).getByRole('textbox')).toHaveCount(0)
  await button(page, 'Discord').click()
  await expect(modal(page)).toContainText('Nick weźmiemy z Twojego konta Discord')
  await clean(page)
})

test('notowania i mapa pokazują giełdę, a nie symulację', async ({ page }) => {
  await page.goto('/#wykresy')
  await expect(page.locator('#wykresy .hold-name h4')).toBeVisible()
  await expect(page.locator('#wykresy .tabs button')).toHaveText(['Notowania', /Wykres/])
  // Nikt jeszcze nie gra, więc lista nie powołuje się na wybory graczy.
  await expect(page.locator('#wykresy .stock-count')).toHaveText('Najbardziej znane spółki')
  await page.goto('/#atlas')
  await expect(page.locator('.atlas')).toBeVisible()
  await clean(page)
  await page.goto('/#heatmapa')
  await expect(page.locator('.atlas')).toBeVisible()
  await clean(page)
})
