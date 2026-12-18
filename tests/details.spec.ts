import { expect, fakeQuotes, test, type Locator, type Page } from './base'
import { aboutCompany } from '../src/about'
import { cash, crews, empty, percent, type Entry, type Stock } from '../src/model'
import { last, simulate } from '../src/simulation'
import { reserved } from '../src/streamers'
import { button, fourStocks, join, modal, pick } from './kreator'

const noon = '2026-12-16T12:00:00+01:00' // środa
const globe = (page: Page) => modal(page).locator('.listing-globe')
const bubble = (page: Page) => page.locator('.company-bubble')

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(noon))
})

test('kliknięta spółka opisuje się pod globusem: nazwa, opis, giełda i kurs zamiast miasta, bez zmyślonej zmiany dnia', async ({
  page,
  isMobile,
}) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  await expect(globe(page)).toContainText('Rynek notowań')
  for (const [ticker, name, place] of [
    ['CDR', 'CD Projekt RED', 'CDR · GPW'],
    ['ATT', 'Grupa Azoty', 'ATT · GPW'],
  ]) {
    await pick(page, ticker)
    await expect(globe(page).locator('strong')).toHaveText(name)
    await expect(globe(page)).toContainText(aboutCompany('PL:' + ticker))
    await expect(globe(page).locator('.globe-meta > span')).toHaveText(place)
    await expect(globe(page)).not.toContainText(/%|symulacja|Warszawa/)
  }
  // Opis mieści się na panelu także przy długiej nazwie.
  await button(page, 'Dalej').click()
  await button(page, 'Zostaw puste').click()
  await pick(page, 'TSM')
  for (const [width, height] of isMobile
    ? [
        [390, 844],
        [360, 640],
      ]
    : [
        [1366, 768],
        [1024, 700],
      ]) {
    await page.setViewportSize({ width, height })
    const fits = await globe(page).evaluate((el) => {
      const box = el.getBoundingClientRect()
      // Skrypt TradingView nie ma pudełka, więc nie liczy się do miejsca na panelu.
      return [...el.querySelectorAll('.globe-about *:not(script)')].every((e) => {
        const r = e.getBoundingClientRect()
        return r.top >= box.top && r.bottom <= box.bottom && r.right <= box.right
      })
    })
    expect(fits, width + '×' + height).toBe(true)
    // Kurs nie wchodzi na przycisk wykresu, który na telefonie stoi w prawym dolnym rogu.
    const price = await globe(page).locator('.globe-price').boundingBox()
    const look = await modal(page).locator('.pick-look').boundingBox()
    expect(price && look, width + '×' + height).toBeTruthy()
    const apart =
      price!.x + price!.width <= look!.x ||
      look!.x + look!.width <= price!.x ||
      price!.y + price!.height <= look!.y ||
      look!.y + look!.height <= price!.y
    expect(apart, width + '×' + height).toBe(true)
  }
})

test('kurs pod globusem: świeczki czekają na TradingView, potem odsłania się cena', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  let release = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  await fakeQuotes(page, () => gate)
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  await pick(page, 'CDR')
  const price = globe(page).locator('.globe-price')
  const session = price.locator('.quote-session')
  await expect(session.locator('canvas')).toHaveCSS('opacity', '1')
  const height = () =>
    globe(page)
      .locator('.globe-about')
      .evaluate((e: HTMLElement) => e.offsetHeight)
  const before = await height()
  await page.waitForTimeout(1200)
  await expect(session).toHaveCount(1)
  release()
  await expect(price.locator('iframe')).toHaveAttribute('data-tv-symbol', 'GPW:CDR')
  await expect(session).toHaveCount(0)
  await expect(price.locator('.asset-quote-frame')).toHaveCSS('opacity', '1')
  // Podpis nie skacze, gdy kurs się pojawi.
  expect(await height()).toBe(before)
})

test('kurs pod globusem przy ograniczonym ruchu, po błędzie i na giełdzie bez widżetu', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  await pick(page, 'CDR')
  const price = globe(page).locator('.globe-price')
  await expect(price).toContainText('Wczytuję kurs…')
  await expect(price.locator('.quote-session')).toHaveCount(0)

  await page.route('**/embed-widget-single-quote.js', (route) => route.abort())
  await pick(page, 'ATT')
  await expect(price).toContainText('Kurs niedostępny')

  // Tokio nie ma kursu w widżecie. Zamiast pustego pola podpis mówi, gdzie go sprawdzić.
  await button(page, 'Dalej').click()
  await button(page, 'Zostaw puste').click()
  await pick(page, '7203')
  await expect(globe(page).locator('.globe-meta')).toContainText('kurs tylko w TradingView')
  await expect(price).toHaveCount(0)
})

