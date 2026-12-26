import { test, expect, pokaz, type Page } from './base'
import type { Entry } from '../src/model'
import { button, fourStocks, join, modal, pick } from './kreator'

// Terminy ma tylko tryb pokazowy: zapisy i zmiany trwają tam do końca 30 grudnia 2026 czasu polskiego.
// Strona dla graczy nie ma sezonu, więc skład zmienia się w niej zawsze (start.spec.ts).
test.use({ baseURL: pokaz })
const before = '2026-12-30T23:58:00+01:00'
const after = '2026-12-31T00:00:00+01:00'
const saved = (page: Page) => page.evaluate(() => localStorage.getItem('bazarek.2027.entry'))
const parsed = async (page: Page) => JSON.parse((await saved(page)) ?? 'null') as Entry | null

async function start(page: Page, time = before) {
  await page.clock.setFixedTime(new Date(time))
  await page.goto('/')
}
async function toReview(page: Page, stocks?: string[]) {
  await page.locator('.hero-caption .pill').click()
  await fourStocks(page, stocks)
  await button(page, 'Dalej').click()
  await button(page, 'Kruszce').click()
  await button(page, 'Au Złoto').click()
  await button(page, 'Dalej').click()
  await button(page, 'Ortis').click()
  await button(page, 'Dalej').click()
  await expect(modal(page).getByRole('heading', { name: 'Sprawdź i zatwierdź' })).toBeVisible()
  // Druga karta widzi konto założone w pierwszej i tylko się loguje.
  if (await modal(page).getByRole('heading', { name: 'Załóż konto i zatwierdź' }).isVisible())
    await join(page, 'Discord')
  else await button(page, 'Discord').click()
  await expect(modal(page).locator('.nick')).toContainText('Gracz_Discord')
}
async function confirm(page: Page) {
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Zatwierdź skład').click()
  await expect(modal(page).getByRole('heading', { name: 'Wchodzisz do gry' })).toBeVisible()
}
// Okno zatwierdzonego składu. Zmiana składu do 30 grudnia (change) jest tylko w panelu, nie w tym oknie.
async function expectLocked(page: Page, nick = 'Gracz_Discord', change = true) {
  await expect(
    modal(page).getByRole('heading', { name: /^(Wchodzisz do gry|Zmiany zapisane|Twój skład)$/ }),
  ).toBeVisible()
  await expect(modal(page).locator('.lineup-head')).toContainText(nick)
  await expect(modal(page).locator('.builder')).toHaveCount(0)
  await expect(modal(page).getByRole('textbox')).toHaveCount(0)
  // Zamknięcie okna, udostępnienie karty i wejście do panelu.
  await expect(modal(page).getByRole('button')).toHaveCount(3)
  await expect(button(page, 'Udostępnij kartę')).toHaveCount(1)
  await expect(button(page, 'Zmień skład')).toHaveCount(0)
  await expect(button(page, 'Wejdź do swojego panelu')).toHaveCount(1)
  await expect(modal(page).getByRole('link')).toHaveText(['Zobacz ranking'])
  await expect(modal(page).locator('.lineup-head')).toContainText(
    change ? 'Do końca 30 grudnia zmienisz go w swoim panelu' : 'Skład jest zamknięty na cały sezon',
  )
  await button(page, 'Zamknij').click()
}
// Zmiana składu zaczyna się w panelu gracza.
async function editInPanel(page: Page) {
  await page.goto('/#panel')
  await page.locator('#panel').getByRole('button', { name: 'Zmień skład' }).click()
  await expect(modal(page).locator('.slot.filled').first()).toBeVisible()
}
async function logout(page: Page) {
  await page.locator('.mast .login').first().click()
  await page.getByRole('button', { name: 'Dane konta' }).click()
  await page.getByRole('button', { name: 'Wyloguj', exact: true }).click()
  await expect(page.locator('.mast').getByRole('button', { name: 'Zaloguj się' })).toBeVisible()
}

