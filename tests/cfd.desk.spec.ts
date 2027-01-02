import { offered } from '../src/cfd/market'
import { expect, pokaz, test, type Page } from './base'
import {
  chart,
  choose,
  DAY,
  exchange,
  join,
  kept,
  list,
  mine,
  MINUTE,
  moves,
  notes,
  quick,
  ranking,
  SAVE,
  ticket,
  title,
  visit,
} from './cfd.base'

// Terminal gry: zlecenia i alarmy z wykresu, rysunki, wskaźniki, układy strony, lista instrumentów i powiadomienia.
const pins = (page: Page) => page.locator('.desk-pin')
const sheet = (page: Page, name: string) => page.getByRole('dialog', { name })
const open = async (page: Page, isMobile: boolean, name: RegExp) => {
  if (isMobile) await page.getByRole('button', { name: 'Menu gry' }).click()
  await page.getByRole('navigation', { name: 'Menu gry' }).getByRole('button', { name }).click()
}
// Punkt wykresu podany w ułamkach szerokości i wysokości.
const at = async (page: Page, x: number, y: number) => {
  await chart(page)
    .first()
    .evaluate((node) => node.scrollIntoView({ block: 'center' }))
  const box = (await chart(page).first().boundingBox())!
  return [box.x + box.width * x, box.y + box.height * y] as const
}
const drag = async (page: Page, from: readonly [number, number], to: readonly [number, number]) => {
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 3 })
  await page.mouse.move(...to, { steps: 3 })
  await page.mouse.up()
}
const spill = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const sorts = (page: Page) => list(page).getByRole('group', { name: 'Sortowanie i filtry' })
// Które przyciski paska nie mieszczą się w nim w całości i z której strony jego krawędź blaknie.
const strips = (page: Page) =>
  page.locator('.desk-tabs:visible').evaluateAll((all) =>
    all.map((strip) => {
      const own = strip.getBoundingClientRect(),
        stops = getComputedStyle(strip).maskImage.match(/rgba?\([^)]*\)/g) ?? [],
        clear = (color = '') => /^rgba.*, 0\)$/.test(color)
      const cut = [...strip.children].filter((chip) => {
        const box = chip.getBoundingClientRect(),
          text = document.createRange()
        text.selectNodeContents(chip)
        return (
          Math.min(box.left - own.left, own.right - box.right, box.top - own.top, own.bottom - box.bottom) <
            -0.5 || text.getBoundingClientRect().width > box.width - 3
        )
      })
      return {
        name: strip.getAttribute('aria-label'),
        cut: cut.map((chip) => chip.textContent),
        chosen: cut.some((chip) => chip.getAttribute('aria-pressed') === 'true'),
        fade: [clear(stops[0]) && 'lewa', clear(stops.at(-1)) && 'prawa'].filter(Boolean),
      }
    }),
  )
const sortStrip = async (page: Page) =>
  (await strips(page)).find(({ name }) => name === 'Sortowanie i filtry')!

test('w święta po północy krypto gra dalej, a WIG20 czeka na najbliższą sesję', async ({ page, context }) => {
  await exchange(context, { now: Date.parse('2026-12-25T00:21:00+01:00') })
  await join(page)
  await choose(page, /^WIG20 Rynek zamknięty/)
  await expect(page.locator('.desk-chart')).toContainText(/Rynek ruszy .*9:15/)
  await expect(ticket(page).getByRole('button', { name: /^Kup ×/ })).toBeDisabled()
  await expect(quick(page).getByRole('button', { name: /^Kup/ })).toBeDisabled()
  await choose(page, /^Bitcoin/)
  await expect(ticket(page).getByRole('button', { name: /^Kup ×/ })).toBeEnabled()
  await expect(quick(page).getByRole('button', { name: /^Kup/ })).toBeEnabled()
})