test('nagłówek kreatora jest krótki, a nazwy na liście większe', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  await expect(modal(page).locator('.game-header')).not.toContainText(/z 04|Skład \//)
  await expect(modal(page)).not.toContainText(/losuj/i)
  const name = modal(page).locator('.stock-list button').first().locator('span:not(.company-logo)').first()
  const style = await name.evaluate((el) => {
    const { fontSize, fontWeight } = getComputedStyle(el)
    return { size: parseFloat(fontSize), weight: Number(fontWeight) }
  })
  expect(style.size).toBeGreaterThanOrEqual(14)
  expect(style.weight).toBeGreaterThanOrEqual(600)
})

test('pole można zostawić puste i wrócić do niego później', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  const slots = modal(page).locator('.slot')
  await expect(modal(page).locator('.game-footer')).toContainText('Puste pole daje 0% przez cały rok')
  await expect(button(page, 'Dalej')).toHaveCount(0)
  await button(page, 'Zostaw puste').click()
  await expect(slots.nth(0)).toHaveAccessibleName('Pozycja 1, GPW, Puste pole')
  await expect(slots.nth(0)).toContainText('Puste pole')
  await expect(slots.nth(0)).not.toHaveClass(/filled/)
  await pick(page, 'XTB')
  await expect(button(page, 'Zostaw puste')).toHaveCount(0)
  await slots.nth(0).click()
  await expect(globe(page)).toContainText('Nie zarobi i nie straci')
  await expect(modal(page).locator('.count')).toContainText('1/4')
  await pick(page, 'CDR')
  await expect(slots.nth(0)).toContainText('CDR')
  await expect(modal(page).locator('.count')).toContainText('2/4')
})

test('szkic ze starszej wersji też ma puste pole, a nie gotówkę', async ({ page }) => {
  const picks = [
    { symbol: '', name: 'Gotówka', country: 'PL', market: '' },
    { symbol: 'XTB', name: 'XTB', country: 'PL', market: 'GPW' },
  ]
  await page.addInitScript((draft) => localStorage.setItem('bazarek.27.draft', JSON.stringify(draft)), {
    ...empty,
    picks,
  })
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  await expect(modal(page).locator('.slot').nth(0)).toContainText('Puste pole')
  await expect(modal(page).locator('.slot').nth(1)).toContainText('XTB')
  await expect(modal(page)).not.toContainText(/gotów[kc]/i)
})

test('spółkę odznacza krzyżyk na karcie i drugie kliknięcie na liście', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  const slots = modal(page).locator('.slot')
  const row = (ticker: string) =>
    modal(page)
      .locator('.stock-list button')
      .filter({ has: page.getByText(ticker, { exact: true }) })
      .first()
  await pick(page, 'CDR')
  await button(page, 'Dalej').click()
  await pick(page, 'XTB')

  // Drugie kliknięcie na liście. Miejsce zostaje puste, a sąsiad nie wskakuje na nie.
  await expect(row('XTB')).toHaveAttribute('aria-pressed', 'true')
  await row('XTB').click()
  await expect(slots.nth(1)).toHaveAccessibleName('Pozycja 2, GPW, Puste pole')
  await expect(modal(page).locator('.stock-list [aria-pressed="true"]')).toHaveCount(0)
  await expect(button(page, 'Zostaw puste')).toBeEnabled()
  await pick(page, 'XTB')

  // Krzyżyk działa też z innej pozycji i od razu prowadzi do zwolnionego miejsca.
  await button(page, 'Odznacz CDR').click()
  await expect(slots.nth(0)).toHaveAccessibleName('Pozycja 1, GPW, Puste pole')
  await expect(slots.nth(0)).toHaveAttribute('aria-current', 'step')
  await expect(slots.nth(0)).toBeFocused()
  await expect(slots.nth(1)).toContainText('XTB')
  await expect(modal(page).locator('.slot-drop')).toHaveCount(1)
  await expect(globe(page)).toContainText('Puste pole')
  await expect(modal(page).locator('.count')).toContainText('1/4')

  // Szybkie dwa kliknięcia wybierają jedną spółkę, a nie odznaczają jej ani nie biorą sąsiedniej.
  await row('KGH').dblclick()
  await expect(slots.nth(0)).toContainText('KGH')
  await expect(row('KGH')).toHaveAttribute('aria-pressed', 'true')
})