test('przed zatwierdzeniem widać cały skład i można wrócić do wyboru', async ({ page }) => {
  await start(page)
  await toReview(page)
  const review = modal(page).locator('.review')
  await expect(review.locator('.ticket > div')).toHaveCount(6)
  await expect(review).toContainText('Złoto')
  await expect(review).toContainText('Gracz_Discord')
  await expect(review).toContainText('Ortis')
  await expect(review).toContainText('Do końca 30 grudnia możesz zmienić spółki, dziką kartę i team')
  await expect(review).toContainText('od ceny otwarcia giełdy 4 stycznia 2027, takiej samej dla wszystkich')
  await expect(button(page, 'Zatwierdź skład')).toBeDisabled()
  expect(await saved(page)).toBeNull()

  const first = modal(page).locator('.review .ticket b').first()
  const old = await first.innerText()
  await button(page, '1 Spółki').click()
  await modal(page).locator('.slot').first().click()
  await modal(page).locator('.stock-list button:not(:disabled)').nth(3).click()
  for (let i = 0; i < 4; i++) await button(page, 'Dalej').click()
  await button(page, '4 Zatwierdź').click()
  await expect(first).not.toHaveText(old)

  // Zgoda dotyczy tego, co widać, więc po powrocie trzeba ją dać od nowa.
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Wstecz').click()
  await button(page, 'Dalej').click()
  await expect(modal(page).getByRole('checkbox')).not.toBeChecked()

  // Zamknięcie okna przed zatwierdzeniem niczego nie przesądza.
  await button(page, 'Zamknij').click()
  await page.reload()
  await expect(page.locator('.hero-caption .pill')).toContainText('Zbuduj skład')
  expect(await saved(page)).toBeNull()
})

test('dwuklik w „Dalej” nie zatwierdza składu', async ({ page }) => {
  await start(page)
  await toReview(page)
  await button(page, 'Wstecz').click()
  await button(page, 'Dalej').dblclick()
  await expect(modal(page).locator('.review')).toBeVisible()
  expect(await saved(page)).toBeNull()
})

test('do końca 30 grudnia skład można zmienić, a nick i konto zostają', async ({ page }) => {
  await start(page)
  await toReview(page)
  await confirm(page)
  const first = await parsed(page)
  await expect(modal(page).locator('.lineup-head')).toContainText(
    'Do końca 30 grudnia zmienisz go w swoim panelu',
  )
  await expect(button(page, 'Zmień skład')).toHaveCount(0)
  await button(page, 'Zamknij').click()

  // Panel prowadzi do zmian i liczy czas na nie.
  const panel = page.locator('#panel')
  await page.goto('/#panel')
  await expect(panel.locator('.me-story').first()).toContainText(
    'Do końca 30 grudnia możesz go jeszcze zmienić',
  )
  await expect(panel.locator('.me-go')).toContainText('Na zmiany zostało')
  await editInPanel(page)
  // Kreator zaczyna od zatwierdzonego składu.
  await expect(modal(page).locator('.slot.filled')).toHaveCount(4)
  await expect(modal(page).locator('.slot').first()).toContainText('CDR')
  await pick(page, 'PKO')
  for (let i = 0; i < 4; i++) await button(page, 'Dalej').click()
  await expect(modal(page).getByRole('heading', { name: 'Dzika karta' })).toBeVisible()
  await button(page, 'Dalej').click()
  await button(page, 'Nitro').click()
  await button(page, 'Dalej').click()
  await expect(modal(page).getByRole('heading', { name: 'Sprawdź zmiany' })).toBeVisible()
  await expect(modal(page).locator('.nick')).toContainText('Gracz_Discord')
  await expect(button(page, 'Zapisz zmiany')).toBeDisabled()
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Zapisz zmiany').click()
  await expect(modal(page).getByRole('heading', { name: 'Zmiany zapisane' })).toBeVisible()
  await expect(modal(page).locator('.lineup-seal i').first()).toBeAttached()
  const ticket = modal(page).locator('.lineup .ticket')
  await expect(ticket).toContainText('PKO')
  await expect(ticket).not.toContainText('CDR')
  await expect(ticket).toContainText('Nitro')
  await expect(ticket).toContainText('Złoto')

  const second = (await parsed(page))!
  expect(second.picks.map((p) => p.symbol)).toEqual(['PKO', 'XTB', 'NVDA', 'AAPL'])
  expect(second.team).toBe('Nitro')
  expect(second.nick).toBe(first!.nick)
  expect(second.provider).toBe('Discord')
  await expectLocked(page)

  // Porzucona zmiana niczego nie rusza, a okno wraca do zatwierdzonego składu.
  await editInPanel(page)
  await expect(modal(page).locator('.slot').first()).toContainText('PKO')
  await pick(page, 'KGH')
  await button(page, 'Zamknij').click()
  expect(await parsed(page)).toEqual(second)
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  await expect(modal(page).locator('.lineup .ticket')).toContainText('PKO')
  await expectLocked(page)
})