for (const [when, now, heads, shut] of [
  [
    'w niedzielę',
    '2026-12-27T17:44:00+01:00',
    ['na żywo', 'otwarte: 24/7', 'otwarte: 24/7', 'otwarte: 24/7', /^zamknięte do /],
    15,
  ],
  [
    'we wtorek rano',
    '2026-12-22T10:00:00+01:00',
    ['na żywo', 'otwarte: GPW, UE, 24/7', 'otwarte: GPW, UE, UK, 24/7', 'otwarte: 24/7', 'na żywo'],
    4,
  ],
  [
    'we wtorek po południu',
    '2026-12-22T16:00:00+01:00',
    ['na żywo', 'otwarte: GPW, USA, UE, 24/7', 'otwarte: USA, GPW, UE, UK, 24/7', 'na żywo', 'na żywo'],
    0,
  ],
] as const)
  test(`lista rozróżnia otwarte i zamknięte rynki ${when}`, async ({ page, context }) => {
    await exchange(context, { now: Date.parse(now) })
    await join(page)
    const lines = page.locator('.desk-assets h2 small')
    await expect(lines).toHaveText([...heads])
    const asleep = page.locator('.desk-rows li.closed')
    await expect(asleep).toHaveCount(shut)
    // Kolor zmiany i pełne barwy logo ma tylko to, czym da się teraz handlować.
    const looks = (rows: string) =>
      page.locator(`.desk-rows ${rows} .desk-asset:not([aria-current='true'])`).evaluateAll((list) => [
        ...new Set(
          list.map((row) => {
            const [name, change] = ['b', 'em'].map((part) => getComputedStyle(row.querySelector(part)!).color)
            return `${name === change ? 'szara' : 'kolorowa'} ${getComputedStyle(row.firstElementChild!).filter}`
          }),
        ),
      ])
    expect(await looks('li:not(.closed, .desk-more)')).toEqual(['kolorowa none'])
    if (!shut) return
    expect(await looks('li.closed')).toEqual(['szara grayscale(1)'])
    await expect(asleep.first().getByRole('button').first()).toHaveAttribute(
      'title',
      /zamknięte do (pon\. )?\d+:\d\d$/,
    )
    // Po kliknięciu filtra grupy opis mówi to samo.
    await page.getByRole('button', { name: 'Akcje', exact: true }).click()
    await expect(page.locator('.desk-hint')).toContainText(
      shut === 15 ? 'Otwarte: 24/7.' : 'Otwarte: GPW, UE, 24/7.',
    )
  })

