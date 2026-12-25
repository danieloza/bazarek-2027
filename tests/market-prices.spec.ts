import { createRequire } from 'node:module'
import { expect, test } from '@playwright/test'
import { assets } from '../src/cfd/market'

// Funkcja serwera, która podaje prawdziwe kursy. Źródło jest podstawione, więc nic nie wychodzi do internetu.
test.skip(({ isMobile, browserName }) => isMobile || browserName === 'webkit', 'Bez przeglądarki.')

const { createMarketPricesHandler } = createRequire(import.meta.url)('../api/market-prices.cjs')
const MINUTE = 60,
  HOUR = 3600
// Wtorek 22 grudnia 2026, 16:00 w Polsce.
const now = Date.parse('2026-12-22T15:00:00Z') / 1000
const own = assets.filter((asset) => !asset.pair).map((asset) => asset.id)

type Candle = [t: number, price: number | null]
let asked: URL[],
  down: string[],
  list: (symbol: string, interval: string) => Candle[],
  prices: (n: number) => number | null
const spark = (symbol: string, i: number) => ({
  symbol,
  response: [
    {
      meta: {
        symbol,
        regularMarketPrice: prices(i),
        regularMarketTime: now - 5,
        regularMarketDayLow: 90,
        regularMarketDayHigh: 110,
        regularMarketChangePercent: 1.25,
      },
    },
  ],
})
const chart = (symbol: string, interval: string) => {
  const rows = list(symbol, interval),
    row = (by: number) => rows.map(([, price]) => (price === null ? null : price + by))
  return {
    meta: { symbol, gmtoffset: 3600 },
    timestamp: rows.map(([t]) => t),
    indicators: { quote: [{ open: row(0), high: row(2), low: row(-2), close: row(1) }] },
  }
}
test.beforeEach(() => {
  asked = []
  down = []
  prices = (i) => 100 + i
  list = () => [[now - HOUR, 100]]
  globalThis.fetch = async (input) => {
    const url = new URL(String(input))
    asked.push(url)
    if (down.includes(url.hostname)) return new Response('Too Many Requests', { status: 429 })
    if (url.pathname.endsWith('/spark'))
      return Response.json({
        spark: { result: url.searchParams.get('symbols')!.split(',').map(spark), error: null },
      })
    const symbol = decodeURIComponent(url.pathname.split('/').pop()!)
    return Response.json({
      chart: { result: [chart(symbol, url.searchParams.get('interval')!)], error: null },
    })
  }
})
type Handler = (request: object, response: object) => Promise<void>
async function ask(handler: Handler, query = '', method = 'GET') {
  const got = { status: 0, headers: {} as Record<string, string>, body: '' }
  await handler(
    { method, url: '/api/market-prices' + query },
    {
      writeHead(status: number, headers = {}) {
        Object.assign(got, { status, headers })
        return this
      },
      end: (body = '') => void (got.body = body),
    },
  )
  return { ...got, json: got.body ? JSON.parse(got.body) : undefined }
}

test('jedno zapytanie do źródła wystarcza na kursy wszystkich instrumentów i wszystkich graczy', async () => {
  const handler = createMarketPricesHandler()
  const [first, second] = await Promise.all([ask(handler), ask(handler)])
  expect(asked).toHaveLength(1)
  expect(first.status).toBe(200)
  expect(second.json).toEqual(first.json)
  // Lista po stronie serwera zgadza się z instrumentami w grze.
  expect(Object.keys(first.json.quotes).sort()).toEqual([...own].sort())
  expect(first.json.quotes.CDR).toEqual({ price: 100, t: (now - 5) * 1000, low: 90, high: 110, day: 1.25 })
  // Wspólna pamięć przed serwerem oddycha co kilka sekund, a przeglądarka niczego nie trzyma.
  expect(first.headers['Cache-Control']).toMatch(/^public, max-age=0, s-maxage=\d$/)
})

test('instrument bez kursu wypada z odpowiedzi, a reszta zostaje', async () => {
  prices = (i) => (i === 0 ? null : 100)
  const { status, json } = await ask(createMarketPricesHandler())
  expect(status).toBe(200)
  expect(json.quotes.CDR).toBeUndefined()
  expect(Object.keys(json.quotes)).toHaveLength(own.length - 1)
  prices = () => null
  expect((await ask(createMarketPricesHandler())).status).toBe(503)
})