test('krzyżyki na kartach mieszczą się w oknie i nie zasłaniają nazwy', async ({ page }) => {
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await page.locator('.hero-caption .pill').click()
    await fourStocks(page)
    const drops = modal(page).locator('.slot-drop')
    await expect(drops).toHaveCount(4)
    const free = await drops.evaluateAll((all) =>
      all.every((el) => {
        const a = el.getBoundingClientRect()
        const clear = [...el.parentElement!.querySelectorAll('b, .flag')].every((e) => {
          const b = e.getBoundingClientRect()
          return a.left >= b.right || a.right <= b.left || a.bottom <= b.top + 3
        })
        const at = document.elementFromPoint(a.left + a.width / 2, a.top + 3)
        return a.right <= innerWidth && clear && el.contains(at)
      }),
    )
    expect(free, width + 'px').toBe(true)
    // Dół przycisku zamknięcia zamyka okno, a nie odznacza czwartej spółki tuż pod nim.
    const closes = await modal(page)
      .locator('.close')
      .evaluate((el) => {
        const box = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 2))
      })
    expect(closes, width + 'px').toBe(true)
    // Napisy pustego pola i przycisku mieszczą się w całości.
    await drops.last().click()
    await expect(button(page, 'Zostaw puste')).toBeVisible()
    const fits = await modal(page)
      .locator('.slot b, .game-footer .pill')
      .evaluateAll((all) => all.every((e) => e.scrollWidth <= e.clientWidth))
    expect(fits, width + 'px').toBe(true)
    await page.evaluate(() => localStorage.clear())
  }
})

test('puste pole liczy się jako zero w wyniku, rankingu i porównaniach', async ({ page }) => {
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  await pick(page, 'CDR')
  await button(page, 'Dalej').click()
  await button(page, 'Zostaw puste').click()
  await pick(page, 'NVDA')
  await button(page, 'Dalej').click()
  await button(page, 'Zostaw puste').click()
  await button(page, 'Pomiń').click()
  await button(page, 'Ortis').click()
  await button(page, 'Dalej').click()
  await expect(modal(page).locator('.ticket')).toContainText('0% przez cały rok')
  await join(page, 'Discord')
  await modal(page).getByRole('checkbox').check()
  await button(page, 'Zatwierdź skład').click()
  await modal(page).getByRole('link', { name: 'Zobacz ranking' }).click()

  const entry = JSON.parse((await page.evaluate(() => localStorage.getItem('bazarek.27.entry')))!) as Entry
  expect(entry.picks.map((p) => p.symbol)).toEqual(['CDR', '', 'NVDA', ''])
  const self = simulate(entry).find((p) => p.self)!
  const moves = self.stocks.map((s) => last(s.series))
  expect([moves[1], moves[3]]).toEqual([0, 0])
  expect(last(self.series)).toBeCloseTo((moves[0] + moves[2]) / 4, 6)

  await expect(page.locator('.graph')).toContainText(percent(last(self.series)))
  await page.locator('#nick-search').fill('Gracz_Discord')
  await page.locator('.person .rank-row > svg').first().click({ force: true })
  await expect(page.locator('.person .detail')).toContainText('Puste pole')
  await expect(page.locator('#porownania')).toContainText('Puste pole')
  await expect(page.locator('body')).not.toContainText(/gotów[kc]/i)
  await expect(page.locator('#ranking')).not.toContainText(/NaN|undefined/)
})

test('puste pole nie rusza wyniku', () => {
  const stock = (symbol: string, country: string) => ({ symbol, country, name: symbol, market: 'X' }) as Stock
  const of = (picks: Stock[]) =>
    simulate({ picks, nick: 'Ja', team: 'Ortis', wild: '', category: '' } as unknown as Entry).find(
      (p) => p.self,
    )!
  const full = of([stock('CDR', 'PL'), cash(true), cash(false), cash(false)])
  full.series.forEach((v, m) => expect(v).toBeCloseTo(full.stocks[0].series[m] / 4, 6))
  expect(of([cash(true), cash(true), cash(false), cash(false)]).series).toEqual(Array(13).fill(0))
})

// Strona otwarta na rankingu jeszcze się ustawia, a przewijanie zamyka dymek.
async function show(page: Page, logo: Locator) {
  await expect(async () => {
    await page.mouse.move(2, 400)
    await logo.hover()
    await expect(bubble(page)).toBeVisible({ timeout: 700 })
  }).toPass()
}

