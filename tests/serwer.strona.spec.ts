import type { Locator } from '@playwright/test'
import { kept, list, mine, notes, ranking, ticket, title } from './cfd.base'
import { enter, expect, start, test } from './serwer.strona'

const MINUTE = 60_000
const SAVED = 'bazarek.2027.cfd.konto.1'
const buy = (page: Parameters<typeof ticket>[0]) => ticket(page).getByRole('button', { name: /^Kup ×/ })
const phone = (width = 0) => width < 700

test('logowanie przez platformę prowadzi do gry, a rachunek leży na serwerze', async ({ page, stand }) => {
  const at = await stand()
  await enter(page, at)
  await expect(title(page)).toHaveText('Warunki gry')
  await expect(page.getByText(/^Mam jedno konto, a rachunek prowadzi serwer gry/)).toBeVisible()
  // Adres po powrocie nie nosi śladu logowania.
  expect(page.url()).toBe(at.home + '#cfd-gra')
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(title(page)).toHaveText('Gra CFD')
  await buy(page).click()
  await expect(mine(page).getByRole('listitem')).toHaveCount(1)
  await expect(mine(page).getByRole('listitem')).not.toHaveAttribute('aria-busy', 'true')
  const [position] = at.account(1).open
  expect(position).toMatchObject({ asset: 'BTC', stake: 1000, lever: 20 })
  // Przeglądarka nie ma kopii rachunku, więc nie ma czego podmieniać.
  const saved = await page.evaluate((key) => localStorage.getItem(key), SAVED)
  expect(saved).not.toContain('"cash"')
  expect(saved).not.toContain('"entry"')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(mine(page).getByRole('listitem')).toHaveCount(1)
})

test('nick z YouTube wybiera gracz, a zajętego i zastrzeżonego nie dostanie', async ({ page, stand }) => {
  const at = await stand()
  at.player('Zajety')
  await enter(page, at, 'YouTube')
  const field = page.getByLabel('Twój nick w rankingu'),
    go = page.getByRole('button', { name: 'Gram pod tym nickiem' })
  await expect(field).toBeFocused()
  await field.fill('zajęty')
  await go.click()
  await expect(page.getByRole('alert')).toHaveText('Ten nick ma już ktoś inny.')
  await field.fill('Gość')
  await go.click()
  await expect(page.getByRole('alert')).toHaveText('Ten nick jest zastrzeżony. Wybierz inny.')
  await field.fill('Ewa z rynku')
  await go.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(title(page)).toHaveText('Warunki gry')
  expect(at.sql.all('SELECT nick FROM players WHERE id = 2')).toMatchObject([{ nick: 'Ewa z rynku' }])
})

test('nieudane logowanie mówi, co się stało', async ({ page, stand }) => {
  const at = await stand()
  at.breakIt()
  await enter(page, at)
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Platforma nie odpowiedziała')
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Discord' })).toBeVisible()
})

test('w rankingu są inni gracze i własny wynik na żywo', async ({ page, stand }) => {
  const at = await stand()
  const rival = at.player('Rywal')
  await at.open(rival, { stake: 5000 })
  await at.pass(page, MINUTE)
  await start(page, at)
  const board = ranking(page)
  await expect(board.getByRole('listitem')).toHaveCount(1)
  await expect(board).toContainText('Rywal')
  await expect(page.getByText('wejdziesz z pierwszą pozycją')).toBeAttached()
  await buy(page).click()
  await expect(board.getByRole('listitem')).toHaveCount(2)
  await expect(board).toContainText('ada (Ty)')
  // Karta rywala przychodzi z serwera dopiero po kliknięciu. Jego stop lossa w niej nie ma.
  await board.getByRole('button', { name: /Rywal/ }).click()
  const card = page.getByRole('dialog')
  await expect(card.getByRole('listitem').first()).toContainText('Bitcoin')
  expect(at.asked.filter((line) => line.includes('/gracz/'))).toEqual(['GET /api/cfd/gracz/' + rival])
})