test('świece przychodzą bez pustych i bez tej, którą źródło dokleja z ostatnim kursem', async () => {
  list = () => [
    ...Array.from({ length: 900 }, (_, i): Candle => [now - (905 - i) * MINUTE, 200 + i]),
    [now - 5 * MINUTE, null],
    [now - 4 * MINUTE, 50],
    [now - 4 * MINUTE + 37, 51],
  ]
  const { status, json } = await ask(createMarketPricesHandler(), '?id=NVDA&step=60')
  expect(status).toBe(200)
  expect(json.candles).toHaveLength(720)
  expect(json.candles.at(-1)).toEqual([(now - 4 * MINUTE) * 1000, 50, 52, 48, 51])
  expect(json.candles.at(-2)[0]).toBe((now - 6 * MINUTE) * 1000)
  expect(asked[0].pathname).toMatch(/\/chart\/NVDA$/)
})

test('dzienna świeca stoi o północy, a dni WIG20 składają się z godzin', async () => {
  const opening = Date.parse('2026-12-21T08:00:00Z') / 1000
  list = (symbol, interval) =>
    interval === '1d'
      ? [[opening, 10]]
      : [
          ...[4000, 4050, 3950].map((price, i): Candle => [opening + i * HOUR, price]),
          ...[4100, 4120].map((price, i): Candle => [opening + 24 * HOUR + i * HOUR, price]),
        ]
  const handler = createMarketPricesHandler()
  const stock = await ask(handler, '?id=CDR&step=86400')
  expect(stock.json.candles).toEqual([[Date.UTC(2026, 11, 21), 10, 12, 8, 11]])
  const index = await ask(handler, '?id=W20&step=86400')
  expect(index.json.candles).toEqual([
    [Date.UTC(2026, 11, 21), 4000, 4052, 3948, 3951],
    [Date.UTC(2026, 11, 22), 4100, 4122, 4098, 4121],
  ])
})

test('godziny wszystkich instrumentów przychodzą razem, bez zasypywania źródła zapytaniami', async () => {
  let busy = 0,
    most = 0
  const real = globalThis.fetch
  globalThis.fetch = async (input) => {
    most = Math.max(most, ++busy)
    await new Promise((done) => setTimeout(done, 2))
    busy--
    return real(input)
  }
  const handler = createMarketPricesHandler()
  const { json } = await ask(handler, '?hours=3mo')
  expect(Object.keys(json.hours).sort()).toEqual([...own].sort())
  expect(json.hours.DAX).toEqual([[(now - HOUR) * 1000, 100]])
  expect(asked).toHaveLength(own.length)
  expect(most).toBeLessThan(5)
  await ask(handler, '?hours=3mo')
  expect(asked).toHaveLength(own.length)
})

test('obce pytania nie docierają do źródła', async () => {
  const handler = createMarketPricesHandler()
  for (const query of [
    '?id=GME&step=60',
    '?id=__proto__&step=60',
    '?id=CDR&step=61',
    '?id=CDR',
    '?hours=10y',
    '?step=60',
  ])
    expect((await ask(handler, query)).status, query).toBe(400)
  expect((await ask(handler, '', 'POST')).status).toBe(405)
  expect(asked).toHaveLength(0)
})

test('zniekształcony adres dostaje odpowiedź, a nie wywraca serwera', async () => {
  const handler = createMarketPricesHandler()
  for (const url of ['//', 'http://[', '//?id=GME&step=60', '/?%E0%A4%A']) {
    let status = 0
    const response = { writeHead: (code: number) => ((status = code), response), end: () => {} }
    await handler({ method: 'GET', url }, response)
    expect([200, 400], url).toContain(status)
  }
})

test('gdy pierwszy adres źródła odmawia, odpowiada drugi, a po odmowie obu nikt nie dostaje zmyślonych liczb', async () => {
  const handler = createMarketPricesHandler()
  down = ['query1.finance.yahoo.com']
  expect((await ask(handler)).status).toBe(200)
  expect(asked.map((url) => url.hostname)).toEqual(['query1.finance.yahoo.com', 'query2.finance.yahoo.com'])
  down.push('query2.finance.yahoo.com')
  const lost = await ask(handler, '?id=CDR&step=300')
  expect(lost).toMatchObject({ status: 503, body: '', headers: { 'Cache-Control': 'no-store' } })
  // Nieudana próba niczego nie psuje na stałe.
  down = []
  expect((await ask(handler, '?id=CDR&step=300')).status).toBe(200)
})