test('dymek nad logo: nazwa, opis i kurs', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Na telefonie nie ma najechania myszą.')
  await fakeQuotes(page)
  await page.goto('/#ranking')
  const logo = page.locator('#wykresy .hold-logo [data-stock]')
  const id = (await logo.getAttribute('data-stock'))!
  await show(page, logo)
  await expect(bubble(page)).toContainText(aboutCompany(id))
  await expect(bubble(page).locator('iframe')).toBeVisible()
  const box = (await bubble(page).boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(1366)
  // Przewinięcie chowa dymek, ale logo dalej jest pod kursorem, więc ruch myszy go przywraca.
  const spot = (await logo.boundingBox())!
  const [x, y] = [spot.x + spot.width / 2, spot.y + spot.height / 2]
  await page.mouse.wheel(0, 3)
  await expect(bubble(page)).toHaveCount(0)
  await page.mouse.move(x + 1, y - 2)
  await expect(bubble(page)).toBeVisible()
  // Po Escape milczy, dopóki mysz nie zjedzie z logo i nie wróci.
  await page.keyboard.press('Escape')
  await expect(bubble(page)).toHaveCount(0)
  await page.mouse.move(x, y - 3)
  await page.waitForTimeout(300)
  await expect(bubble(page)).toHaveCount(0)
  await show(page, logo)

  // W oknie kreatora dymek leży nad oknem.
  await page.mouse.move(2, 400)
  await page.locator('.mast .extra').click()
  await modal(page).locator('.stock-list [data-stock="PL:PKO"]').hover()
  await expect(bubble(page)).toContainText('Największy polski bank.')
  // Za oknem strona jest nieaktywna, więc o tym, co leży na wierzchu, rozstrzyga obraz.
  const clip = (await bubble(page).boundingBox())!
  const look = (hidden: boolean) =>
    bubble(page)
      .evaluate((el, hidden) => (el.style.visibility = hidden ? 'hidden' : ''), hidden)
      .then(() => page.screenshot({ clip }))
  expect((await look(false)).equals(await look(true))).toBe(false)
  await page.mouse.move(2, 400)
  await expect(bubble(page)).toHaveCount(0)
})

test('dymek bierze kurs z tego samego symbolu co panel, a nie z symulacji', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Na telefonie nie ma najechania myszą.')
  await fakeQuotes(page)
  await page.goto('/#wykresy')
  const field = page.locator('#wykresy .index-search input')
  const quote = bubble(page).locator('.asset-quote iframe')
  for (const [query, id, symbol] of [
    ['Meta Platforms', 'US:META', 'NASDAQ:META'],
    ['CD Projekt', 'PL:CDR', 'GPW:CDR'],
    ['Bitcoin', 'crypto:BTC', 'COINBASE:BTCUSD'],
  ]) {
    await field.fill(query)
    const logo = page.locator(`.stock-results [data-stock="${id}"]`).first()
    await logo.click()
    await expect(page.locator('.hold-stage .asset-quote iframe')).toHaveAttribute('data-tv-symbol', symbol)
    await show(page, logo)
    const before = (await bubble(page).boundingBox())!
    await expect(quote).toHaveAttribute('data-tv-symbol', symbol)
    await expect(bubble(page)).not.toContainText(/%|symulacja|dziś/)
    // Wczytany kurs nie rozpycha dymka, bo ten ustawił się już nad logo.
    expect((await bubble(page).boundingBox())!.height).toBeCloseTo(before.height, 0)
    await expect(bubble(page).getByRole('link')).toHaveCount(0)
  }
  // Giełda w Seulu nie pozwala pokazać kursu na obcej stronie.
  await field.fill('Samsung Electronics')
  await show(page, page.locator('.stock-results [data-stock^="KR:"]').first())
  await expect(bubble(page)).toContainText('bezpośrednio w TradingView')
  await expect(bubble(page)).not.toContainText(/%|symulacja|dziś/)
  await expect(quote).toHaveCount(0)
})

test('dotknięcie logo na karcie gracza otwiera dymek, a nie obraca karty', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Tylko dotyk.')
  await page.goto('/')
  await page.locator('.mast .login').first().click()
  await join(page, 'Discord')
  await page.locator('#panel').getByRole('button', { name: 'Zbuduj skład' }).click()
  await fourStocks(page)
  await button(page, 'Zamknij').click()
  await page.locator('.me-card [data-stock="PL:CDR"]').tap()
  await expect(bubble(page)).toContainText('CD Projekt RED')
  await expect(page.locator('.me-back')).toHaveAttribute('inert', '')
})