test('zasady, regulamin i prywatność nie wymieniają ukrytego X', async ({ page, stand }) => {
  const at = await stand()
  for (const [place, known] of [
    ['#zasady', 'Discord, Twitch, Kick lub YouTube'],
    ['#regulamin', 'Logujesz się przez jedną z platform'],
    ['#prywatnosc', 'Discord i Twitch mówią też, kiedy to konto powstało'],
  ]) {
    await page.goto(at.home + place)
    await page.reload()
    await expect(page.locator(place)).toContainText(known)
    // Skróty spółek i kursów też miewają X, więc liczy się tylko osobne słowo.
    await expect(page.locator(place)).not.toContainText(/(^|[\s(])X[\s,.)]|Twitter/)
  }
})

test('przy nickach stoją znaki platform, przez które logują się gracze', async ({ page, stand }) => {
  const at = await stand(),
    logins = ['Twitch', 'Kick', 'YouTube', 'X']
  for (const platform of logins) await at.open(at.player('Z ' + platform, platform))
  await at.pass(page, MINUTE)
  await start(page, at)
  await buy(page).click()
  const mark = (place: Locator, nick: string) =>
    place.getByRole('button', { name: nick }).locator('.desk-from')
  const moves = page.getByRole('region', { name: 'Ruchy graczy' })
  for (const place of [ranking(page), moves])
    for (const platform of logins) {
      const sign = mark(place, 'Z ' + platform)
      await expect(sign).toHaveAttribute('title', platform)
      await expect(sign.locator('path')).toHaveCount(1)
      // Kick jest zielony, a X ma kolor nicka.
      const [tint, text] = await sign.evaluate((node) =>
        [node.querySelector('svg')!, node.parentElement!].map(
          (one, i) => getComputedStyle(one)[i ? 'color' : 'fill'],
        ),
      )
      if (platform === 'Kick') expect(tint).toBe('rgb(83, 252, 25)')
      if (platform === 'X') expect(tint).toBe(text)
    }
  // Znak nie zmienia nazwy przycisku i nie wypycha nicka z wiersza.
  await expect(ranking(page).getByRole('button', { name: 'Z Kick', exact: true })).toBeVisible()
  await expect(mark(ranking(page), 'ada (Ty)')).toHaveAttribute('title', 'Discord')
  const [sign, row] = await Promise.all(
    [mark(ranking(page), 'Z Twitch'), ranking(page).getByRole('listitem').first()].map((one) =>
      one.boundingBox(),
    ),
  )
  expect(sign!.height).toBeLessThan(row!.height)
  await ranking(page).getByRole('button', { name: 'Z Kick' }).click()
  await expect(page.getByRole('dialog')).toContainText('Konto Kick')
})

test('akcja z giełdy czeka na pierwszy kurs po kliknięciu', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await list(page)
    .getByRole('button', { name: /^CD Projekt/ })
    .click()
  await expect(ticket(page)).toContainText('czyli za około 15 min')
  await buy(page).click()
  const row = mine(page).getByRole('listitem')
  await expect(row).toContainText('Czeka na kurs')
  expect(at.account(1).open).toHaveLength(0)
  // Cena po kliknięciu jest inna niż ta, którą gracz widział. Liczy się nowa.
  at.price('CDR', 333)
  await at.pass(page, 18 * MINUTE)
  await expect(row).not.toContainText('Czeka na kurs')
  await expect(row).toContainText('CD Projekt')
  expect(Math.abs(at.account(1).open[0].entry - 333)).toBeLessThan(1)
})