test('od 31 grudnia żadne wejście nie prowadzi do zmian', async ({ page, isMobile }) => {
  await start(page)
  await toReview(page)
  await confirm(page)
  const entry = await saved(page)
  await expectLocked(page)

  // Rozpoczęta zmiana kończy się razem z terminem, bez zapisu.
  await editInPanel(page)
  await pick(page, 'PKO')
  await page.clock.setFixedTime(new Date(after))
  await expect(modal(page).locator('.builder')).toHaveCount(0)
  await expectLocked(page, 'Gracz_Discord', false)
  expect(await saved(page)).toBe(entry)
  await page.goto('/')

  const menu = async () => {
    if (isMobile) await page.getByRole('button', { name: 'Menu', exact: true }).click()
  }
  const check = async () => {
    await page.locator('.hero-caption .pill').click()
    await expectLocked(page, 'Gracz_Discord', false)
    if (isMobile) {
      await menu()
      await page.locator('.mast nav').getByRole('button', { name: 'Mój skład' }).click()
      await expectLocked(page, 'Gracz_Discord', false)
    }
    await expect(page.locator('.wild-promo')).not.toContainText(/zmień|dodaj/i)
    await page.locator('.wild-promo .pill').click()
    await expectLocked(page, 'Gracz_Discord', false)
    await page.locator('.community-header .pill').click()
    await expectLocked(page, 'Gracz_Discord', false)
    await page.locator('#zasady .pill').click()
    await expectLocked(page, 'Gracz_Discord', false)
    await page.locator('.mast .extra').click()
    await expectLocked(page, 'Gracz_Discord', false)
    await page.evaluate(() => scrollTo(0, 0))
  }
  await check()
  await page.reload()
  await check()
  await page.goto('/#panel')
  await expect(page.locator('#panel h1')).toHaveText('Gracz_Discord')
  await expect(page.locator('#panel .me-story').first()).toContainText('Skład zamknięty na cały rok')
  await expect(page.locator('#panel .me-go')).toContainText('Do startu gry')
  await expect(page.locator('#panel').getByRole('button', { name: /zmień|edytuj|usuń/i })).toHaveCount(0)
  expect(await saved(page)).toBe(entry)
})

test('po wylogowaniu strona nie zdradza składu, a po zalogowaniu skład wraca', async ({ page }) => {
  await start(page)
  await toReview(page)
  await confirm(page)
  const entry = await saved(page)
  await button(page, 'Zamknij').click()
  await expect(page.locator('#zapisy h3')).toHaveText('Grasz dla: Ortis')

  const anonymous = async () => {
    await expect(page.locator('.mast').getByRole('button', { name: 'Zaloguj się' })).toBeVisible()
    await expect(page.locator('.hero-caption .pill')).toContainText('Zbuduj skład')
    await expect(page.locator('#zapisy h3')).toHaveText('Dla kogo grasz?')
    await expect(page.locator('#zapisy')).not.toContainText('Twój skład')
    await expect(page.locator('#zapisy li button[aria-pressed=true]')).toHaveCount(0)
    await expect(page.locator('.wild-promo')).not.toContainText('Złoto')
    await expect(page.locator('.wild-promo')).not.toContainText('Twoja dzika karta')
    // Kreator gościa zaczyna od pustego składu.
    await page.locator('.hero-caption .pill').click()
    await expect(modal(page).locator('.slot.filled')).toHaveCount(0)
    await expect(modal(page).locator('.count')).toContainText('0/4')
    await button(page, 'Zamknij').click()
  }
  await logout(page)
  await page.locator('.mast .brand').click()
  await anonymous()
  await page.reload()
  await anonymous()
  expect(await saved(page)).toBe(entry)

  // Skład należy do konta Discord i tylko ono go odsłania.
  await page.locator('.mast').getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(modal(page)).toContainText('przypisany do konta Discord')
  await expect(modal(page)).not.toContainText('Zobacz swój skład')
  for (const name of ['Twitch', 'Kick', 'YouTube']) await expect(button(page, name)).toBeDisabled()
  await button(page, 'Discord').click()
  await expect(page.locator('#panel h1')).toHaveText('Gracz_Discord')
  await expect(page.locator('#panel .me-card')).toContainText('Ortis')
  await page.locator('.mast .brand').click()
  await expect(page.locator('#zapisy h3')).toHaveText('Grasz dla: Ortis')
  await page.locator('.hero-caption .pill').click()
  await expectLocked(page)
})

