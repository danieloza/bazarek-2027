import { MONTH, pack, startOf, WEEK, YEAR } from '../src/cfd/calendar'
import { history } from '../src/cfd/feed'
import { amount } from '../src/cfd/format'
import { assetOf, type Candle } from '../src/cfd/market'
import { expect, test, type Page } from './base'
import { chart, choose, exchange, join, kept } from './cfd.base'
import { candlesAt, quoteAt } from './cfd.prices'

// Świece tygodniowe, miesięczne i roczne: kalendarz, dwa źródła krypto i to, co widać na osi.
const DAY = 864e5
const day = (text: string) => Date.parse(text + 'T00:00:00Z')

test.describe('bez przeglądarki', () => {
  test.skip(({ isMobile, browserName }) => isMobile || browserName === 'webkit', 'Same rachunki.')

  // Giełda oddaje 720 ostatnich dni i ten, który trwa, a debut mówi, od kiedy notuje monetę.
  let now = 0,
    debut = 0,
    older: Candle[] | null = [],
    asked: string[] = []
  const real = { fetch: globalThis.fetch, now: Date.now }
  test.beforeEach(() => {
    Object.assign(globalThis, {
      fetch: async (input: string) => {
        const { pathname, searchParams: query } = new URL(input, 'http://localhost')
        if (pathname === '/api/market-prices') {
          asked.push(`${query.get('id')} ${query.get('step')}`)
          if (!older) return new Response('', { status: 503 })
          return Response.json({ candles: older.map(({ t, o, h, l, c }) => [t, o, h, l, c]) })
        }
        const last = Math.floor(now / DAY) * DAY,
          first = Math.max(last - 719 * DAY, debut),
          days = Array.from({ length: (last - first) / DAY + 1 }, (_, i) => first + i * DAY)
        // Kurs dnia to jego numer, więc widać, z których dni powstała świeca.
        const rows = days.map((t) => [t / 1000, ...[0, 0.5, -0.5, 0.25].map((by) => String(t / DAY + by))])
        return Response.json({ error: [], result: { para: rows, last: last / 1000 } })
      },
    })
    Date.now = () => now
    now = Date.parse('2026-12-22T15:00:00Z')
    debut = 0
    older = []
    asked = []
  })
  test.afterEach(() => {
    globalThis.fetch = real.fetch
    Date.now = real.now
  })

  test('okres zaczyna się w poniedziałek, pierwszego dnia miesiąca i pierwszego dnia roku', () => {
    const at = Date.parse('2026-12-22T15:00:00Z')
    expect(startOf(at, WEEK)).toBe(day('2026-12-21'))
    expect(startOf(at, MONTH)).toBe(day('2026-12-01'))
    expect(startOf(at, YEAR)).toBe(day('2026-01-01'))
    expect(startOf(day('2026-12-21'), WEEK)).toBe(day('2026-12-21'))
    expect(startOf(day('2026-12-21') - 1, WEEK)).toBe(day('2026-12-14'))
    // Tydzień przechodzi przez nowy rok, a luty bywa dłuższy.
    expect(startOf(day('2027-01-02'), WEEK)).toBe(day('2026-12-28'))
    expect(startOf(day('2024-02-29'), MONTH)).toBe(day('2024-02-01'))
    expect(startOf(day('1969-12-31'), YEAR)).toBe(day('1969-01-01'))
  })

  test('krótsze świece składają się w długą bez gubienia skrajnych cen', () => {
    const list = [
      { t: day('2026-11-30'), o: 5, h: 6, l: 4, c: 5 },
      { t: day('2026-12-01'), o: 5, h: 9, l: 5, c: 8 },
      { t: day('2026-12-02'), o: 8, h: 8, l: 2, c: 3 },
      // W starych danych zamknięcie bywa poza najwyższą ceną.
      { t: day('2026-12-03'), o: 3, h: 9, l: 3, c: 11 },
    ]
    expect(pack(list, MONTH)).toEqual([
      { t: day('2026-11-01'), o: 5, h: 6, l: 4, c: 5 },
      { t: day('2026-12-01'), o: 5, h: 11, l: 2, c: 11 },
    ])
  })

  test('krypto ma dwa lata z giełdy, a przed nimi starsze świece, bez dziur i bez powtórek', async () => {
    const old = (text: string) => ({ t: day(text), o: 1, h: 3, l: 1, c: 2 })
    older = ['2023-01-01', '2024-01-01', '2025-01-01', '2026-01-01'].map(old)
    const years = await history(assetOf('BTC'), YEAR / 1000, 0)
    expect(asked).toEqual([`BTC ${YEAR / 1000}`])
    // Giełda zaczyna w styczniu 2025, więc cały jest dopiero 2026.
    expect(years.map(({ t }) => t)).toEqual(['2023-01-01', '2024-01-01', '2025-01-01', '2026-01-01'].map(day))
    expect(years[2]).toEqual(old('2025-01-01'))
    expect(years[3]).toEqual({
      t: day('2026-01-01'),
      o: day('2026-01-01') / DAY,
      h: day('2026-12-22') / DAY + 0.5,
      l: day('2026-01-01') / DAY - 0.5,
      c: day('2026-12-22') / DAY + 0.25,
    })
    // Dawna historia się nie zmienia, więc drugi raz nikt o nią nie pyta.
    await history(assetOf('BTC'), YEAR / 1000, 0)
    expect(asked).toHaveLength(1)
  })

  test('gdy starszych świec nie ma, zostają pełne okresy z giełdy', async () => {
    older = null
    const months = await history(assetOf('ETH'), MONTH / 1000, 0)
    // 720 dni sięga 2 stycznia 2025, a styczeń bez pierwszego dnia miałby złe otwarcie.
    expect(months[0].t).toBe(day('2025-02-01'))
    expect(months).toHaveLength(23)
    // Po awarii gra pyta znowu.
    older = [{ t: day('2024-12-01'), o: 1, h: 1, l: 1, c: 1 }]
    expect((await history(assetOf('ETH'), MONTH / 1000, 0))[0].t).toBe(day('2024-12-01'))
  })

  test('moneta notowana krócej niż dwa lata zaczyna się od debiutu, chyba że znamy cały jej miesiąc', async () => {
    debut = day('2026-03-11')
    const months = await history(assetOf('TRUMP'), MONTH / 1000, 0)
    expect(months[0]).toMatchObject({ t: day('2026-03-01'), o: debut / DAY })
    older = [{ t: day('2026-03-01'), o: 1, h: 1, l: 1, c: 1 }]
    const known = await history(assetOf('HYPE'), MONTH / 1000, 0)
    expect(known).toHaveLength(months.length)
    expect(known[0].o).toBe(1)
  })
})