test('akcja z Nowego Jorku wchodzi od ręki, a przy ciszy na giełdzie po najbliższej transakcji', async ({
  page,
  stand,
}) => {
  const at = await stand()
  await start(page, at)
  await list(page)
    .getByRole('button', { name: /^Apple/ })
    .click()
  await expect(ticket(page)).not.toContainText('Wejdzie po pierwszej cenie')
  at.price('AAPL', 321)
  await at.exchange.pass(page, 2000)
  await buy(page).click()
  const row = mine(page).getByRole('listitem')
  await expect(row).toContainText('Wejście')
  expect(Math.abs(at.account(1).open[0].entry - 321)).toBeLessThan(1)
  await row.getByRole('button', { name: 'Zamknij' }).click()
  await expect(row).toHaveCount(0)
  expect(at.account(1).closed[0]).toMatchObject({ asset: 'AAPL', why: 'hand' })
  // Od minuty nikt nie handluje. Strona mówi, na co czeka, a serwer sam zagląda po następną transakcję.
  at.hush('AAPL', at.market.now - MINUTE)
  await buy(page).click()
  await expect(row).toContainText('Czeka na kurs')
  await expect(row).toContainText('do najbliższej transakcji')
  at.price('AAPL', 325)
  at.hush('AAPL')
  await at.exchange.pass(page, 4000)
  await at.arena.tick()
  await at.exchange.pass(page, 5000)
  await expect(row).toContainText('Wejście')
  expect(Math.abs(at.account(1).open[0].entry - 325)).toBeLessThan(1)
})

test('stop loss zamyka pozycję na serwerze, a strona o tym mówi', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await buy(page).click()
  await expect(mine(page).getByRole('listitem')).not.toHaveAttribute('aria-busy', 'true')
  await at.act(1, { kind: 'guard', id: at.account(1).open[0].id, change: { sl: 800 } })
  await at.pass(page, 2 * MINUTE)
  at.trade(49_000)
  // Strona sama prosi serwer o sprawdzenie ceny, zanim minie jego minuta.
  await expect.poll(() => at.account(1).closed.length).toBe(1)
  expect(at.account(1).closed[0].why).toBe('sl')
  await expect(notes(page)).toContainText('stop loss')
  await expect(mine(page).getByRole('button', { name: 'Historia (1)' })).toBeVisible()
})

test('gdy serwer milczy, gracz to widzi, a polecenie nie wykona się dwa razy', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  // Odpowiedź ginie, więc strona powtarza to samo polecenie.
  at.state.lost = true
  await buy(page).click()
  await at.pass(page, 5000)
  await expect(mine(page).getByRole('listitem')).toHaveCount(1)
  await expect(mine(page).getByRole('listitem')).not.toHaveAttribute('aria-busy', 'true')
  expect(at.account(1).open).toHaveLength(1)
  at.state.down = true
  await buy(page).click()
  await at.pass(page, 4000)
  await expect(notes(page)).toContainText('pozycja się nie otworzyła')
  await expect(page.getByText('Serwer gry nie odpowiada').first()).toBeAttached()
  expect(at.account(1).open).toHaveLength(1)
  at.state.down = false
  await at.pass(page, 2 * MINUTE)
  await expect(page.getByText('Serwer gry nie odpowiada')).toHaveCount(0)
})

test('gra bez konta zostaje w przeglądarce i nie wchodzi do rankingu', async ({ page, stand }) => {
  const at = await stand()
  await page.goto(at.home + '#cfd-gra')
  await page.getByRole('button', { name: 'Zagraj bez konta' }).click()
  await expect(title(page)).toHaveText('Warunki gry')
  await expect(page.getByText(/^Rachunek, ruchy i wynik zapisują się tylko w tej przeglądarce/)).toBeVisible()
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await buy(page).click()
  await expect(mine(page).getByRole('listitem')).toHaveCount(1)
  await expect(ranking(page)).toContainText('Grasz bez konta')
  expect(at.asked.filter((line) => line !== 'GET /api/konto/')).toEqual([])
  expect(at.sql.all('SELECT id FROM players')).toEqual([])
  await page.reload()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(mine(page).getByRole('listitem')).toHaveCount(1)
})