test('gość, który ułoży skład w przeglądarce z kontem, po zalogowaniu widzi zapisany skład', async ({
  page,
}) => {
  await start(page)
  await toReview(page)
  await confirm(page)
  const entry = await saved(page)
  await button(page, 'Zamknij').click()
  await logout(page)
  await page.locator('.mast .brand').click()
  await page.locator('.hero-caption .pill').click()
  await fourStocks(page, ['PKO', 'KGH', 'TSLA', 'MSFT'])
  await button(page, 'Dalej').click()
  await button(page, 'Pomiń').click()
  await button(page, 'Nitro').click()
  await button(page, 'Dalej').click()
  // Konto w tej przeglądarce jest jedno, więc do zatwierdzenia prowadzi tylko jego platforma.
  await expect(modal(page).getByRole('heading', { name: 'Zaloguj się i zatwierdź' })).toBeVisible()
  for (const name of ['Twitch', 'Kick', 'YouTube']) await expect(button(page, name)).toBeDisabled()
  await button(page, 'Discord').click()
  await expect(modal(page).locator('.lineup .ticket')).toContainText('CDR')
  await expect(modal(page).locator('.lineup .ticket')).not.toContainText('PKO')
  await expectLocked(page)
  expect(await saved(page)).toBe(entry)
})

test('druga karta nie nadpisze zatwierdzonego składu nowym', async ({ page, context }) => {
  await start(page)
  const second = await context.newPage()
  // Karta bez zdarzenia storage, tak jak uśpiona w tle. Nasłuch musi wyprzedzić stronę.
  await second.addInitScript(() =>
    window.addEventListener('storage', (e) => e.stopImmediatePropagation(), { capture: true }),
  )
  await start(second)
  await toReview(second, ['PKO', 'KGH', 'TSLA', 'MSFT'])
  await toReview(page)
  await confirm(page)
  const entry = await saved(page)
  await modal(second).getByRole('checkbox').check()
  await button(second, 'Zatwierdź skład').click()
  await expect(modal(second).locator('.ticket')).toContainText('CDR')
  await expect(modal(second).locator('.ticket')).not.toContainText('PKO')
  await expectLocked(second)
  expect(await saved(second)).toBe(entry)
})

test('otwarta karta dowiaduje się o zatwierdzeniu w innej', async ({ page, context }) => {
  await start(page)
  const second = await context.newPage()
  await start(second)
  await toReview(second, ['PKO', 'KGH', 'TSLA', 'MSFT'])
  await toReview(page)
  await confirm(page)
  await expect(modal(second).locator('.ticket')).toContainText('CDR')
  await expectLocked(second)
})

test('skład ze starszej wersji wraca po zalogowaniu, a stary szkic nie', async ({ page }) => {
  const picks = [
    { symbol: 'CDR', name: 'CD PROJEKT', country: 'PL', market: 'GPW' },
    { symbol: 'XTB', name: 'XTB', country: 'PL', market: 'GPW' },
    { symbol: 'NVDA', name: 'NVIDIA', country: 'US', market: 'Nasdaq' },
    { symbol: 'AAPL', name: 'Apple', country: 'US', market: 'Nasdaq' },
  ]
  const old = { picks, wild: '', category: '', nick: 'Dawny27', team: 'Nitro', reason: '', accepted: true }
  await page.addInitScript((entry) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('bazarek.2027.entry', JSON.stringify(entry))
    // Niedokończona edycja z poprzedniej wersji nie może wrócić.
    localStorage.setItem('bazarek.2027.draft', JSON.stringify({ ...entry, nick: 'Inny27', wild: 'Srebro' }))
  }, old)
  await start(page)
  await expect(page.locator('.wild-promo')).not.toContainText('Srebro')
  await expect(page.locator('.wild-promo')).not.toContainText('Dawny27')
  await page.locator('.mast').getByRole('button', { name: 'Zaloguj się' }).click()
  await join(page, 'Discord')
  await expect(page.locator('#panel h1')).toHaveText('Dawny27')
  await page.locator('.mast .brand').click()
  await expect(page.locator('.wild-promo')).not.toContainText('Srebro')
  await page.locator('.wild-promo .pill').click()
  await expect(modal(page).locator('.ticket > div')).toHaveCount(5)
  await expect(modal(page)).not.toContainText('Invalid Date')
  await expectLocked(page, 'Dawny27')
})