test('stop loss i take profit ustawisz na wykresie przed zakupem i zdejmiesz po nim', async ({
  page,
  context,
}) => {
  const market = await exchange(context)
  await join(page)
  await quick(page).getByRole('button', { name: 'Stop loss' }).click()
  await quick(page).getByRole('button', { name: 'Take profit' }).click()
  // Zlecenie obok pokazuje to samo, a wykres rysuje obie ceny przed zakupem.
  await expect(
    ticket(page).getByRole('group', { name: 'Stop loss' }).getByRole('button', { name: '-50%' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(pins(page).filter({ hasText: 'Stop loss' })).toContainText('-50% -500 $')
  await expect(pins(page).filter({ hasText: 'Take profit' })).toContainText('+100% +1 000 $')

  await quick(page).getByRole('button', { name: /^Kup/ }).click()
  await expect(pins(page).filter({ hasText: /^SL/ })).toContainText('SL -50% -500 $')
  await expect(pins(page).filter({ hasText: /^TP/ })).toContainText('TP +100% +1 000 $')
  await page.getByRole('button', { name: 'Usuń take profit, Bitcoin' }).click()
  await expect(pins(page).filter({ hasText: /^TP/ })).toHaveCount(0)
  // Przy dźwigni ×20 połowa wkładu znika po spadku o 2,5%.
  market.trade(48_700)
  await expect(mine(page).getByRole('button', { name: 'Historia (1)' })).toBeVisible()
  await mine(page).getByRole('button', { name: 'Historia (1)' }).click()
  await expect(mine(page).getByRole('listitem')).toContainText('stop loss')
})

test('zlecenie z wykresu czeka na swoją cenę i wchodzi z SL i TP', async ({ page, context }) => {
  const market = await exchange(context)
  await join(page)
  await quick(page).getByRole('button', { name: 'Stop loss' }).click()
  await quick(page).getByRole('button', { name: 'Take profit' }).click()
  await quick(page).getByRole('button', { name: 'Złóż zlecenie stop/limit z wykresu z SL i TP' }).click()
  const card = page.getByRole('group', { name: 'Zlecenie z wykresu' })
  await expect(card).toContainText('Kup limit')
  // Na telefonie karta staje w miejscu dużych przycisków, więc nie trzeba do niej przewijać.
  await expect(card.getByRole('button', { name: 'Złóż zlecenie' })).toBeInViewport({ ratio: 1 })
  await card.getByRole('button', { name: 'Złóż zlecenie' }).click()
  await expect(card).toHaveCount(0)
  await expect(mine(page).getByRole('button', { name: 'Zlecenia (1)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(mine(page).getByRole('listitem')).toContainText('Kup limit')
  await expect(notes(page)).toContainText('Bitcoin: zlecenie złożone')

  const [order] = (await kept(page, SAVE)).account.orders
  expect(order.price).toBeLessThan(50_000)
  // Kupno idzie po cenie z doliczonym spreadem, więc kurs musi zejść trochę niżej.
  market.trade(order.price - 40)
  await expect(mine(page).getByRole('button', { name: 'Otwarte (1)' })).toBeVisible()
  const { account } = await kept(page, SAVE)
  expect(account.orders).toHaveLength(0)
  expect(account.open[0]).toMatchObject({ asset: 'BTC', long: true, sl: -0.5, tp: 1 })
})

test('linię zlecenia przeciągniesz myszą, a prawy przycisk otwiera menu przy cenie', async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(isMobile, 'Na telefonie cenę zmieniają przyciski.')
  await exchange(context)
  await join(page)
  await quick(page)
    .getByRole('button', { name: /stop\/limit/ })
    .click()
  const card = page.getByRole('group', { name: 'Zlecenie z wykresu' }),
    label = pins(page).filter({ hasText: 'Kup limit' })
  await expect(card).toContainText('Kup limit')
  const before = await card.locator('p').innerText(),
    box = (await label.boundingBox())!,
    height = (await chart(page).boundingBox())!.height,
    [x, y] = [box.x + 14, box.y + box.height / 2]
  await drag(page, [x, y], [x, y - height * 0.6])
  // Zlecenie kupna nad bieżącą ceną to stop, a pod nią limit.
  await expect(card).toContainText('Kup stop')
  expect(await card.locator('p').innerText()).not.toBe(before)
  await card.getByRole('button', { name: 'Anuluj' }).click()
  await expect(card).toHaveCount(0)

  await page.mouse.click(...(await at(page, 0.6, 0.3)), { button: 'right' })
  await page.getByRole('button', { name: /^Narysuj linię/ }).click()
  await expect.poll(() => kept(page, 'cfd-rysunki.BTC')).toHaveLength(1)
  await page.mouse.click(...(await at(page, 0.6, 0.3)), { button: 'right' })
  await page.getByRole('button', { name: /^Ustaw alarm/ }).click()
  await expect(page.getByRole('button', { name: /^Usuń alarm przy/ })).toHaveCount(1)
})

test('alarm cenowy dzwoni raz, a z wykresu da się go schować', async ({ page, context }) => {
  const market = await exchange(context)
  await join(page)
  await page.locator('.desk-tools').getByRole('button', { name: 'Alarmy cenowe' }).click()
  const box = sheet(page, 'Alarmy cenowe'),
    pin = page.getByRole('button', { name: /^Usuń alarm przy/ })
  await box.getByRole('button', { name: '-0,25%' }).click()
  await box.getByRole('button', { name: 'Ustaw alarm pod ceną' }).click()
  await expect(box.getByRole('listitem')).toContainText('gdy spadnie do 49 875')
  await expect(pin).toHaveCount(1)
  await box.getByRole('button', { name: 'Ukryj na wykresie' }).click()
  await expect(pin).toHaveCount(0)
  await box.getByRole('button', { name: 'Pokaż na wykresie' }).click()
  await expect(pin).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)

  market.trade(49_870)
  await expect(notes(page)).toContainText('Bitcoin: alarm cenowy')
  await expect(pin).toHaveCount(0)
  market.trade(50_000)
  market.trade(49_860)
  await expect(page.locator('.desk-chart header')).toContainText('49 860')
  expect((await kept(page, 'powiadomienia.Gracz_Discord')).list).toHaveLength(1)
})

test('powiadomienia można wyłączyć w całości albo po jednym rodzaju', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  const bell = page.locator('.desk-status').getByRole('button', { name: /^Powiadomienia/ }),
    buy = quick(page).getByRole('button', { name: /^Kup/ }),
    box = sheet(page, 'Powiadomienia')
  await buy.click()
  await expect(notes(page)).toContainText('Bitcoin: pozycja otwarta')
  await expect(bell).toHaveAccessibleName('Powiadomienia, nowe: 1')
  await bell.click()
  await expect(bell).toHaveAccessibleName('Powiadomienia')
  await expect(box.getByRole('listitem')).toHaveCount(1)

  const settings = box.getByRole('button', { name: 'Ustawienia powiadomień' })
  await settings.click()
  await box.getByRole('switch', { name: 'Zlecenia i pozycje' }).click()
  await page.keyboard.press('Escape')
  await buy.click()
  await expect(mine(page).getByRole('button', { name: 'Otwarte (2)' })).toBeVisible()
  await expect(notes(page)).not.toContainText('Bitcoin')
  await expect(bell).toHaveAccessibleName('Powiadomienia')
  // Na liście i tak zostaje ślad.
  await bell.click()
  await expect(box.getByRole('listitem')).toHaveCount(2)

  await settings.click()
  await box.getByRole('switch', { name: 'Powiadomienia na ekranie' }).click()
  await expect(box.getByRole('switch', { name: 'Alarmy cenowe' })).toBeDisabled()
  await page.reload()
  await bell.click()
  await settings.click()
  await expect(box.getByRole('switch', { name: 'Powiadomienia na ekranie' })).toHaveAttribute(
    'aria-checked',
    'false',
  )
})

test('powiadomienie dociera na stronę główną i prowadzi do gry, a po wylogowaniu znika', async ({
  page,
  context,
  isMobile,
}) => {
  const market = await exchange(context)
  await join(page)
  await ticket(page).getByRole('button', { name: '×100', exact: true }).click()
  await quick(page).getByRole('button', { name: /^Kup/ }).click()
  await expect(mine(page).getByRole('button', { name: 'Otwarte (1)' })).toBeVisible()
  await open(page, isMobile, /^Start$/)
  await expect(page).toHaveURL(/#start$/)
  await expect(async () => {
    market.trade(49_400)
    await expect(notes(page)).toContainText(/margin call/i, { timeout: 1500 })
  }).toPass()
  await notes(page)
    .getByRole('button', { name: /margin call/i })
    .click()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(page.locator('.desk-top')).toContainText('9 000,00 $')
  await page.getByRole('button', { name: 'Rozłącz się' }).click()

  await quick(page).getByRole('button', { name: /^Kup/ }).click()
  await expect(notes(page)).toContainText('Bitcoin: pozycja otwarta')
  await open(page, isMobile, /^Wyloguj$/)
  await expect(page.locator('.desk')).toHaveCount(0)
  await expect(notes(page)).toHaveCount(0)
})

test('wskaźniki, strategia i własny szablon zostają po odświeżeniu', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  await choose(page, /^Złoto/)
  const button = page.locator('.desk-tools').getByRole('button', { name: /^Wskaźniki/ }),
    menu = sheet(page, 'Wskaźniki, strategie i szablony'),
    kinds = async () => (await kept(page, 'cfd-wyglad')).studies.map((s: { kind: string }) => s.kind)
  await button.click()
  await menu.getByRole('button', { name: /^RSI/ }).click()
  await menu.getByRole('button', { name: /^SuperTrend/ }).click()
  await expect.poll(kinds).toHaveLength(2)
  const own = await kinds()
  await menu.getByRole('button', { name: 'Strategie' }).click()
  await menu.getByRole('button', { name: /^Przecięcie średnich/ }).click()
  await expect(menu).toContainText('bez dźwigni i po odjęciu spreadu')
  await menu.getByRole('button', { name: 'Szablony' }).click()
  await menu.getByRole('textbox', { name: 'Nazwa szablonu' }).fill('Mój zestaw')
  await menu.getByRole('button', { name: 'Zapisz obecne' }).click()
  // Gotowy szablon podmienia wskaźniki, a własny je przywraca.
  await menu.getByRole('listitem').last().getByRole('button').first().click()
  await expect.poll(kinds).not.toEqual(own)
  await menu.getByRole('button', { name: /^Mój zestaw/ }).click()
  await expect.poll(kinds).toEqual(own)
  await page.reload()
  await button.click()
  await expect(menu.getByRole('button', { name: /^Usuń wskaźnik/ })).toHaveCount(2)
  await menu.getByRole('button', { name: /^Usuń wskaźnik RSI/ }).click()
  await expect(menu.getByRole('button', { name: /^Usuń wskaźnik/ })).toHaveCount(1)
})

test('cztery wykresy mają własne instrumenty, świece i przyciski', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  await page.getByRole('button', { name: 'Liczba wykresów' }).click()
  await page.getByRole('button', { name: 'Cztery wykresy naraz' }).click()
  await expect(chart(page)).toHaveCount(4)
  await page.getByRole('button', { name: 'Wybierz wykres: Złoto' }).click()
  await expect(page.locator('#desk-asset')).toHaveText('Złoto')
  await choose(page, /^Srebro/)
  const second = page.locator('.desk-cell').nth(1)
  await expect(second.getByRole('button', { name: 'Wybierz wykres: Srebro' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await second.getByRole('button', { name: /^Jedna świeca/ }).click()
  await sheet(page, 'Jedna świeca: 1 minuta')
    .getByRole('button', { name: /^1 godzina/ })
    .click()
  await second.getByRole('button', { name: /^Kup/ }).click()
  await expect(mine(page).getByRole('listitem')).toContainText('Srebro')
  await page.reload()
  await expect(chart(page)).toHaveCount(4)
  await expect(second.getByRole('button', { name: 'Jedna świeca: 1 godzina' })).toBeVisible()
  await expect.poll(() => spill(page)).toBeLessThanOrEqual(0)
})

test('skalę wykresu przełączysz przyciskami przy osi', async ({ page, context, isMobile }) => {
  await exchange(context)
  await join(page)
  await choose(page, /^Złoto/)
  const scale = page.getByRole('group', { name: 'Skala wykresu' }),
    [part, log, auto] = ['procentowa', 'logarytmiczna', 'automatyczna'].map((name) =>
      scale.getByRole('button', { name: 'Skala ' + name }),
    ),
    look = () => chart(page).evaluate((node) => (node as HTMLCanvasElement).toDataURL())
  const plain = await look()
  await part.click()
  await expect(part).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(look).not.toBe(plain)
  await log.click()
  await expect(log).toHaveAttribute('aria-pressed', 'true')
  await expect(part).toHaveAttribute('aria-pressed', 'false')
  await log.click()
  await expect(log).toHaveAttribute('aria-pressed', 'false')
  await expect(auto).toHaveAttribute('aria-pressed', 'true')
  if (isMobile) return
  // Przeciągnięcie osi wyłącza skalę automatyczną.
  await drag(page, await at(page, 0.98, 0.4), await at(page, 0.98, 0.6))
  await expect(auto).toHaveAttribute('aria-pressed', 'false')
  await auto.click()
  await expect(auto).toHaveAttribute('aria-pressed', 'true')
})

test('każdy układ strony mieści się w oknie', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'Na telefonie układ jest jeden.')
  await exchange(context)
  await join(page)
  const pick = async (name: string | RegExp) => {
    await page.getByRole('button', { name: 'Układ strony' }).click()
    await sheet(page, 'Układ strony').getByRole('button', { name }).click()
  }
  for (const [name, css] of [
    ['Pionowy', /\btall\b/],
    ['Poziomy', /\bflat\b/],
    ['Domyślny', /\busual\b/],
  ] as const) {
    await pick(name)
    await expect(page.locator('.desk')).toHaveClass(css)
    for (const [width, height] of [
      [1178, 700],
      [1483, 856],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const all = [
                ...document.querySelectorAll(
                  '.desk-rail, .desk-top, .desk-assets, .desk-chart, .desk-quick, .desk-mine, .desk-rank, .desk-ticket, .desk-moves',
                ),
              ]
              const outside = all.filter((node) => {
                const box = node.getBoundingClientRect()
                return box.top < 0 || box.left < 0 || box.right > innerWidth || box.bottom > innerHeight
              })
              const { clientWidth, clientHeight } = document.querySelector('.desk-canvas')!
              return {
                panels: all.length,
                outside: outside.map((node) => node.className),
                canvas: clientWidth > 320 && clientHeight > 180,
              }
            }),
          `${name}, ${width} na ${height}`,
        )
        .toEqual({ panels: 9, outside: [], canvas: true })
      // Wszystkie filtry widać naraz. Inne paski najwyżej się przewijają i nie urywają się wtedy bez śladu.
      await expect
        .poll(
          async () => ({
            filtry: (await sortStrip(page)).cut,
            urwane: (await strips(page)).filter(
              ({ cut, fade, chosen }) => chosen || (cut.length > 0 && !fade.length),
            ),
          }),
          `paski: ${name}, ${width} na ${height}`,
        )
        .toEqual({ filtry: [], urwane: [] })
    }
  }
  await pick(/^Pełny ekran/)
  await expect(mine(page)).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(mine(page)).toBeVisible()
  await pick(/^Fullscreen/)
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true)
  await pick(/^Fullscreen/)
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false)
})