test('Karol Kowalczyk i Droga do Wall Street to jeden team ze zdjęciem', async ({ page, request }) => {
  expect(crews).toHaveLength(12)
  expect(crews).toContain('Karol Kowalczyk')
  expect(crews).not.toContain('Droga do Wall Street')
  // Nazwy kanału też nikt nie zajmie.
  for (const nick of ['Droga do Wall Street', 'DrogaDoWallStreet', 'droga_do_wallstreet'])
    expect(reserved(nick), nick).toBe('Karol Kowalczyk')
  for (const file of ['team-karol-kowalczyk.webp', 'team-karol-kowalczyk-mini.webp'])
    expect((await request.get('/' + file)).headers()['content-type']).toBe('image/webp')

  // Skład zatwierdzony dla starego teamu przechodzi na Karola.
  const picks = ['CDR', 'XTB', 'NVDA', 'AAPL'].map((symbol, i) => ({
    symbol,
    name: symbol,
    country: i < 2 ? 'PL' : 'US',
    market: 'X',
  }))
  // Skład widać tylko zalogowanemu właścicielowi.
  await page.addInitScript(
    (entry) => {
      localStorage.setItem('bazarek.27.entry', JSON.stringify(entry))
      localStorage.setItem('bazarek.27.provider', JSON.stringify('Discord'))
    },
    {
      picks,
      wild: '',
      category: '',
      nick: 'Dawny27',
      team: 'Droga do Wall Street',
      reason: '',
      accepted: true,
    },
  )
  await page.goto('/')
  await page.locator('.hero-caption .pill').click()
  await expect(modal(page).locator('.ticket')).toContainText('Karol Kowalczyk')
  await button(page, 'Zamknij').click()
  await expect(page.locator('.groups details')).toHaveCount(12)
  await expect(page.locator('body')).not.toContainText('Droga do Wall Street')
})

test.describe('z ruchem', () => {
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'no-preference' }))

  const sample = (page: Page, time: number) =>
    page.evaluate(
      (time) =>
        new Promise<number[]>((done) => {
          const seen: number[] = []
          const start = performance.now()
          const step = () => {
            seen.push(scrollY)
            if (performance.now() - start < time) requestAnimationFrame(step)
            else done(seen)
          }
          step()
        }),
      time,
    )

  test('„Przewiń” jedzie płynnie, hamuje i ustępuje kółku myszy', async ({ page, isMobile }) => {
    await page.goto('/')
    const next = page.locator('.scroll-next')
    await expect(next).toBeVisible()
    await page.waitForTimeout(600)
    await next.click()
    const seen = await sample(page, 1600)
    const end = seen[seen.length - 1]
    expect(end).toBeGreaterThan(200)
    // Żadnego cofnięcia ani skoku: po drodze jest wiele pośrednich położeń.
    expect(seen.every((y, i) => !i || y >= seen[i - 1])).toBe(true)
    expect(new Set(seen.filter((y) => y > 5 && y < end - 5).map(Math.round)).size).toBeGreaterThan(8)
    expect(await page.evaluate(() => scrollY)).toBe(end)
    if (isMobile) return

    await next.click()
    await page.waitForTimeout(250)
    await page.mouse.wheel(0, -120)
    await page.waitForTimeout(1700)
    // Bez przerwania strona dojechałaby do następnego hasła.
    expect(await page.evaluate(() => scrollY)).toBeLessThan(end * 1.6)
  })

  // Przed startem pierwsze są zapisy, jeszcze bez pasków, a w trakcie sezonu ranking.
  for (const [stage, name, id, above] of [
    ['przed', /zapisy/i, '#zapisy', '.mast'],
    ['trwa', /ranking/i, '#ranking', '.market-tape--gpw'],
  ] as const) {
    test(
      'ostatnie „Przewiń” ustawia pierwszą sekcję równo pod nagłówkiem albo paskiem: ' + id,
      async ({ page }) => {
        await page.goto('/?etap=' + stage)
        const next = page.locator('.scroll-next')
        await page.waitForTimeout(600)
        for (let i = 0; i < 8 && !(await next.innerText()).match(name); i++) {
          await next.click()
          await page.waitForTimeout(1500)
        }
        await expect(next).toContainText(name)
        await next.click()
        await expect
          .poll(
            () =>
              page.evaluate(
                ([id, above]) => {
                  const top = document.querySelector(id)!.getBoundingClientRect().top
                  // Pasek powstaje dopiero, gdy ranking dojedzie na miejsce.
                  const bottom = document.querySelector(above)?.getBoundingClientRect().bottom
                  return bottom === undefined ? Infinity : Math.abs(top - bottom)
                },
                [id, above],
              ),
            { timeout: 6000 },
          )
          .toBeLessThan(2)
      },
    )
  }
})

test('przy ograniczonym ruchu „Przewiń” przeskakuje od razu', async ({ page }) => {
  await page.goto('/')
  await page.locator('.scroll-next').click()
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(200)
})
