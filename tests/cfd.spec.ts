import { expect, test } from './base'
import {
  choose,
  comeBack,
  createAccount,
  DAY,
  exchange,
  join,
  MINUTE,
  mine,
  moves,
  notes,
  ranking,
  ticket,
  title,
} from './cfd.base'

test('przycisk na stronie głównej prowadzi przez animację i konto do warunków gry', async ({
  page,
  context,
}) => {
  const market = await exchange(context)
  await page.goto('/')
  await page.getByRole('button', { name: 'Poznaj CFD demo' }).click()
  await expect(page).toHaveURL(/#cfd$/)
  await expect(title(page)).toHaveText('Daj się wkręcić.')
  // Strona dla gościa niczego nie pobiera z giełdy.
  expect(market.asked).toBe(0)
  await page.locator('.cfd-real').getByRole('button', { name: 'Zagraj za fake money' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: /bez logowania/ })).toHaveCount(0)
  await createAccount(page)
  await expect(page).toHaveURL(/#cfd-gra$/)
})

test('gra zaczyna się dopiero po ośmiu zgodach i pamięta je po odświeżeniu', async ({ page, context }) => {
  await exchange(context)
  // Gość pod adresem gry widzi stronę, która ją tłumaczy, i okno konta.
  await page.goto('/#cfd-gra')
  await expect(title(page)).toHaveText('Daj się wkręcić.')
  await createAccount(page)
  const clauses = page.locator('.desk-terms label')
  await expect(clauses).toHaveCount(8)
  await expect(page.getByRole('button', { name: 'Zostało 8 zdań' })).toBeDisabled()
  for (let i = 0; i < 7; i++) await clauses.nth(i).click()
  await expect(page.getByRole('button', { name: 'Zostało jedno zdanie' })).toBeDisabled()
  await clauses.nth(7).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(title(page)).toHaveText('CFD demo')
  await expect(page.locator('.desk-top')).toContainText('10 000,00 $')
  await page.goto('/')
  await page.getByRole('button', { name: 'Graj w CFD' }).click()
  await expect(title(page)).toHaveText('CFD demo')
})

test('otwarta pozycja trafia do portfela, rankingu i na listę ruchów, a zamknięta do historii', async ({
  page,
  context,
}) => {
  await exchange(context)
  await join(page)
  await choose(page, /^Złoto/)
  await expect(page.locator('.desk-chart')).toContainText('Kurs wymyślony')
  await ticket(page).getByRole('button', { name: '×100', exact: true }).click()
  await expect(ticket(page)).toContainText('Obracasz kwotą 100 000 $')
  await ticket(page).getByRole('button', { name: 'Kup ×100 za 1 000 $' }).click()
  await expect(mine(page).getByRole('listitem')).toHaveCount(1)
  await expect(page.locator('.desk-top')).toContainText('w pozycjach 1 000 $')
  await expect(moves(page).locator('.self').first()).toContainText('Ty otwierasz long ×100, Złoto')
  await expect(ranking(page).locator('.self')).toContainText('Gracz_Discord (Ty)')
  await mine(page).getByRole('button', { name: 'Zamknij' }).click()
  await expect(mine(page).getByRole('listitem')).toHaveCount(0)
  await mine(page).getByRole('button', { name: 'Historia (1)' }).click()
  await expect(mine(page).getByRole('listitem')).toContainText('zamknięta ręcznie')
  await expect(moves(page).locator('.self').first()).toContainText('Ty zamykasz long ×100, Złoto')
  await expect(page.locator('.desk-top')).toContainText('w pozycjach 0 $')
})

test('margin call na prawdziwym kursie zabiera wkład, a reszta rachunku zostaje', async ({
  page,
  context,
}) => {
  const market = await exchange(context)
  await join(page)
  await expect(page.locator('.desk-chart')).toContainText('Prawdziwy kurs z giełdy Kraken')
  await ticket(page).getByRole('button', { name: '×100', exact: true }).click()
  await ticket(page)
    .getByRole('button', { name: /^Kup ×100/ })
    .click()
  await expect(mine(page)).toContainText('Long ×100, wkład 1 000 $')
  // Ruch o pół procent boli, ale jeszcze nie kończy pozycji.
  market.trade(49_750)
  await expect(mine(page).getByRole('listitem')).toContainText('-559,68 $')
  market.trade(49_400)
  await expect(page.getByRole('alert')).toContainText('Bitcoin: strata zjadła cały wkład, 1 000 $')
  await page.getByRole('button', { name: 'Rozłącz się' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('.desk-top')).toContainText('9 000,00 $')
  await expect(ticket(page)).toBeVisible()
})

test('kto wyzeruje rachunek, odpada do końca rundy', async ({ page, context }) => {
  const market = await exchange(context)
  await join(page)
  await expect(page.locator('.desk-chart')).toContainText('Prawdziwy kurs z giełdy Kraken')
  await ticket(page).getByRole('button', { name: 'Short' }).click()
  await ticket(page).getByRole('button', { name: 'Wszystko', exact: true }).click()
  await ticket(page).getByRole('button', { name: '×100', exact: true }).click()
  await ticket(page).getByRole('button', { name: 'Sprzedaj ×100 za 10 000 $' }).click()
  await expect(ticket(page)).toContainText('Nie masz wolnych środków')
  market.trade(51_000)
  const out = page.getByRole('heading', { name: 'Rachunek wyzerowany' })
  await expect(out).toBeVisible()
  await expect(ticket(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Rozłącz się' }).click()
  await expect(moves(page).locator('.self').first()).toContainText('Ty zerujesz rachunek')
  await ranking(page)
    .getByRole('button', { name: /^Wyzerowani/ })
    .click()
  await expect(ranking(page).getByRole('listitem').first()).toContainText('Gracz_Discord (Ty)')
  await page.reload()
  await expect(out).toBeVisible()
  await expect(ticket(page)).toHaveCount(0)
})

test('margin call z czasu, gdy karta była zamknięta, odczytujemy z historii giełdy', async ({
  page,
  context,
}) => {
  // Cena spadła i wróciła, więc sam bieżący kurs niczego by nie pokazał.
  await exchange(context, { low: 45_000 })
  const at = DAY - 30 * MINUTE
  await comeBack(page, {
    round: '2026-12',
    since: at,
    cash: 9000,
    open: [{ id: 'a', asset: 'BTC', long: true, stake: 1000, lever: 50, entry: 50_000, at, seen: at }],
    closed: [],
  })
  await expect(page.getByRole('alert')).toContainText('Margin call')
  await mine(page).getByRole('button', { name: 'Historia (1)' }).click()
  await expect(mine(page).getByRole('listitem')).toContainText('margin call')
})

test('nowa runda zaczyna się od 10 000 $, a stary wynik zostaje w poprzednim rankingu', async ({
  page,
  context,
}) => {
  await exchange(context)
  await comeBack(page, { round: '2026-11', since: 0, cash: 14_000, open: [], closed: [] })
  await expect(page.locator('.desk-top')).toContainText('10 000,00 $')
  await expect(notes(page)).toContainText(/Nowa runda.+\+40,00%/)
  await ranking(page).getByRole('group').getByRole('button').nth(2).click()
  await expect(ranking(page)).toContainText('Zwycięzca')
  await expect(ranking(page).locator('.self')).toContainText('+40,00%')
})

test('bez giełdy stoi tylko krypto', async ({ page, context }) => {
  const market = await exchange(context, { works: false })
  await join(page)
  await expect(page.locator('.desk-chart')).toContainText('Giełda Kraken nie odpowiada')
  await expect(ticket(page).getByRole('button', { name: /^Kup ×/ })).toBeDisabled()
  await choose(page, /^NVIDIA/)
  await ticket(page)
    .getByRole('button', { name: /^Kup ×/ })
    .click()
  await expect(mine(page).getByRole('listitem')).toContainText('NVIDIA')
  // Po powrocie giełdy krypto wraca samo.
  market.works = true
  await choose(page, /^Bitcoin/)
  await expect(page.locator('.desk-chart')).toContainText('Prawdziwy kurs z giełdy Kraken', {
    timeout: 25_000,
  })
  await expect(ticket(page).getByRole('button', { name: /^Kup ×/ })).toBeEnabled()
})

test('gdy łącze z giełdą milknie, gra łączy się od nowa', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'Połączenie działa tak samo w każdej przeglądarce.')
  const market = await exchange(context)
  await join(page)
  const chart = page.locator('.desk-chart')
  await expect(chart).toContainText('Prawdziwy kurs z giełdy Kraken')
  const { lines } = market
  market.mute = true
  await expect.poll(() => market.lines, { timeout: 20_000 }).toBeGreaterThan(lines)
  market.mute = false
  await expect(chart).toContainText('Prawdziwy kurs z giełdy Kraken')
})

test('ranking i ruchy pokazują wszystkich graczy', async ({ page, context }) => {
  // Stała data, bo pierwszego dnia miesiąca nikt nie jest jeszcze wyzerowany.
  const now = Date.parse('2026-12-20T12:00:00+01:00')
  await exchange(context, { now, still: true })
  await join(page)
  await ranking(page).getByRole('button', { name: 'Pokaż wszystkich (301)' }).click()
  await expect(ranking(page).getByRole('listitem')).toHaveCount(301)
  await ranking(page).getByRole('button', { name: /_\d+$/ }).first().click()
  const card = page.getByRole('dialog')
  await expect(card).toContainText('1. miejsce')
  await expect(card.getByRole('listitem').first()).toBeVisible()
  await card.getByRole('button', { name: 'Zamknij' }).click()
  await expect(card).toHaveCount(0)
  await moves(page).getByRole('button', { name: 'Margin call', exact: true }).click()
  await expect(moves(page).getByRole('listitem').first()).toBeVisible()
  await expect(moves(page).locator('li:not(.burn, .out)')).toHaveCount(0)
})

test('długa karta gracza przewija się w swoim oknie', async ({ page, context }) => {
  const now = Date.parse('2026-12-20T12:00:00+01:00')
  await exchange(context, { now, still: true })
  await join(page)
  await ranking(page).getByRole('button', { name: /_\d+$/ }).first().click()
  const card = page.getByRole('dialog')
  const last = card.getByRole('listitem').last()
  await expect(last).toBeVisible()
  const frame = (await card.boundingBox())!
  expect(frame.y).toBeGreaterThanOrEqual(0)
  expect(frame.y + frame.height).toBeLessThanOrEqual(page.viewportSize()!.height)
  await last.scrollIntoViewIfNeeded()
  const line = (await last.boundingBox())!
  expect(line.y).toBeGreaterThan(frame.y)
  expect(line.y + line.height).toBeLessThanOrEqual(frame.y + frame.height)
  await card.getByRole('button', { name: 'Zamknij' }).click()
  await expect(card).toHaveCount(0)
})

test('druga karta widzi tę samą pozycję', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  const other = await context.newPage()
  await other.goto('/#cfd-gra')
  await expect(title(other)).toHaveText('CFD demo')
  await choose(page, /^Złoto/)
  await ticket(page)
    .getByRole('button', { name: /^Kup ×/ })
    .click()
  await expect(mine(other).getByRole('listitem')).toContainText('Złoto')
})

test('film kończy się okręgiem z pojęciami, a nagłówek wraca', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/#cfd')
  // Zasłona pojawia się dopiero z kodem strony, więc najpierw czekamy na nią, a potem na jej koniec.
  await expect(page.locator('.cfd-splash')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.cfd-splash')).toBeHidden({ timeout: 45_000 })
  await expect(page.locator('.cfd-ring')).toHaveCSS('clip-path', /^circle\(0px/)
  await page.evaluate(() => scrollTo({ top: innerHeight * 4.2, behavior: 'instant' }))
  await expect(page.locator('.cfd-cta')).toHaveCSS('opacity', '1', { timeout: 40_000 })
  await expect(page.locator('.mast')).toHaveCSS('opacity', '1')
  await page.getByRole('group', { name: 'Wybierz pojęcie' }).getByRole('button', { name: 'Dźwignia' }).click()
  await expect(page.getByRole('heading', { name: 'Dźwignia mnoży wszystko' })).toBeVisible({
    timeout: 20_000,
  })
})

test('bez grafiki 3D strona CFD od razu pokazuje wszystkie pojęcia', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: []) {
      return type.startsWith('webgl') ? null : get.call(this, type, ...rest)
    } as typeof get
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/#cfd')
  await expect(title(page)).toHaveText('Daj się wkręcić.')
  for (const name of [
    'Zakład o ruch ceny',
    'Long albo short',
    'Dźwignia mnoży wszystko',
    'Depozyt to Twój wkład',
    'Margin call kończy zabawę',
    'Wygrywa najlepszy zwrot',
  ])
    await expect(page.getByRole('heading', { name })).toBeVisible()
  await expect(page.locator('.cfd canvas')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.locator('.cfd-plain').getByRole('button').click()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Discord' })).toBeVisible()
})

test('kalkulator pokazuje, kiedy przepada wkład', async ({ page }) => {
  await page.goto('/#cfd')
  const calculator = page.locator('.cfd-calc')
  await calculator.getByRole('button', { name: '×100' }).click()
  await calculator.getByRole('slider').fill('-1')
  await expect(calculator.locator('strong')).toHaveText('-1 000 $')
  await expect(calculator).toContainText('Cały wkład przepadł')
  await calculator.getByRole('button', { name: /Short/ }).click()
  await expect(calculator.locator('strong')).toHaveText('+1 000 $')
})

test('strona CFD, warunki i gra mieszczą się na każdej szerokości', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'Szerokości sprawdza komputer.')
  await exchange(context)
  const spills = async (where: string) => {
    for (const width of [320, 390, 507, 651, 820, 1024, 1178, 1366, 1920]) {
      await page.setViewportSize({ width, height: 800 })
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), {
          message: `${where}, ${width} px`,
        })
        .toBeLessThanOrEqual(0)
    }
  }
  await page.goto('/#cfd-gra')
  await createAccount(page)
  await spills('warunki')
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(ranking(page).getByRole('listitem').first()).toBeVisible()
  await spills('gra')
  await page.getByRole('button', { name: 'Jak to działa' }).click()
  await expect(title(page)).toHaveText('Daj się wkręcić.')
  await spills('strona CFD')
})