// Tu potrzeba wielu graczy, więc te testy biorą stronę z wymyślonymi rywalami.
test.describe('z rywalami', () => {
  test.use({ baseURL: pokaz })

  test('instrumenty znajdziesz, przefiltrujesz i oznaczysz gwiazdką', async ({ page, context }) => {
    await exchange(context)
    await join(page)
    const rows = list(page).locator('.desk-asset'),
      find = list(page).getByRole('searchbox', { name: 'Szukaj instrumentu' }),
      sort = (name: string) =>
        list(page).getByRole('group', { name: 'Sortowanie i filtry' }).getByRole('button', { name })
    // Krypto i walut jest dużo, więc na wspólnej liście stoi osiem i sześć.
    await expect(rows).toHaveCount(26)
    await find.fill('zloto')
    // Koszyk surowców też ma w sobie złoto, ale stoi niżej.
    await expect(rows.locator('b')).toHaveText(['Złoto', 'Koszyk surowców ETF'])
    await find.press('Enter')
    await expect(page.locator('#desk-asset')).toHaveText('Złoto')
    await find.fill('nie ma takiego')
    await expect(list(page)).toContainText('Nie ma instrumentu „nie ma takiego”.')
    await list(page).getByRole('button', { name: 'Wyczyść szukanie' }).click()
    await expect(rows).toHaveCount(26)

    await sort('Indeksy').click()
    await expect(rows).toHaveCount(offered.filter(({ group }) => group === 'Indeksy').length)
    await list(page).getByRole('button', { name: 'Ulubione: WIG20', exact: true }).click()
    await sort('Ulubione').click()
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText('WIG20')
    await sort('Hot').click()
    const rates = (await rows.locator('em').allTextContents()).map((text) =>
      Math.abs(Number(text.replace('%', '').replace(',', '.'))),
    )
    expect(rates).toHaveLength(offered.length)
    expect(rates).toEqual([...rates].sort((a, b) => b - a))
    await sort('Sentyment').click()
    await expect(rows.first()).toContainText(/\d+% na wzrost, \d+% na spadek/)
    await sort('Popularne').click()
    await expect(rows.first()).toContainText(/Transakcje przez dobę: \d+/)
    await page.reload()
    await expect(sort('Popularne')).toHaveAttribute('aria-pressed', 'true')
  })
})

