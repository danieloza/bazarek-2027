import { expect, pokaz, test } from './base'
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
  watchCircle,
} from './cfd.base'
import { asPhone, covers } from './pasek'

test('przycisk na stronie głównej prowadzi przez animację i konto do warunków gry', async ({
  page,
  context,
}) => {
  const market = await exchange(context)
  await page.goto('/')
  await page.locator('.hero-cfd', { hasText: 'Poznaj grę CFD' }).click()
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

test('gra zaczyna się dopiero po dziewięciu zgodach i pamięta je po odświeżeniu', async ({
  page,
  context,
}) => {
  await exchange(context)
  // Gość pod adresem gry widzi stronę, która ją tłumaczy, i okno konta.
  await page.goto('/#cfd-gra')
  await expect(title(page)).toHaveText('Daj się wkręcić.')
  await createAccount(page)
  const clauses = page.locator('.desk-terms label')
  await expect(clauses).toHaveCount(10)
  await expect(page.getByRole('button', { name: 'Zostało 10 zdań' })).toBeDisabled()
  for (let i = 0; i < 9; i++) await clauses.nth(i).click()
  await expect(page.getByRole('button', { name: 'Zostało jedno zdanie' })).toBeDisabled()
  await clauses.nth(9).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(page.locator('.desk-top')).toContainText('10 000,00 $')
  await page.goto('/')
  await page.locator('.hero-cfd', { hasText: 'Graj w CFD' }).click()
  await expect(title(page)).toHaveText('Gra CFD')
})

test('otwarta pozycja trafia do portfela, rankingu i na listę ruchów, a zamknięta do historii', async ({
  page,
  context,
}) => {
  await exchange(context)
  await join(page)
  await choose(page, /^Złoto/)
  await expect(page.locator('.desk-chart')).toContainText('Prawdziwy kurs z Hyperliquid · perp XYZ')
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

test('nad listą pozycji widać ich łączny wynik, a w historii sumę zamkniętych', async ({ page, context }) => {
  const market = await exchange(context)
  await join(page)
  await expect(page.locator('.desk-chart')).toContainText('Prawdziwy kurs z giełdy Kraken')
  const sum = mine(page).locator('.desk-sum')
  await expect(sum).toHaveCount(0)
  await ticket(page).getByRole('button', { name: 'Kup ×20 za 1 000 $' }).click()
  await ticket(page).getByRole('button', { name: '×100', exact: true }).click()
  await ticket(page).getByRole('button', { name: 'Kup ×100 za 1 000 $' }).click()
  market.trade(49_750)
  // Przy tym kursie ×100 traci 559,68 $, a ×20 piątą część tego.
  await expect(sum).toHaveText(/^Razem\s*-671,62\s\$\s*-33,58%$/)
  // Pierwsza na liście jest nowsza pozycja, czyli ×100.
  await mine(page).getByRole('button', { name: 'Zamknij' }).first().click()
  await expect(sum).toHaveText(/^Razem\s*-111,94\s\$\s*-11,19%$/)
  await mine(page).getByRole('button', { name: 'Zamknij' }).click()
  await expect(sum).toHaveCount(0)
  await mine(page).getByRole('button', { name: 'Historia (2)' }).click()
  await expect(sum).toHaveText(/^Razem\s*-671,62\s\$\s*-33,58%$/)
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

test('kto wyzeruje rachunek, może zacząć drugie podejście, ale ze stratą pierwszego', async ({
  page,
  context,
}) => {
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
  await expect(page.locator('.desk-out')).toContainText('następne zaczniesz od -50,00%')
  await page.getByRole('button', { name: 'Zacznij podejście nr 2' }).click()
  await expect(ticket(page)).toBeVisible()
  await expect(page.locator('.desk-top')).toContainText('10 000,00 $')
  await expect(page.locator('.desk-top')).toContainText('-50,00% w 2. podejściu')
  await ranking(page).getByRole('button', { name: 'Grudzień' }).click()
  await expect(ranking(page).locator('.self')).toContainText('2. podejście')
  // Odświeżenie nie cofa podejścia ani historii.
  await page.reload()
  await expect(page.locator('.desk-top')).toContainText('-50,00% w 2. podejściu')
  await expect(mine(page).getByRole('button', { name: 'Historia (1)' })).toBeVisible()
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

// Tu potrzeba wielu graczy, więc te testy biorą stronę z wymyślonymi rywalami.
test.describe('z rywalami', () => {
  test.use({ baseURL: pokaz })

  test('nowa runda zaczyna się od 10 000 $, a stary wynik zostaje w poprzednim rankingu', async ({
    page,
    context,
  }) => {
    await exchange(context)
    await comeBack(page, { round: '2026-11', since: 0, cash: 14_000, open: [], closed: [] })
    await expect(page.locator('.desk-top')).toContainText('10 000,00 $')
    await expect(notes(page)).toContainText(/Nowa runda.+\+40,00%/)
    await ranking(page).getByRole('group').getByRole('button').first().click()
    await page.getByRole('dialog', { name: 'Miesiące rankingu' }).getByRole('button').nth(1).click()
    await expect(ranking(page)).toContainText('Zwycięzca')
    await expect(ranking(page).locator('.self')).toContainText('+40,00%')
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
})

test('druga karta widzi tę samą pozycję', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  const other = await context.newPage()
  await other.goto('/#cfd-gra')
  await expect(title(other)).toHaveText('Gra CFD')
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

test('na iPhonie scena CFD sięga pod dolny pasek Safari', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Taki pasek ma tylko telefon.')
  test.slow()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/#cfd')
  await expect(page.locator('.cfd-splash')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.cfd-splash')).toBeHidden({ timeout: 45_000 })
  // Bez stylów iPhone'a scena kończy się równo z ekranem, więc Safari zakryłoby pas pod paskiem.
  expect(await covers(page)).toEqual(['cfd-stage'])
  expect(await asPhone(page)).toBeGreaterThan(0)
  // Kolejno: wir, wnętrze filmu, otwieranie okręgu i gotowy okrąg.
  for (const screens of [0, 1.5, 3.3, 4]) {
    const bottoms = await page.evaluate((screens) => {
      const tall = document.querySelector('.cfd-stage')!.clientHeight
      scrollTo({ top: tall * screens, behavior: 'instant' })
      return ['.cfd-stage', '.cfd-scene', '.cfd-ring', '.cfd-ring > canvas']
        .slice(0, screens < 3 ? 2 : 4)
        .map((query) => document.querySelector(query)!.getBoundingClientRect().bottom - innerHeight)
    }, screens)
    expect(await covers(page), `${screens}`).toEqual([])
    // Pas pod paskiem ma na iPhonie około 90 punktów.
    for (const under of bottoms) expect(under, `${screens}`).toBeGreaterThan(95)
  }
  // Opis i przycisk pod okręgiem zostają nad paskiem.
  await expect(page.locator('.cfd-cta')).toHaveCSS('opacity', '1', { timeout: 40_000 })
  const { y, height } = (await page.locator('.cfd-cta').boundingBox())!
  expect(y + height).toBeLessThan(await page.evaluate(() => innerHeight))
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
  await page.getByRole('button', { name: 'Zamknij' }).click()
  await page.locator('.cfd-back').click()
  await expect(page).toHaveURL(/#start$/)
  await expect(page.locator('.track')).toBeInViewport()
})

type Area = { x: number; y: number; width: number; height: number }
// Jaka część każdego miejsca jest limonkowa, różowa albo w kolorze monet. Samo tło jest lila, a napisy czarne.
async function colors(page: Page, areas: Area[]) {
  const shot = (await page.screenshot()).toString('base64')
  return page.evaluate(
    async ({ shot, areas }) => {
      const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + shot)).blob())
      const canvas = Object.assign(document.createElement('canvas'), {
        width: image.width,
        height: image.height,
      })
      const g = canvas.getContext('2d')!
      g.drawImage(image, 0, 0)
      const k = image.width / innerWidth
      return areas.map(({ x, y, width, height }) => {
        const { data } = g.getImageData(x * k, y * k, Math.max(1, width * k), Math.max(1, height * k))
        const found = { lime: 0, pink: 0, coins: 0 }
        for (let i = 0; i < data.length; i += 4) {
          const [red, green, blue] = [data[i], data[i + 1], data[i + 2]]
          if (green - blue > 40) found.lime += 4 / data.length
          else if (red - green > 45) found.pink += 4 / data.length
          else if (blue - red > 25 && red < 140) found.coins += 4 / data.length
        }
        return found
      })
    },
    { shot, areas },
  )
}
// Miejsce samych liter, bez pustej reszty wiersza.
const letters = (page: Page) =>
  page.locator('.cfd-headline :is(h1 span, p)').evaluateAll((all) =>
    all.map((el) => {
      const text = document.createRange()
      text.selectNodeContents(el)
      const { x, width } = text.getBoundingClientRect(),
        { y, height } = el.getBoundingClientRect()
      return { x, y, width, height }
    }),
  )
const clean = Array(3).fill({ lime: 0, pink: 0, coins: 0 })

test('w tle pierwszego ekranu wykres wpada w wir i omija hasło', async ({ page }, { project }) => {
  await page.goto('/#cfd')
  await expect(page.locator('.cfd-headline p')).toBeVisible()
  const lead = (await letters(page))[2]
  // Puste miejsce: na komputerze nad hasłem, na telefonie pod nim, z lewej strony monet.
  const empty =
    project.name === 'desktop'
      ? { x: 480, y: 80, width: 860, height: 140 }
      : { x: 0, y: lead.y + lead.height + 10, width: 150, height: 250 }
  await expect
    .poll(async () => (await colors(page, [empty]))[0].lime, { timeout: 20_000 })
    .toBeGreaterThan(0.02)
  expect((await colors(page, [empty]))[0].pink).toBeGreaterThan(0.01)
  expect(await colors(page, await letters(page))).toEqual(clean)
})

test('hasło strony CFD ma czyste tło w każdym oknie', async ({ page }, { project }) => {
  test.skip(project.name !== 'desktop', 'Jedna przeglądarka sprawdza wszystkie rozmiary.')
  await page.goto('/#cfd')
  await expect(page.locator('.cfd-headline p')).toBeVisible()
  for (const [width, height] of [
    [1920, 1080],
    [1200, 1000],
    [1100, 1300],
    [1000, 889],
    [885, 889],
    [800, 600],
    [844, 390],
    [390, 664],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(async () => colors(page, await letters(page)), { message: `${width}×${height}`, timeout: 6_000 })
      .toEqual(clean)
  }
})

test('za opisem gry płynie ten sam wykres co na reszcie strony', async ({ page }) => {
  await page.goto('/#cfd')
  const how = page.locator('.cfd-how')
  await expect(how.getByRole('heading', { name: 'Jak gramy' })).toBeAttached()
  const chart = how.locator('.chart-backdrop')
  // Wypełnia całą szerokość sekcji i nie łapie kliknięć.
  const [box, room] = await Promise.all([chart.boundingBox(), how.boundingBox()])
  expect(box).toEqual(room)
  await expect(chart).toHaveCSS('pointer-events', 'none')
})

test('gdy karta graficzna nie złoży sceny, strona CFD zostaje zwykłym tekstem', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    const ask = WebGL2RenderingContext.prototype.getProgramParameter
    WebGL2RenderingContext.prototype.getProgramParameter = function (program, name) {
      return name === this.LINK_STATUS ? false : ask.call(this, program, name)
    }
  })
  await page.goto('/#cfd')
  await expect(page.locator('.cfd-plain h2')).toHaveCount(6)
  await expect(page.locator('.cfd-splash')).toHaveCount(0)
  await expect(page.locator('.mast')).toHaveCSS('opacity', '1')
})

for (const motion of ['no-preference', 'reduce'] as const)
  test(`wejście na stronę CFD ${motion === 'reduce' ? 'bez ruchu jest od razu' : 'rozlewa się z klikniętego przycisku'}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    const button = page.locator('.hero-cfd', { hasText: 'Poznaj grę CFD' })
    await expect(button).toBeVisible()
    // Pod znikającym kołem musi już leżeć ciemny początek strony CFD, inaczej ekran by mignął.
    const seen = await watchCircle(page, '.hero-cfd', '.cfd-splash, .cfd-wait')
    await button.click()
    await expect(page).toHaveURL(/#cfd$/)
    await expect(title(page)).toHaveText('Daj się wkręcić.')
    await expect.poll(seen).toEqual(motion === 'reduce' ? [] : ['rusza z przycisku', 'gotowe'])
    await expect(page.locator('.dip')).toHaveCount(0)
    expect(await page.evaluate(() => scrollY)).toBe(0)
    expect(errors).toEqual([])
  })

for (const motion of ['no-preference', 'reduce'] as const)
  test(`po przyjęciu warunków ${motion === 'reduce' ? 'gra bez ruchu jest od razu' : 'koło z przycisku odsłania gotowy wykres'}`, async ({
    page,
    context,
  }) => {
    await exchange(context)
    await page.emulateMedia({ reducedMotion: motion })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/#cfd-gra')
    await createAccount(page)
    await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
    const accept = page.getByRole('button', { name: 'Akceptuję i gram' })
    await accept.scrollIntoViewIfNeeded()
    const seen = await watchCircle(page, '.desk-terms .pill', '.desk-canvas')
    await accept.click()
    await expect(title(page)).toHaveText('Gra CFD')
    await expect.poll(seen).toEqual(motion === 'reduce' ? [] : ['rusza z przycisku', 'gotowe'])
    await expect(page.locator('.dip')).toHaveCount(0)
    await expect(page.locator('.desk-top')).toContainText('10 000,00 $')
    expect(await page.evaluate(() => scrollY)).toBe(0)
    // Panele siadają na miejscach i wejście nie zostawia po sobie żadnego ruchu.
    await expect(page.locator('.desk')).not.toHaveClass(/landing/)
    expect(errors).toEqual([])
  })

test('ze strony CFD przycisk wraca na główną, a „wstecz” prowadzi z powrotem', async ({ page }) => {
  await page.goto('/#cfd')
  for (const back of [
    page.locator('.cfd-back'),
    page.locator('.cfd-real').getByRole('link', { name: 'Strona główna' }),
  ]) {
    await expect(back).toHaveAccessibleName('Strona główna')
    await back.click()
    await expect(page).toHaveURL(/#start$/)
    await expect(page.locator('.track')).toBeInViewport()
    await expect(page.locator('.cfd')).toHaveCount(0)
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await page.goBack()
    await expect(title(page)).toHaveText('Daj się wkręcić.')
  }
})

test('powrót ze strony CFD przechodzi przez wir, także z połowy filmu, i nic po nim nie zostaje', async ({
  page,
}) => {
  test.slow()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/#cfd')
  for (const at of [0, 2.6]) {
    await expect(page.locator('.cfd-splash')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('.cfd-splash')).toBeHidden({ timeout: 45_000 })
    await page.evaluate((at) => scrollTo({ top: innerHeight * at, behavior: 'instant' }), at)
    // W połowie filmu nagłówka nie ma, a przycisk dalej jest pod ręką.
    if (at) await expect(page.locator('.mast')).toHaveCSS('opacity', '0', { timeout: 20_000 })
    await expect(page.locator('.cfd-back')).toBeInViewport({ ratio: 1 })
    await page.locator('.cfd-back').click()
    await expect(page.locator('.whirl')).toBeVisible()
    await expect(page.locator('.whirl')).toHaveCount(0, { timeout: 30_000 })
    await expect(page).toHaveURL(/#start$/)
    await expect(page.locator('.track')).toBeInViewport()
    await expect(page.locator('.mast')).toHaveCSS('opacity', '1')
    expect(await page.evaluate(() => scrollY)).toBe(0)
    if (!at) await page.goBack()
  }
  expect(errors).toEqual([])
})

test('przycisk powrotu niczego nie zasłania na żadnym ekranie', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Rozmiary sprawdza komputer.')
  await page.goto('/#cfd')
  await expect(page.locator('.cfd-back')).toBeVisible()
  const met: string[] = []
  for (const [width, height] of [
    [320, 568],
    [320, 640],
    [390, 844],
    [667, 375],
    [740, 360],
    [844, 390],
    [932, 430],
    [885, 889],
    [1024, 768],
    [1280, 600],
    [1440, 700],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    for (const place of ['.cfd-headline', '.cfd-ring']) {
      await page
        .locator(place)
        .evaluate((el) => scrollTo(0, el.matches('.cfd-ring') ? el.getBoundingClientRect().top + scrollY : 0))
      // Zwijanie i rozwijanie trwa chwilę, a okrąg mierzy się po zmianie rozmiaru.
      await page.waitForTimeout(350)
      const names = await page.evaluate(() => {
        const back = document.querySelector('.cfd-back')!.getBoundingClientRect()
        const text = (el: Element) => {
          const range = document.createRange()
          range.selectNodeContents(el)
          return [...range.getClientRects()]
        }
        const near = (name: string, boxes: DOMRect[]) =>
          boxes.some(
            (b) =>
              b.width &&
              b.left < back.right + 4 &&
              b.right > back.left - 4 &&
              b.top < back.bottom + 2 &&
              b.bottom > back.top - 2,
          )
            ? [name]
            : []
        const all = (query: string) => [...document.querySelectorAll(query)]
        // Podpisy biegną po łuku, więc liczy się miejsce każdej litery, a nie prostokąt wokół napisu.
        const letters = (el: Element) => {
          const label = el as SVGTextElement,
            svg = label.ownerSVGElement!.getBoundingClientRect()
          return Array.from({ length: label.getNumberOfChars() }, (_, i) => {
            const { x, y, width, height } = label.getExtentOfChar(i)
            return new DOMRect(svg.x + x, svg.y + y, width, height)
          })
        }
        return [
          ...(back.left < 0 || back.right > innerWidth || back.height < 44 || back.width < 44
            ? ['rozmiar']
            : []),
          ...near(
            'nagłówek',
            all('.mast .brand, .mast-actions button').map((el) => el.getBoundingClientRect()),
          ),
          ...near('hasło', all('.cfd-headline p').flatMap(text)),
          ...near('podpisy okręgu', all('.cfd-labels text').flatMap(letters)),
          ...near(
            'opis pojęcia',
            all('.cfd-copy .on, .cfd-pager, .cfd-cta').map((el) => el.getBoundingClientRect()),
          ),
        ]
      })
      for (const name of names) met.push(`${width}×${height}, ${place}: ${name}`)
    }
  }
  expect(met).toEqual([])
})

test('strona CFD mówi, kiedy działają rynki i co gracz ma na wykresie', async ({ page }) => {
  await page.goto('/#cfd')
  const steps = page.locator('.cfd-steps')
  await expect(steps).toContainText('Wszystkie kursy są prawdziwe.')
  await expect(steps).toContainText('Krypto działa całą dobę, także w weekendy i święta')
  await expect(steps).toContainText('Po zamknięciu rynku pozycja czeka na jego otwarcie.')
  for (const word of [/wskaźniki/i, /alarm/i, /zlecenie/i, /stop loss i take profit/i])
    await expect(steps).toContainText(word)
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

test('podpisy w kalkulatorze mieszczą się na wykresie i na nic nie wchodzą', async ({ page }) => {
  await page.goto('/#cfd')
  const calculator = page.locator('.cfd-calc')
  await expect(calculator).toBeAttached()
  await page.evaluate(() => document.fonts.ready)
  // Liczy się sam kształt liter, bez pustego miejsca nad nimi i pod nimi.
  const clashes = () =>
    calculator.locator('.cfd-calc-chart svg').evaluate((node) => {
      const svg = node as unknown as SVGSVGElement,
        g = document.createElement('canvas').getContext('2d')!
      const boxes = [...svg.querySelectorAll('text')].map((text) => {
        g.font = getComputedStyle(text).font
        const name = text.textContent!.trim(),
          ink = g.measureText(name),
          { x, width } = text.getBBox(),
          base = text.getStartPositionOfChar(0).y
        return {
          name,
          left: x,
          right: x + width,
          top: base - ink.actualBoundingBoxAscent,
          bottom: base + ink.actualBoundingBoxDescent,
        }
      })
      const path = svg.querySelector('path')!,
        lines = [...svg.querySelectorAll('line')].map((line) => line.y1.baseVal.value),
        steps = Math.ceil(path.getTotalLength() / 2),
        curve = Array.from({ length: steps }, (_, i) => path.getPointAtLength(i * 2)),
        { cx, cy, r } = svg.querySelector('circle')!,
        reach = r.baseVal.value + parseFloat(getComputedStyle(svg.querySelector('circle')!).strokeWidth) / 2
      return boxes.flatMap((box, i) => {
        const other = boxes[1 - i],
          near = (y: number, gap: number) => y > box.top - gap && y < box.bottom + gap,
          beside = (from: number, to: number) => from < box.right && to > box.left
        return Object.entries({
          'wychodzi poza wykres': box.top < 0 || box.bottom > svg.viewBox.baseVal.height,
          'dotyka linii': lines.some((y) => near(y, 1.2)),
          'zasłania koniec linii':
            beside(cx.baseVal.value - reach, cx.baseVal.value + reach) && near(cy.baseVal.value, reach),
          'leży na wykresie': curve.some(({ x, y }) => beside(x, x) && near(y, 2.5)),
          'zachodzi na drugi podpis':
            beside(other.left, other.right) && other.top < box.bottom && other.bottom > box.top,
        })
          .filter(([, wrong]) => wrong)
          .map(([what]) => box.name + ' ' + what)
      })
    })
  const found: string[] = []
  for (const side of ['Long', 'Short']) {
    await calculator.getByRole('button', { name: side }).click()
    for (const lever of ['×20', '×50', '×100']) {
      await calculator.getByRole('button', { name: lever, exact: true }).click()
      await expect(calculator.getByText('Tu przepada wkład')).toBeAttached()
      for (const move of ['-5', '-1', '0', '0.1', '1.5', '5']) {
        await calculator.getByRole('slider').fill(move)
        found.push(...(await clashes()).map((what) => `${side} ${lever}, ruch ${move}%: ${what}`))
      }
    }
  }
  expect(found).toEqual([])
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

test('gra ma całą stronę dla siebie, bez stopki Bazarka', async ({ page, context, isMobile }) => {
  await exchange(context)
  const footer = page.getByRole('contentinfo'),
    // Ile strony zostaje pod oknem.
    below = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  await page.goto('/#cfd')
  await expect(footer).toBeVisible()
  await page.goto('/#cfd-gra')
  await createAccount(page)
  await expect(footer).toHaveCount(0)
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(footer).toHaveCount(0)
  // Na komputerze cała gra stoi w oknie, więc nie ma już czego przewijać.
  if (!isMobile) await expect.poll(below).toBe(0)
  if (isMobile) await page.getByRole('button', { name: 'Menu gry' }).click()
  await page.getByRole('navigation', { name: 'Menu gry' }).getByRole('button', { name: 'Start' }).click()
  await expect(footer).toBeVisible()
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
  await page.locator('.hero-cfd', { hasText: 'Poznaj grę CFD' }).click()
  const again = page.getByRole('button', { name: 'Odśwież stronę' })
  await expect(again).toBeVisible()
  await page.unroute(file)
  await again.click()
  await expect(page.locator('.cfd-headline')).toBeVisible()
})