// Napisy z ostatniej klatki wykresu. Rysuje je płótno, więc strona zapisuje je po drodze.
const listen = (page: Page) =>
  page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype as CanvasRenderingContext2D & Record<string, unknown>,
      { clearRect, fillText } = proto
    type Kept = HTMLCanvasElement & { texts?: string[] }
    proto.clearRect = function (...args) {
      ;(this.canvas as Kept).texts = []
      return clearRect.apply(this, args)
    }
    proto.fillText = function (...args) {
      ;((this.canvas as Kept).texts ??= []).push(args[0])
      return fillText.apply(this, args)
    }
  })
const texts = (page: Page) =>
  chart(page).evaluate((node) => (node as HTMLCanvasElement & { texts?: string[] }).texts ?? [])
async function pace(page: Page, name: string) {
  const menu = page.locator('.desk-bar').getByRole('button', { name: /^Jedna świeca: / })
  if (await menu.isVisible()) {
    await menu.click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: new RegExp('^' + name) })
      .click()
  } else await page.getByRole('group', { name: 'Jedna świeca' }).getByRole('button', { name }).click()
}
// Kursor na świecy z tym podpisem. Szuka od prawej, bo ostatnia stoi tuż przy skali cen.
const hover = async (page: Page, label: string) => {
  const { x, width, y, height } = (await chart(page).boundingBox())!
  for (let back = 60; back < 130; back += 4) {
    await page.mouse.move(x + width - back, y + height * 0.5)
    await page.waitForTimeout(40)
    if ((await texts(page)).at(-1) === label) return
  }
}