for (const motion of ['no-preference', 'reduce'] as const)
  test(`po skoku na sam dół strony CFD nagłówek jest czysty (${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion })
    await page.goto('/#cfd')
    const ring = page.locator('.cfd-ring')
    await expect
      .poll(() => ring.evaluate((el) => el.style.getPropertyValue('--r')), { timeout: 30000 })
      .not.toBe('')
    await expect(page.locator('.cfd-splash')).toBeHidden({ timeout: 30000 })
    // Strumień leży na osobnej warstwie, przed nagłówkiem strony.
    const stream = () =>
      page.locator('.cfd-pour').evaluate((canvas: HTMLCanvasElement) => {
        const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
        return data.some((value, i) => i % 4 === 3 && value > 20)
      })
    if (motion === 'no-preference' && page.viewportSize()!.width > 820) await expect.poll(stream).toBe(true)
    else await page.waitForTimeout(500)
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
    await expect.poll(stream).toBe(false)
    await expect(page.locator('.mast')).toHaveCSS('opacity', '1')
  })

test('gdy plik strony CFD zniknął po nowym wdrożeniu, gracz wie, co zrobić', async ({ page }) => {
  const file = /\/Intro[^/]*\.(tsx|js)/
  await page.route(file, (route) => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: 'Poznaj CFD demo' }).click()
  const again = page.getByRole('button', { name: 'Odśwież stronę' })
  await expect(again).toBeVisible()
  await page.unroute(file)
  await again.click()
  await expect(page.locator('.cfd-headline')).toBeVisible()
})
