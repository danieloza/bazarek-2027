import { expect, pokaz, test, type Page } from './base'
import { crews, percent, type Entry } from '../src/model'
import { rankPlayers } from '../src/rank'
import { simulate, teams } from '../src/simulation'
import { button, fourStocks, join, modal } from './kreator'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

const entry: Entry = {
  picks: [
    { symbol: 'CDR', name: 'CD Projekt RED', country: 'PL', market: 'GPW' },
    { symbol: 'XTB', name: 'XTB', country: 'PL', market: 'GPW' },
    { symbol: 'NVDA', name: 'NVIDIA', country: 'US', market: 'Nasdaq' },
    { symbol: 'AAPL', name: 'Apple', country: 'US', market: 'Nasdaq' },
  ],
  nick: 'Gracz_Discord',
  team: 'Franio',
  wild: '',
  category: '',
  reason: '',
  provider: 'Discord',
  accepted: true,
  lockedAt: '2026-12-14T08:00:00.000Z',
}
const signIn = (page: Page, saved: Entry | null) =>
  page.addInitScript((e) => {
    localStorage.setItem('bazarek.2027.provider', '"Discord"')
    if (e) localStorage.setItem('bazarek.2027.entry', JSON.stringify(e))
  }, saved)
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
const at = (page: Page, time: string) => page.clock.setFixedTime(new Date(time))
const switcher = (page: Page, name: string) =>
  page
    .getByRole('group', { name: 'Podgląd etapu sezonu' })
    .filter({ visible: true })
    .getByRole('button', { name })

test.beforeEach(({ page }) => at(page, '2026-12-20T12:00:00+01:00'))

test('grudzień: odliczanie, zapisy i przykładowe wyniki, a strona przełącza się sama', async ({ page }) => {
  await page.goto('/')
  // Od 20 grudnia w południe do końca 30 grudnia.
  await expect(page.locator('.signup-clock b')).toHaveText(['10', '12', '00', '00'])
  await expect(page.locator('#zapisy')).toContainText('Zapisy i zmiany do 30 grudnia')
  await expect(page.locator('#zapisy li')).toHaveCount(crews.length)
  // Pieczątka stoi przy rankingu, porównaniach i społecznościach.
  await expect(page.locator('.sample')).toHaveText(Array(3).fill('Przykładowy sezon'))
  await expect(page.locator('#ranking .season-line')).toContainText('Gracze i wyniki są wymyślone')
  await expect(page.locator('.rules-clock')).toHaveCount(0)
  expect(await fits(page)).toBe(true)

  await at(page, '2026-12-30T23:59:59+01:00')
  await expect(page.locator('.signup-clock b')).toHaveText(['00', '00', '00', '01'])
  // 31 grudnia składy są już zamknięte, a licznik czeka na otwarcie giełd w poniedziałek 4 stycznia o 9:00.
  await at(page, '2026-12-31T00:00:00+01:00')
  await expect(page.locator('#zapisy')).toContainText('Składy są zamknięte')
  await expect(page.locator('.signup-clock')).toHaveAttribute(
    'aria-label',
    /^Do startu gry: 4 dni i 9 godz\.$/,
  )
  await expect(page.locator('.signup-clock b')).toHaveText(['04', '09', '00', '00'])
  await expect(page.locator('.hero-caption .pill')).toContainText('Zapisy zamknięte')
  await at(page, '2027-01-04T08:59:59+01:00')
  await expect(page.locator('.signup-clock b')).toHaveText(['00', '00', '00', '01'])
  await at(page, '2027-01-04T09:00:00+01:00')
  await expect(page.locator('#zapisy')).toHaveCount(0)
  await expect(page.locator('.sample')).toHaveCount(0)
  await expect(page.locator('#ranking .season-line')).toContainText('Styczeń 2027')
  await expect(page.locator('#ranking .season-line .now')).toHaveCount(1)
  await expect(page.locator('#ranking .season-line .past')).toHaveCount(0)
})