test('wylogowanie kończy sesję, a usunięcie konta kasuje wszystko', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await buy(page).click()
  await expect(mine(page).getByRole('listitem')).not.toHaveAttribute('aria-busy', 'true')
  await page.goto(at.home + '#panel')
  const data = page.getByRole('region', { name: 'Twoje dane' })
  await expect(data.getByRole('link', { name: 'Pobierz dane' })).toHaveAttribute('href', '/api/konto/dane')
  // Bez serwera nie da się skończyć sesji, więc strona nie udaje, że to zrobiła.
  at.state.down = true
  await data.getByRole('button', { name: 'Usuń konto' }).click()
  await data.getByRole('button', { name: 'Usuń na zawsze' }).click()
  await expect(data.getByRole('alert')).toContainText('konto jeszcze jest')
  at.state.down = false
  await data.getByRole('button', { name: 'Usuń na zawsze' }).click()
  await expect(page.getByRole('region', { name: 'Twoje dane' })).toHaveCount(0)
  expect(at.sql.all('SELECT id FROM players')).toEqual([])
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVED)).toBeNull()
  await enter(page, at)
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('usunięte w tej rundzie')
})

test('druga karta z tym samym kontem widzi te same pozycje', async ({ page, stand, viewport }) => {
  test.skip(phone(viewport?.width), 'Sprawdza to test na komputerze.')
  const at = await stand()
  await start(page, at)
  const other = await page.context().newPage()
  await other.goto(at.home + '#cfd-gra')
  await expect(title(other)).toHaveText('Gra CFD')
  await buy(page).click()
  await expect(mine(page).getByRole('listitem')).not.toHaveAttribute('aria-busy', 'true')
  await at.pass(other, MINUTE)
  await expect(mine(other).getByRole('listitem')).toHaveCount(1)
})

test('po margin callu na serwerze można zacząć nowe podejście', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await ticket(page).getByRole('button', { name: 'Wszystko', exact: true }).click()
  await ticket(page).getByRole('button', { name: '×100', exact: true }).click()
  await buy(page).click()
  await expect(mine(page).getByRole('listitem')).not.toHaveAttribute('aria-busy', 'true')
  await at.pass(page, MINUTE)
  at.trade(49_000)
  await expect(page.getByRole('alert').filter({ hasText: 'Margin call' })).toBeVisible()
  expect(at.account(1).open).toHaveLength(0)
  await page.getByRole('button', { name: 'Rozłącz się' }).click()
  await page.getByRole('button', { name: 'Zacznij podejście nr 2' }).click()
  await expect.poll(() => at.account(1).again?.length).toBe(1)
  await expect(buy(page)).toBeEnabled()
  await expect(ranking(page)).toContainText('-50,00%')
})