test('na wąskim ekranie pasek filtrów zdradza, że jest ich więcej, i dosuwa wybrany', async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(!isMobile, 'Na komputerze widać wszystkie filtry naraz.')
  await exchange(context)
  await join(page)
  const strip = sorts(page),
    chosen = strip.locator('[aria-pressed="true"]'),
    own = () => sortStrip(page)
  await expect(chosen).toHaveText('Wszystkie')
  await expect.poll(own).toMatchObject({ chosen: false, fade: ['prawa'] })
  await strip.getByRole('button', { name: 'Sentyment' }).click()
  await expect.poll(own).toMatchObject({ chosen: false, fade: ['lewa', 'prawa'] })
  await strip.evaluate((node) => node.scrollTo({ left: 9999, behavior: 'instant' }))
  await expect.poll(own).toMatchObject({ chosen: true, fade: ['lewa'] })
  expect((await own()).cut).not.toContain('Waluty')
  // Po powrocie do gry wybrany filtr znowu jest w kadrze.
  await page.reload()
  await expect(chosen).toHaveText('Sentyment')
  await expect.poll(own).toMatchObject({ chosen: false, fade: ['lewa', 'prawa'] })
})

test('Market Watch pokazuje wybrane kolumny w wybranej kolejności', async ({ page, context }) => {
  await exchange(context)
  await join(page)
  const gear = list(page).getByRole('button', { name: 'Personalizuj Market Watch' }),
    box = sheet(page, 'Personalizuj Market Watch'),
    watch = async () => (await kept(page, 'cfd-wyglad'))?.watch
  await gear.click()
  await box.getByRole('button', { name: 'Spread', exact: true }).click()
  const handle = box.getByRole('button', { name: /^Przesuń: Spread/ })
  for (let i = 0; i < 6; i++) await handle.press('ArrowUp')
  await expect(handle).toHaveAccessibleName('Przesuń: Spread, miejsce 1 z 7')
  await box.getByRole('button', { name: '1W' }).click()
  // Anulowanie niczego nie zmienia.
  await box.getByRole('button', { name: 'Anuluj' }).click()
  await expect(box).toHaveCount(0)
  expect(await watch()).toBeUndefined()

  await gear.click()
  await box.getByRole('button', { name: 'Zaznacz wszystko' }).click()
  await box.getByRole('button', { name: 'Potwierdź' }).click()
  await expect(list(page).locator('.desk-asset').first()).toContainText(/Bid.*Ask.*Spread.*Min.*Max/)
  await expect.poll(() => spill(page)).toBeLessThanOrEqual(0)
  await page.reload()
  await expect(list(page).locator('.desk-asset').first()).toContainText('Spread')
})