test('sezon zmienia miesiąc o polskiej północy, także w czasie letnim, i kończy się 1 stycznia', async ({
  page,
}) => {
  const line = page.locator('#ranking .season-line')
  for (const [time, text] of [
    ['2027-03-31T23:59:59+02:00', 'Marzec 2027'],
    ['2027-04-01T00:00:00+02:00', 'Kwiecień 2027'],
    ['2027-10-31T23:59:59+01:00', 'Październik 2027'],
    ['2027-11-01T00:00:00+01:00', 'Listopad 2027'],
    ['2027-12-31T23:59:59+01:00', 'Grudzień 2027'],
    ['2028-01-01T00:00:00+01:00', 'Koniec sezonu 2027'],
  ]) {
    await at(page, time)
    await page.goto('/')
    await expect(line).toContainText(text)
  }
})

test('przełącznik pokazuje etapy, a w trakcie sezonu nie ma wyników z przyszłości', async ({ page }) => {
  const players = simulate(null)
  await page.goto('/?etap=przed#zapisy')
  await switcher(page, 'W trakcie').click()
  await expect(page).toHaveURL(/\?etap=trwa#zapisy$/)
  await expect(page.locator('#ranking')).toBeInViewport()
  const line = page.locator('#ranking .season-line')
  await expect(line).toContainText('Czerwiec 2027')
  await expect(line.locator('.past')).toHaveCount(5)
  const first = page.locator('.person .rank-row').first()
  for (const month of [6, 12]) {
    if (month === 12) {
      await switcher(page, 'Finał').click()
      await expect(line).toContainText('Koniec sezonu 2027')
    }
    const { player, score } = rankPlayers(players, false, month)[0]
    await expect(first).toContainText(player.nick)
    await expect(first.locator('strong')).toHaveText(percent(score))
    const groups = page.locator('#spolecznosci .groups')
    if (month === 6) {
      await groups.getByRole('button', { name: /^Miesiąc rywalizacji: Czerwiec/ }).click()
      await expect(groups.getByRole('option')).toHaveCount(6)
      await page.keyboard.press('Escape')
      await expect(page.locator('#spolecznosci .charity')).toContainText('Cel wybierze')
      await expect(groups.locator('summary strong').first()).toHaveText(percent(teams(players, 6)[0].value))
    }
    // Oś ma zawsze cały rok, ale suwak nie wchodzi na miesiące, których jeszcze nie było.
    await page.locator('.graph input[type=range]').press('End')
    await expect(page.locator('.graph input[type=range]')).toHaveValue(String(month))
  }
  // Odświeżenie zostaje na wybranym etapie.
  await page.reload()
  await expect(line).toContainText('Koniec sezonu 2027')
  await switcher(page, 'Przed startem').click()
  await expect(page.locator('#zapisy')).toBeInViewport()
  await expect(page.locator('.sample')).toHaveCount(3)
})

test('klik w team prowadzi do kreatora z wybraną ekipą, a zatwierdzony skład ją blokuje', async ({
  page,
}) => {
  await page.goto('/#zapisy')
  const signup = page.locator('#zapisy')
  await expect(signup).toContainText('Dla kogo grasz?')
  await signup.getByRole('button', { name: 'Nitro' }).click()
  await fourStocks(page)
  await button(page, 'Dalej').click()
  await button(page, 'Pomiń').click()
  await expect(modal(page).locator('.team-card[aria-pressed=true]')).toContainText('Nitro')
  await button(page, 'Zamknij').click()
  await expect(signup).toContainText('Grasz dla: Nitro')
  await expect(signup.getByRole('button', { name: 'Nitro' })).toHaveAttribute('aria-pressed', 'true')

  await signIn(page, entry)
  await page.reload()
  await expect(signup).toContainText('Grasz dla: Franio')
  await expect(signup).toContainText('Twój skład jest zatwierdzony')
  // Zostaje przełącznik etapów i wejście do składu.
  await expect(signup.locator('li button')).toHaveCount(0)
})

test('panel przed startem nie udaje wyników, a w trakcie kończy się na bieżącym miesiącu', async ({
  page,
}) => {
  await signIn(page, entry)
  await page.goto('/#panel')
  const panel = page.locator('#panel')
  await expect(panel.locator('h1')).toHaveText('Gracz_Discord')
  await expect(panel.locator('.me-score')).toHaveCount(0)
  await expect(panel.locator('.me-go .rules-clock b')).toHaveText(['10', '12', '00', '00'])
  await expect(panel).not.toContainText(/[+-]\d+,\d\d%/)
  await panel.locator('.me-peek').click()
  await expect(panel.locator('.me-score')).toBeVisible()
  await expect(panel.locator('.sample')).toBeVisible()
  await panel.getByRole('button', { name: 'Wróć do panelu' }).click()
  await expect(panel.locator('.me-score')).toHaveCount(0)
  expect(await fits(page)).toBe(true)

  await page.goto('/?etap=trwa#panel')
  const self = simulate(entry).find((p) => p.self)!
  await expect(panel.locator('.me-score > strong')).toHaveText(percent(self.series[6]))
  const slider = panel.getByRole('slider', { name: 'Miesiąc sezonu' })
  await expect(slider).toHaveValue('6')
  await slider.press('End')
  await expect(slider).toHaveValue('6')
  await expect(panel.getByRole('button', { name: 'Twój rok' })).toHaveCount(0)
  expect(await fits(page)).toBe(true)
})

test('po zatwierdzeniu od razu można pokazać kartę ze składem, jeszcze bez wyniku', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  await fourStocks(page)
  await button(page, 'Dalej').click()
  await button(page, 'Pomiń').click()
  await button(page, 'Ortis').click()
  await button(page, 'Dalej').click()
  await join(page, 'Discord')
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Zatwierdź skład').click()
  const lineup = modal(page).locator('.lineup')
  await expect(lineup.getByRole('heading')).toHaveText('Wchodzisz do gry')
  await expect(lineup.locator('.lineup-seal')).toBeVisible()
  await expect(lineup.locator('.ticket > div')).toHaveCount(5)
  await button(page, 'Udostępnij kartę').click()
  const share = page.getByRole('dialog', { name: 'Udostępnij kartę' })
  await expect(share.locator('img.share-preview')).toHaveAttribute('src', /^blob:/)
  await expect(share.getByRole('button', { name: 'Wynik' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(share).toHaveCount(0)
  await expect(button(page, 'Udostępnij kartę')).toBeFocused()
  // Przy następnym otwarciu to już zwykły podgląd, bez fety.
  await button(page, 'Zamknij').click()
  await page.locator('.hero-caption .pill').click()
  await expect(lineup.getByRole('heading')).toHaveText('Twój skład')
  await expect(lineup.locator('.lineup-seal i')).toHaveCount(0)
})

test('wykres w kreatorze ładuje TradingView dopiero po kliknięciu i pozwala od razu wybrać', async ({
  page,
}) => {
  const asked: string[] = []
  await page.route(/tradingview\.com/, (route) => {
    asked.push(route.request().url())
    return route.abort()
  })
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  // Z katalogiem wczytuje się też notowanie na stronie pod spodem. Liczą się tylko pytania z kreatora.
  await expect(page.locator('#wykresy .asset-quote')).toContainText('Nie udało się wczytać')
  const before = asked.length
  await modal(page).getByRole('textbox').fill('XTB')
  await modal(page).locator('.stock-list button').first().hover()
  const look = button(page, 'Wykres XTB')
  await expect(look).toBeVisible()
  expect(asked.slice(before)).toEqual([])
  await look.click()
  const chart = modal(page).getByRole('group', { name: 'Wykres XTB' })
  await expect(chart).toBeVisible()
  await expect.poll(() => asked.length).toBeGreaterThan(before)
  // Escape zamyka sam wykres. Kreator i szukanie zostają.
  await page.keyboard.press('Escape')
  await expect(chart).toHaveCount(0)
  await expect(look).toBeFocused()
  await expect(modal(page).getByRole('textbox')).toHaveValue('XTB')
  await look.click()
  await button(page, 'Wybierz').click()
  await expect(chart).toHaveCount(0)
  await expect(modal(page).locator('.pick-slots .filled')).toHaveCount(1)
  await look.click()
  await expect(chart).toContainText('Wybrana')
  expect(await modal(page).evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true)
})

test('telefon: główny przycisk w nagłówku i zwinięte długie listy', async ({ page, isMobile }) => {
  await page.goto('/')
  const cta = page.locator('.mast button.extra')
  await expect(cta).toHaveCount(0)
  await page.goto('/#ranking')
  await expect(cta).toBeVisible()
  await expect(cta).toHaveText(/Zbuduj skład/)
  const rows = page.locator('.person').filter({ visible: true })
  const crewsShown = page.locator('#spolecznosci .groups details').filter({ visible: true })
  const table = page.locator('.cmp-picks table')
  const bars = page.locator('.cmp-people')
  if (!isMobile) {
    await expect(page.locator('.fold-more').filter({ visible: true })).toHaveCount(0)
    await expect(rows).toHaveCount(10)
    await expect(crewsShown).toHaveCount(12)
    await expect(table).toBeVisible()
    await expect(bars).toBeVisible()
    return
  }
  // Konto zostaje samą ikoną, ale czytnik dalej zna jego nazwę.
  const account = page.locator('.mast').getByRole('button', { name: 'Zaloguj się' })
  expect((await account.boundingBox())!.width).toBeLessThan(48)
  await expect(rows).toHaveCount(5)
  await page.getByRole('button', { name: 'Pokaż całą dziesiątkę' }).click()
  await expect(rows).toHaveCount(10)
  await expect(crewsShown).toHaveCount(5)
  await page.getByRole('button', { name: 'Pokaż wszystkie teamy (12)' }).click()
  await expect(crewsShown).toHaveCount(12)
  for (const [box, hidden] of [
    ['.cmp-picks', table],
    ['.cmp-distribution', bars],
  ] as const) {
    await expect(hidden).toBeHidden()
    await page.locator(box).getByRole('button', { name: 'Pokaż' }).click()
    await expect(hidden).toBeVisible()
  }
  expect(await fits(page)).toBe(true)
  await cta.click()
  await expect(modal(page).locator('.builder')).toBeVisible()
})

test('pierwszy kadr widać bez kodu strony, ale nie przy linku do sekcji', async ({ page }) => {
  await page.route(/\/(src\/main\.tsx|assets\/index-[\w-]+\.js)/, (route) => route.abort())
  await page.goto('/')
  await expect(page.locator('#root .backdrop')).toContainText('BAZAREK')
  await expect
    .poll(() => page.locator('#root .poster').evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(0)
  await page.goto('about:blank')
  await page.goto('/#ranking')
  await expect(page.locator('#root > *')).toHaveCount(0)
})

test('przełącznik etapów nie ma kropek', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.stage-tabs button').first()).toBeAttached()
  await expect(page.locator('.stage-tabs i')).toHaveCount(0)
})

test('karty teamów wjeżdżają ze stroną i reagują na najechanie także po zatwierdzeniu składu', async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await at(page, '2026-12-20T12:00:00+01:00')
  await signIn(page, entry)
  await page.goto('/?etap=przed#zapisy')
  const cards = page.locator('.signup-teams li')
  await expect(cards.first().locator('> span')).toBeAttached()
  const supported = await page.evaluate(() => CSS.supports('animation-timeline: view()'))
  // Karta tuż pod dolną krawędzią ekranu, a potem cała na ekranie.
  const place = (edge: number) =>
    cards.first().evaluate((el, edge) => {
      scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight + edge, behavior: 'instant' })
    }, edge)
  const opacity = () => cards.first().evaluate((el) => Number(getComputedStyle(el).opacity))
  if (supported) {
    await place(-120)
    await expect.poll(opacity).toBe(0)
  }
  await place(300)
  await expect.poll(opacity).toBe(1)
  if (isMobile) return
  await cards.nth(1).hover()
  await expect
    .poll(() => cards.nth(1).evaluate((el) => getComputedStyle(el.firstElementChild!).translate))
    .toBe('0px -7px')
})

test('skróty w rankingu dojeżdżają do celu i podświetlają go', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/?etap=final#ranking')
  const quick = page.locator('.rank-quick a')
  await quick.filter({ hasText: 'Znajdź gracza' }).click()
  await expect(page.locator('.quick-candles i')).toHaveCount(4)
  await expect(page.locator('.tools .lookup')).toHaveClass(/arrived/)
  await expect(page.locator('#nick-search')).toBeFocused()
  await expect(page.locator('#nick-search')).toBeInViewport()
  await expect(page).toHaveURL(/#gracze$/)
  await expect(page.locator('.quick-candles')).toHaveCount(0)
  await page.evaluate(() => document.querySelector('#ranking')!.scrollIntoView({ behavior: 'instant' }))
  await quick.filter({ hasText: 'Porównania' }).click()
  await expect(page.locator('#porownania h2')).toHaveClass(/arrived/)
  await expect(page.locator('#porownania h2')).toBeInViewport()
  await expect(page).toHaveURL(/#porownania$/)
})