test('z nowym miesiącem serwer zakłada nowy rachunek, a poprzedni ranking zostaje', async ({
  page,
  stand,
}) => {
  const at = await stand({ now: Date.parse('2026-12-31T23:54:00+01:00') })
  const rival = at.player('Rywal')
  await at.open(rival, { stake: 5000 })
  await start(page, at)
  await buy(page).click()
  await expect(mine(page).getByRole('listitem')).not.toHaveAttribute('aria-busy', 'true')
  await at.pass(page, 14 * MINUTE)
  const chip = (name: string) => ranking(page).getByRole('button', { name, exact: true }),
    months = page.getByRole('dialog', { name: 'Miesiące rankingu' })
  await expect(chip('Styczeń')).toBeVisible()
  await expect(mine(page).getByRole('listitem')).toHaveCount(0)
  await expect(page.getByText('10 000 $').first()).toBeVisible()
  // Dymek dawno zniknął, ale wiadomość jest na liście, i to raz.
  const told = JSON.stringify(await kept(page, 'powiadomienia.ada'))
  expect(told.match(/Nowa runda/g)).toHaveLength(1)
  // Lista ma trwający miesiąc, wszystkie poprzednie i zapowiedź następnego.
  await chip('Styczeń').click()
  await expect(months.getByRole('button')).toHaveText([
    /^Styczeń 2027\s*trwa$/,
    /^Grudzień 2026\s*zakończony$/,
    /^Luty 2027\s*od 1 lutego$/,
  ])
  await expect(months.getByRole('button', { name: /^Luty/ })).toBeDisabled()
  await months.getByRole('button', { name: /^Grudzień/ }).click()
  await expect(months).toHaveCount(0)
  // Z zeszłego roku nazwa ma też rok.
  await expect(chip('Grudzień 2026')).toHaveAttribute('aria-pressed', 'true')
  await expect(ranking(page)).toContainText('Zwycięzca grudnia')
  await expect(ranking(page)).toContainText('Rywal')
  await expect(ranking(page)).toContainText('ada (Ty)')
  await expect(ranking(page).locator('.desk-marks')).toHaveCount(0)
  // Wyzerowani są z tego samego miesiąca, a klik w miesiąc wraca do jego rankingu.
  await chip('Wyzerowani').click()
  await expect(ranking(page)).toContainText('Nikt nie wyzerował wtedy rachunku.')
  await chip('Grudzień 2026').click()
  await expect(months).toHaveCount(0)
  await expect(ranking(page)).toContainText('Rywal')
  await chip('Grudzień 2026').click()
  await months.getByRole('button', { name: /^Styczeń/ }).click()
  // „Rywale z rynku” to punkty odniesienia, a nie ten gracz.
  await expect(ranking(page)).not.toContainText(/Rywal(?!e z rynku)/)
})

test('regulamin i polityka prywatności mówią o serwerze, a nie o samej przeglądarce', async ({
  page,
  stand,
}) => {
  const at = await stand()
  await page.goto(at.home + '#zasady')
  await page.locator('footer').getByRole('link', { name: 'Prywatność' }).click()
  await expect(title(page)).toHaveText('Prywatność')
  const text = page.getByRole('main')
  for (const fact of [
    'Administratorem danych jest Daniel Danek',
    'numer Twojego konta i nick',
    'Twój nick, platforma, przez którą się logujesz',
    'Nie zapisujemy adresów IP',
    'Platforma podaje nam też Twój adres e-mail. Nie zapisujemy go',
    'Prywatne wiadomości: tylko Ty i druga osoba',
    'Prywatne wiadomości znikają po 30 dniach',
    'trzech własnych plików cookie',
    'BetterTTV',
    'Cloudflare',
    'art. 6 ust. 1 lit. b RODO',
    'przez 30 dni',
    'Prezesa UODO',
  ])
    await expect(text).toContainText(fact)
  await expect(text.getByText(/^Tylko Ty i my/)).not.toContainText('platforma')
  // Ciasteczka są dokładnie te, o których mówi tekst. Trzecie żyje tylko w czasie logowania.
  await start(page, at)
  const cookies = await page.context().cookies()
  expect(cookies.map(({ name }) => name).sort()).toEqual(['gra', 'kto'])
  await page.goto(at.home + '#regulamin')
  await expect(title(page)).toHaveText('Regulamin')
  await expect(page.getByRole('heading', { name: 'Uczciwa gra' })).toBeVisible()
  await expect(text).not.toContainText('Nie wysyłamy ich na żaden serwer')
  await text.getByRole('link', { name: 'polityka prywatności' }).click()
  await expect(title(page)).toHaveText('Prywatność')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('strony z kontami nie da się osadzić w obcej ramce', async ({ page, stand }) => {
  const at = await stand()
  const own = (await page.goto(at.home))!.headers()
  expect(own['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(own['x-content-type-options']).toBe('nosniff')
  // Obca strona pokazuje w ramce pustkę zamiast gry.
  const trap = page.context().waitForEvent('requestfailed', (request) => request.url() === at.home)
  await page.setContent(`<iframe src="${at.home}"></iframe>`)
  await trap
  await expect(page.frameLocator('iframe').locator('#root')).toHaveCount(0)
})