test('menu gry otwiera panele i pokazuje stan połączenia', async ({ page, context, isMobile }) => {
  await exchange(context)
  await join(page)
  const link = page.locator('.desk-status .desk-link-state')
  await expect(link).toContainText(/Połączono, \d+ ms/)
  await open(page, isMobile, /^Godziny rynków$/)
  await expect(sheet(page, 'Godziny rynków')).toContainText('W dni robocze od 9:15 do 17:15')
  await page.keyboard.press('Escape')
  await expect(sheet(page, 'Godziny rynków')).toHaveCount(0)
  if (!isMobile) {
    // Zamknięcie panelu nie rozwija paska z powrotem, a przejście klawiszem Tab tak.
    const rail = page.locator('.desk-rail')
    await expect(rail).not.toHaveClass(/\bopen\b/)
    await page.keyboard.press('Tab')
    await expect(rail).toHaveClass(/\bopen\b/)
  }
  await open(page, isMobile, /^Ranking$/)
  await expect(ranking(page)).toBeInViewport()
  await open(page, isMobile, /^Ustawienia$/)
  await expect(sheet(page, 'Wygląd')).toBeVisible()
  await page.keyboard.press('Escape')
  await context.setOffline(true)
  await expect(link).toContainText('Brak internetu')
  await context.setOffline(false)
  await expect(link).toContainText(/Połączono/, { timeout: 20_000 })
  if (!isMobile) {
    await page.getByRole('button', { name: 'Zablokuj pasek' }).click()
    await page.mouse.move(700, 400)
    await expect(page.locator('.desk')).toHaveClass(/\brailed\b/)
    await expect
      .poll(async () => (await page.locator('.desk-rail').boundingBox())!.width)
      .toBeGreaterThan(120)
    await expect.poll(() => spill(page)).toBeLessThanOrEqual(0)
  }
  await open(page, isMobile, /^Moje konto$/)
  await expect(page).toHaveURL(/#panel$/)
})

test('rysunek zostaje po odświeżeniu, da się go zablokować, schować, usunąć i przywrócić', async ({
  page,
  context,
  isMobile,
}) => {
  await exchange(context)
  await join(page)
  await choose(page, /^Złoto/)
  const kit = page.getByRole('toolbar', { name: 'Narzędzia do rysowania' }),
    press = (name: string) => kit.getByRole('button', { name, exact: true }).click(),
    item = (group: string, name: RegExp) => sheet(page, group).getByRole('button', { name }).click(),
    shapes = () => kept(page, 'cfd-rysunki.HLGOLD')
  const pencil = () => page.getByRole('button', { name: 'Rysowanie' }).click()
  if (isMobile) await pencil()
  await press('Linie')
  await item('Linie', /^Linia trendu/)
  await expect(page.locator('.desk-guide')).toContainText('Kliknij początek i koniec linii.')
  await drag(page, await at(page, 0.3, 0.5), await at(page, 0.6, 0.7))
  await expect.poll(shapes).toHaveLength(1)
  await expect(page.locator('.desk-guide')).toHaveCount(0)

  // Zaznaczony rysunek zmienia kolor, a klawisz Delete go usuwa.
  await page
    .getByRole('group', { name: 'Wybrany rysunek' })
    .getByRole('button', { name: 'Kolor 2 z 6' })
    .click()
  await expect.poll(async () => (await shapes())[0].color).toBe('#ffd166')
  await page.keyboard.press('Delete')
  await expect.poll(shapes).toHaveLength(0)
  await press('Cofnij zmianę w rysunkach')
  await expect.poll(shapes).toHaveLength(1)

  await press('Formacje')
  await item('Formacje', /^Formacja ABCD/)
  for (const [x, y] of [
    [0.3, 0.75],
    [0.4, 0.45],
    [0.5, 0.65],
    [0.6, 0.4],
  ])
    await page.mouse.click(...(await at(page, x, y)))
  await expect
    .poll(async () => (await shapes()).map((s: { kind: string }) => s.kind))
    .toEqual(['trend', 'abcd'])
  await page.reload()
  await expect(chart(page)).toBeVisible()
  expect(await shapes()).toHaveLength(2)

  if (isMobile) await pencil()
  const saved = JSON.stringify(await shapes())
  await press('Zablokuj rysunki')
  await drag(page, await at(page, 0.35, 0.6), await at(page, 0.5, 0.8))
  expect(JSON.stringify(await shapes())).toBe(saved)
  await press('Ukryj na wykresie')
  await item('Ukryj na wykresie', /^Rysunki/)
  await expect.poll(async () => (await kept(page, 'cfd-wyglad')).hide).toEqual(['shapes'])
  await page.keyboard.press('Escape')
  await press('Usuń')
  await item('Usuń', /^Usuń rysunki/)
  await expect.poll(shapes).toHaveLength(0)
})

test('panele i okienka mieszczą się na najwęższym telefonie', async ({ page, context, isMobile }) => {
  test.skip(!isMobile, 'Szerokość telefonu.')
  await page.setViewportSize({ width: 320, height: 640 })
  await exchange(context)
  await join(page)
  await page.getByRole('button', { name: 'Rysowanie' }).click()
  const fits = async (name: string) => {
    const box = sheet(page, name)
    await expect(box).toBeVisible()
    await expect
      .poll(
        () =>
          box.evaluate((node) => {
            const own = node.getBoundingClientRect()
            const out = [...node.querySelectorAll('button, input, b, small, span, li')].filter((e) => {
              const { width, left, right } = e.getBoundingClientRect()
              return width > 0 && (left < own.left - 1 || right > own.right + 1)
            })
            return {
              inside:
                own.left >= 0 && own.right <= innerWidth && own.top >= 0 && own.bottom <= innerHeight + 1,
              out: out.map((e) => e.className || e.textContent),
              page: document.documentElement.scrollWidth - innerWidth,
            }
          }),
        name,
      )
      .toEqual({ inside: true, out: [], page: 0 })
    await page.keyboard.press('Escape')
    await expect(box).toHaveCount(0)
  }
  for (const [button, name] of [
    ['Personalizuj Market Watch', 'Personalizuj Market Watch'],
    ['Wskaźniki, strategie i szablony', 'Wskaźniki, strategie i szablony'],
    ['Liczba wykresów', 'Liczba wykresów'],
    ['Wygląd', 'Wygląd'],
    ['Linie', 'Linie'],
    ['Tekst', 'Tekst'],
    ['Emoji', 'Emoji'],
    ['Ukryj na wykresie', 'Ukryj na wykresie'],
  ]) {
    await page.getByRole('button', { name: button, exact: true }).click()
    await fits(name)
  }
  for (const name of ['Alarmy cenowe', 'Powiadomienia', 'Godziny rynków']) {
    await open(page, true, new RegExp(`^${name}$`))
    await fits(name)
  }
})

test('dwie pozycje z tej samej chwili to dwa osobne ruchy', async ({ page, context }) => {
  const doubled: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('same key')) doubled.push(message.text())
  })
  await exchange(context)
  // Jedna cena potrafi otworzyć albo zamknąć kilka pozycji naraz.
  const one = { asset: 'BTC', long: true, stake: 500, lever: 5, entry: 50_000, at: DAY - MINUTE, seen: DAY }
  await visit(page, '/#cfd-gra', {
    cash: 9000,
    open: [
      { ...one, id: 'a' },
      { ...one, id: 'b' },
    ],
  })
  await expect(
    moves(page).getByRole('listitem').filter({ hasText: 'otwierasz long ×5, Bitcoin' }),
  ).toHaveCount(2)
  expect(doubled).toEqual([])
})