test('zapisy kończą się z końcem 30 grudnia 2026 czasu polskiego', async ({ page }) => {
  await start(page)
  await toReview(page)
  await modal(page).getByRole('checkbox').check()
  await page.clock.setFixedTime(new Date(after))
  // Licznik zamyka także otwarty kreator. Gracz nie musi klikać po terminie.
  await expect(modal(page).getByRole('heading', { name: 'Zapisy zamknięte' })).toBeVisible()
  await expect(modal(page)).toContainText('do 30 grudnia 2026')
  await expect(button(page, 'Zatwierdź skład')).toHaveCount(0)
  await expect(modal(page).locator('.builder')).toHaveCount(0)
  expect(await saved(page)).toBeNull()
  await page.reload()
  await page.locator('.wild-promo .pill').click()
  await expect(modal(page).getByRole('heading', { name: 'Zapisy zamknięte' })).toBeVisible()
  await modal(page).getByRole('link', { name: 'Zobacz ranking' }).click()
  await expect(modal(page)).toBeHidden()
  await expect(page.locator('#ranking')).toBeInViewport()
})

test('zatwierdzenie czekające na drugą kartę nie zapisze składu po terminie', async ({ page }) => {
  await start(page)
  await toReview(page)
  await modal(page).getByRole('checkbox').check()
  await page.evaluate(
    () =>
      new Promise<void>((ready) => {
        void navigator.locks.request(
          'bazarek.2027.entry',
          () =>
            new Promise<void>((release) => {
              window.addEventListener('release-entry', () => release(), { once: true })
              ready()
            }),
        )
      }),
  )
  await button(page, 'Zatwierdź skład').click()
  await expect(modal(page).locator('.builder')).toHaveAttribute('aria-busy', 'true')
  expect(await saved(page)).toBeNull()
  await page.clock.setFixedTime(new Date(after))
  await page.evaluate(async () => {
    window.dispatchEvent(new Event('release-entry'))
    await navigator.locks.request('bazarek.2027.entry', () => undefined)
  })
  expect(await saved(page)).toBeNull()
  await expect(modal(page).getByRole('heading', { name: 'Zapisy zamknięte' })).toBeVisible()
})

test('etykiety na stronie zmieniają się o północy bez odświeżania', async ({ page }) => {
  await start(page)
  await expect(page.locator('.hero-caption .pill')).toContainText('Zbuduj skład')
  await page.clock.setFixedTime(new Date(after))
  await expect(page.locator('#zapisy')).toContainText('Składy są zamknięte')
  for (const target of ['.hero-caption .pill', '#zasady .pill', '.wild-promo .pill']) {
    await expect(page.locator(target)).toContainText('Zapisy zamknięte')
  }
})

test('zatwierdzony skład działa dalej po starcie sezonu', async ({ page }) => {
  await start(page)
  await toReview(page)
  await confirm(page)
  await page.clock.setFixedTime(new Date('2027-06-01T12:00:00+02:00'))
  await page.reload()
  await page.locator('.hero-caption .pill').click()
  await expect(modal(page).locator('.lineup')).toContainText('30 grudnia 2026')
  await expectLocked(page, 'Gracz_Discord', false)
})

test('nick pochodzi z platformy i nigdzie się go nie wpisuje', async ({ page }) => {
  await start(page)
  await page.locator('.hero-caption .pill').click()
  await fourStocks(page)
  await button(page, 'Dalej').click()
  await button(page, 'Pomiń').click()
  await button(page, 'Ortis').click()
  await button(page, 'Dalej').click()
  await expect(modal(page).getByRole('textbox')).toHaveCount(0)
  // Zgoda bez konta nie wystarcza.
  await modal(page).getByRole('checkbox').check()
  await expect(button(page, 'Zatwierdź skład')).toBeDisabled()
  // Przed założeniem konta można jeszcze obejrzeć nick z każdej platformy.
  for (const name of ['Discord', 'Twitch', 'Kick']) {
    await button(page, name).click()
    await expect(modal(page).locator('.join')).toContainText('Gracz_' + name)
    await button(page, 'Inna platforma').click()
  }
  await join(page, 'YouTube')
  await expect(modal(page).locator('.nick')).toContainText('Grasz jako Gracz_YouTube')
  await expect(modal(page).locator('.nick')).toContainText('Taki nick masz na tej stronie')
  await confirm(page)
  await expectLocked(page, 'Gracz_YouTube')
  await expect(page.locator('.mast .login').first()).toContainText('Gracz_YouTube')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