test('wykres ma świece tygodniowe, miesięczne i roczne, a oś mówi, który to rok', async ({
  page,
  context,
  isMobile,
}) => {
  const { now } = await exchange(context, { still: true })
  await listen(page)
  await join(page)
  await page.getByRole('button', { name: 'Surowce', exact: true }).click()
  await choose(page, /^Złoto/)
  const { digits } = assetOf('HLGOLD'),
    { price } = quoteAt('HLGOLD', now)
  for (const [name, step, label] of [
    ['1 tydzień', WEEK, 'tydzień od 21 gru 2026'],
    ['1 miesiąc', MONTH, 'grudzień 2026'],
    ['1 rok', YEAR, '2026'],
  ] as const) {
    await pace(page, name)
    const { o, h, l } = candlesAt('HLGOLD', step / 1000, now).at(-1)!
    // Opis ostatniej świecy: otwarcie, najwyższa, najniższa i bieżący kurs.
    await expect
      .poll(async () => (await texts(page)).join(' '), name)
      .toContain(
        ['O', o, 'H', Math.max(h, price), 'L', Math.min(l, price), 'C', price]
          .map((part) => (typeof part === 'number' ? amount(part, digits) : part))
          .join(' '),
      )
    const axis = (await texts(page)).filter((text) =>
      /^(20[012]\d|sty|lut|mar|kwi|maj|cze|lip|sie|wrz|paź|lis|gru)$/.test(text),
    )
    expect(axis.length, `oś, ${name}: ${axis}`).toBeGreaterThan(isMobile ? 0 : 3)
    // Na telefonie widać naraz niecały rok tygodni, więc tam wystarczą miesiące.
    if (!isMobile || step > WEEK)
      expect(axis.join(), name).toMatch(step === YEAR ? /^(20\d\d,?)+$/ : /20\d\d/)
    if (isMobile) continue
    await hover(page, label)
    await expect.poll(async () => (await texts(page)).at(-1), name).toBe(label)
    await page.mouse.move(1, 1)
  }
  expect((await kept(page, 'cfd-wyglad')).cells[0]).toEqual({ asset: 'HLGOLD', step: String(YEAR) })
  await page.reload()
  await expect
    .poll(async () => (await texts(page)).filter((text) => /^20\d\d$/.test(text)).length)
    .toBeGreaterThan(0)
})

test('świeca roczna rośnie z kursem, a o północy w sylwestra zaczyna się nowa', async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(isMobile, 'Opis pod kursorem jest tylko na komputerze.')
  const market = await exchange(context, { now: Date.parse('2026-12-31T23:58:30Z') })
  await listen(page)
  await join(page)
  await pace(page, '1 rok')
  await hover(page, '2026')
  await expect.poll(async () => (await texts(page)).at(-1)).toBe('2026')
  market.trade(61_000)
  await expect.poll(async () => (await texts(page)).join(' ')).toContain('H 61\u00a0000')
  await market.pass(page, 120_000)
  await expect.poll(async () => (await texts(page)).at(-1)).toBe('2027')
  // Krypto nie ma przerw, więc nowy rok otwiera się tam, gdzie zamknął się stary.
  await expect.poll(async () => (await texts(page)).join(' ')).toContain('O 61\u00a0000')
})

test('ropa poniżej zera nie rozciąga skali logarytmicznej', async ({ page, context }) => {
  await exchange(context, { still: true })
  await listen(page)
  await context.route(
    (url) => url.searchParams.get('id') === 'HLCL' && url.searchParams.get('step') === String(MONTH / 1000),
    (route) =>
      route.fulfill({
        json: {
          candles: Array.from({ length: 90 }, (_, i) => {
            const t = Date.UTC(2019, 6 + i)
            return t === Date.UTC(2020, 3)
              ? [t, 20, 29, -40.32, 19]
              : [t, 50 + i / 3, 60 + i / 3, 40, 52 + i / 3]
          }),
        },
      }),
  )
  await join(page)
  await page.getByRole('button', { name: 'Surowce', exact: true }).click()
  await choose(page, /^Ropa WTI/)
  await pace(page, '1 miesiąc')
  await page.getByRole('button', { name: 'Skala logarytmiczna' }).click()
  const prices = async () =>
    (await texts(page))
      .filter((text) => /^\d+,\d\d$/.test(text))
      .map((text) => parseFloat(text.replace(',', '.')))
  await expect.poll(async () => Math.min(...(await prices()))).toBeGreaterThan(10)
  expect((await prices()).length).toBeGreaterThan(4)
})
