import { createRequire } from 'node:module'
import { expect, test } from '@playwright/test'
import { MONTH, WEEK, YEAR } from '../src/cfd/calendar'
import { assets, played } from '../src/cfd/market'

// Funkcja serwera, która podaje prawdziwe kursy. Źródło jest podstawione, więc nic nie wychodzi do internetu.
test.skip(({ isMobile, browserName }) => isMobile || browserName === 'webkit', 'Bez przeglądarki.')

const { createMarketPricesHandler } = createRequire(import.meta.url)('../api/market-prices.cjs')
const MINUTE = 60,
  HOUR = 3600
// Wtorek 22 grudnia 2026, 16:00 w Polsce.
const at = (moment: string) => Date.parse(moment) / 1000
const now = at('2026-12-22T15:00:00Z')
const all = assets.filter((asset) => !asset.pair).map((asset) => asset.id)
// Pierwsza lista. Strony otwarte przed zmianą nie znają niczego spoza niej.
const own = played.filter((asset) => !asset.pair).map((asset) => asset.id)
const pairs = assets.filter((a) => a.group === 'Waluty').map((a) => a.id)
const legacy = [...new Set([...own, ...pairs.slice(0, 20)])]
const xyz = assets.filter((a) => a.market === 'xyz').map((a) => 'xyz:' + a.id.slice(2))

type Candle = [t: number, price: number | null]
let asked: URL[],
  down: string[],
  list: (symbol: string, interval: string) => Candle[],
  prices: (n: number) => number | null,
  // Kiedy była ostatnia transakcja, w sekundach.
  traded: () => number,
  // O ile procent instrument zmienił się przez dzień.
  change: (symbol: string) => number | undefined
const spark = (symbol: string, i: number) => ({
  symbol,
  response: [
    {
      meta: {
        symbol,
        regularMarketPrice: prices(i),
        regularMarketTime: traded(),
        regularMarketDayLow: 90,
        regularMarketDayHigh: 110,
        regularMarketChangePercent: change(symbol),
      },
    },
  ],
})
const chart = (symbol: string, interval: string) => {
  const rows = list(symbol, interval),
    row = (by: number) => rows.map(([, price]) => (price === null ? null : price + by))
  return {
    meta: { symbol, gmtoffset: 3600, regularMarketPrice: prices(0), regularMarketTime: traded() },
    timestamp: rows.map(([t]) => t),
    indicators: { quote: [{ open: row(0), high: row(2), low: row(-2), close: row(1) }] },
  }
}
test.beforeEach(() => {
  asked = []
  down = []
  prices = (i) => 100 + i
  traded = () => now - 5
  change = () => 1.25
  list = () => [[now - HOUR, 100]]
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input))
    asked.push(url)
    if (down.includes(url.hostname)) return new Response('Too Many Requests', { status: 429 })
    if (url.hostname === 'api.hyperliquid.xyz') {
      const body = JSON.parse(String(init?.body))
      if (body.type === 'metaAndAssetCtxs' && body.dex === 'xyz') {
        return Response.json([
          { universe: xyz.map((name) => ({ name })) },
          xyz.map(() => ({ midPx: '125', prevDayPx: '100' })),
        ])
      }
      if (body.type === 'candleSnapshot') {
        const { coin: s, interval: i } = body.req
        const bar = { s, i, t: 60000, o: '11', h: '12', l: '10', c: '10' }
        return Response.json([bar, { ...bar, s: 'xyz:other' }, { ...bar, c: '20' }])
      }
      if (body.type === 'l2Book')
        return Response.json({
          levels: [
            [{ px: '9.9' }, { px: '9' }],
            [{ px: '10.3' }, { px: '11' }],
          ],
        })
      throw Error('Nieznane zapytanie XYZ')
    }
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
  // Bez dopisku przychodzi tylko to, co znały strony otwarte przed dołożeniem walut.
  expect(Object.keys(first.json.quotes).sort()).toEqual([...own].sort())
  expect(first.json.quotes.CDR).toEqual({ price: 100, t: (now - 5) * 1000, low: 90, high: 110, day: 1.25 })
  // Wspólna pamięć przed serwerem oddycha co kilka sekund, a przeglądarka niczego nie trzyma.
  expect(first.headers['Cache-Control']).toMatch(/^public, max-age=0, s-maxage=\d$/)
})

test('lista ze wszystkimi walutami przychodzi w dwóch częściach, bo źródło bierze najwyżej dwadzieścia naraz', async () => {
  const handler = createMarketPricesHandler()
  const { status, json } = await ask(handler, '?more=1')
  expect(status).toBe(200)
  expect(Object.keys(json.quotes).sort()).toEqual([...legacy].sort())
  const parts = asked.map((url) => url.searchParams.get('symbols')!.split(','))
  expect(parts).toHaveLength(2)
  expect(Math.max(...parts.map((part) => part.length))).toBeLessThanOrEqual(20)
  expect(parts.flat()).toHaveLength(legacy.length)
  // Stara i nowa strona dostają każda swoją odpowiedź.
  expect(Object.keys((await ask(handler)).json.quotes)).toHaveLength(own.length)
  expect((await ask(handler, '?id=USDJPY&step=60')).status).toBe(200)
  expect(decodeURIComponent(asked.at(-1)!.pathname)).toMatch(/USDJPY=X$/)
})

test('rozszerzona lista dzieli zapytania i oddziela kontrakty od instrumentów bazowych', async () => {
  const handler = createMarketPricesHandler()
  const { status, json } = await ask(handler, '?more=2')
  expect(status).toBe(200)
  expect(Object.keys(json.quotes).sort()).toEqual([...all].sort())
  expect(new Set(assets.map((a) => a.id)).size).toBe(assets.length)
  expect(json.quotes.HLGOLD).toMatchObject({ price: 125, day: 25 })
  expect(json.quotes.XAU.price).not.toBe(json.quotes.HLGOLD.price)
  const parts = asked
    .filter((u) => u.searchParams.has('symbols'))
    .map((u) => u.searchParams.get('symbols')!.split(','))
  expect(Math.max(...parts.map((p) => p.length))).toBeLessThanOrEqual(20)
  expect(parts.flat()).toContain('ENA.WA')
  // Mediolan ma w źródle inny zapis skrótu niż reszta indeksów spoza Warszawy.
  expect(parts.flat()).toEqual(expect.arrayContaining(['^FCHI', 'FTSEMIB.MI', '^IBEX', '^HSI', '^MDAXI']))
  // Skrót w grze bywa inny niż na giełdzie, a każda giełda spoza Stanów ma swoją końcówkę.
  expect(parts.flat()).toEqual(
    expect.arrayContaining([
      ...['ADI', 'ING', 'ING.WA', 'AMC', 'AMC.WA', 'EWT', 'CAP.PA', 'MC.PA', 'ADYEN.AS', 'LDO.MI', 'ITX.MC'],
      ...['MRK', 'MRK.DE', '0700.HK', 'HSTECH.HK', 'WIG-BANKI.WA', '^FTSE', '^STOXX50E', 'USDCNH=X'],
    ]),
  )
  expect(new Set(parts.flat()).size).toBe(parts.flat().length)
  expect((await ask(handler, '?id=HLGOLD&step=60')).json.candles).toEqual([[60000, 11, 12, 10, 10]])
})
test('w chwili polecenia kontrakt ma świeże minuty i środek między najlepszymi ofertami', async () => {
  const { status, headers, json } = await ask(createMarketPricesHandler(), '?now=HLGOLD')
  expect(status).toBe(200)
  expect(json.middle).toBeCloseTo(10.1, 9)
  expect(json.candles).toEqual([[60000, 11, 12, 10, 10]])
  // Kurs sprzed kilkunastu sekund pozwalałby grać po cenie, która już minęła.
  expect(headers['Cache-Control']).toBe('public, max-age=0, s-maxage=1')
})
// Strumień źródła wysyła kursy w formacie protobuf: 1 to symbol, 2 to cena, a 3 to chwila transakcji.
function message(symbol: string, price: number, t: number) {
  const bytes = [10, symbol.length, ...Buffer.from(symbol), 21]
  const float = Buffer.alloc(4)
  float.writeFloatLE(price)
  bytes.push(...float, 24)
  let n = BigInt(t) * 2n
  for (; n > 127n; n >>= 7n) bytes.push(Number(n & 127n) | 128)
  bytes.push(Number(n))
  return JSON.stringify({ type: 'pricing', message: Buffer.from(bytes).toString('base64') })
}
async function streaming(send: (symbol: string) => string[], job: () => Promise<void>) {
  const real = { socket: globalThis.WebSocket, now: Date.now },
    log = { wanted: [] as string[], closed: 0 }
  class Fake extends EventTarget {
    constructor() {
      super()
      queueMicrotask(() => this.dispatchEvent(new Event('open')))
    }
    send(text: string) {
      const [symbol] = JSON.parse(text).subscribe
      log.wanted.push(symbol)
      for (const data of send(symbol)) this.dispatchEvent(new MessageEvent('message', { data }))
    }
    close() {
      log.closed++
    }
  }
  globalThis.WebSocket = Fake as unknown as typeof WebSocket
  Date.now = () => now * 1000
  try {
    await job()
  } finally {
    globalThis.WebSocket = real.socket
    Date.now = real.now
  }
  return log
}
test('w chwili polecenia akcja z Nowego Jorku ma cenę ostatniej transakcji i same skończone minuty', async () => {
  list = () => [
    [now - 180, 100],
    [now - 120, 101],
    // Ta minuta skończyła się przed chwilą, ale źródło nie widziało jeszcze żadnej późniejszej transakcji.
    [now - 60, 102],
    [now - 5, 103],
  ]
  prices = () => 103
  const { wanted } = await streaming(
    () => [],
    async () => {
      const { status, headers, json } = await ask(createMarketPricesHandler(), '?now=NVDA')
      expect(status).toBe(200)
      expect(json).toMatchObject({ price: 103, t: (now - 5) * 1000 })
      expect(json.candles.map(([t]: number[]) => t / 1000 - now)).toEqual([-180, -120])
      expect(headers['Cache-Control']).toBe('public, max-age=0, s-maxage=1')
      expect(asked).toHaveLength(1)
      // Po pierwszej transakcji z nowej minuty poprzednia jest już zamknięta.
      traded = () => now
      const next = await ask(createMarketPricesHandler(), '?now=NVDA')
      expect(next.json.candles.map(([t]: number[]) => t / 1000 - now)).toEqual([-180, -120, -60])
      // Źródło trzyma odpowiedź na ten sam adres przez kilkanaście sekund, więc adres za każdym razem jest inny.
      Date.now = () => now * 1000 + 1500
      await ask(createMarketPricesHandler(), '?now=NVDA')
      expect(asked.at(-1)!.href).not.toBe(asked.at(-2)!.href)
    },
  )
  // Świece i cena akcji przychodzą razem, więc strumień jest zbędny.
  expect(wanted).toEqual([])
})
test('waluta bierze kurs ze strumienia, bo zwykła odpowiedź odświeża się raz na minutę', async () => {
  prices = () => 4.2
  traded = () => now - 50
  const seen = async (id: string) => (await ask(createMarketPricesHandler(), '?now=' + id)).json
  const good = await streaming(
    // Obcy symbol i cena wzięta z sufitu nie przechodzą.
    (symbol) => [
      message('GME', 4.21, (now - 1) * 1000),
      message(symbol, 9, (now - 1) * 1000),
      '{"type":"pricing","message":"%%%"}',
      message(symbol, 4.25, (now - 1) * 1000),
    ],
    async () => {
      expect(await seen('EURPLN')).toMatchObject({ price: 4.25, t: (now - 1) * 1000 })
      // Pary z dolarem na początku strumień zna pod samą drugą walutą.
      expect(await seen('USDJPY')).toMatchObject({ price: 4.25 })
    },
  )
  expect(good).toEqual({ wanted: ['EURPLN=X', 'JPY=X'], closed: 2 })
  // Bez strumienia zostaje kurs z odpowiedzi razem ze swoją prawdziwą chwilą. Czy jest dość świeży, oceni serwer gry.
  await streaming(
    () => ['{}'],
    async () => {
      expect(await seen('EURPLN')).toMatchObject({ price: 4.2, t: (now - 50) * 1000 })
    },
  )
})
test('każda paczka katalogu ma własne tempo, a śpiący rynek pytamy raz na minutę', async () => {
  const handler = createMarketPricesHandler(),
    real = Date.now
  let clock = now * 1000
  Date.now = () => clock
  const count = async (ms: number) => {
    clock += ms
    asked = []
    expect((await ask(handler, '?more=2')).status).toBe(200)
    return asked.filter((url) => url.searchParams.has('symbols')).length
  }
  try {
    traded = () => clock / 1000 - MINUTE
    const whole = await count(0)
    expect(whole).toBeGreaterThan(6)
    // Po 8 sekundach tylko waluty i najchętniej oglądane instrumenty z Nowego Jorku.
    expect(await count(8000)).toBe(2)
    expect(await count(8000)).toBeLessThan(whole)
    traded = () => clock / 1000 - HOUR
    expect(await count(60_000)).toBe(whole)
    expect(await count(30_000)).toBe(0)
    expect(await count(30_000)).toBe(whole)
    // Pojedyncza wpadka źródła nie zabiera kursów z ekranu, ale dłuższa cisza już tak.
    down = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']
    clock += 61_000
    expect(Object.keys((await ask(handler, '?more=2')).json.quotes).sort()).toEqual([...all].sort())
    clock += 61_000
    expect(Object.keys((await ask(handler, '?more=2')).json.quotes)).toHaveLength(xyz.length)
  } finally {
    Date.now = real
  }
})
test('instrument, na który ktoś patrzy, ma kurs co 8 sekund, choć reszta jego paczki czeka', async () => {
  const handler = createMarketPricesHandler(),
    real = Date.now
  let clock = now * 1000
  Date.now = () => clock
  traded = () => clock / 1000 - 5
  const symbols = async (ms: number) => {
    clock += ms
    asked = []
    expect((await ask(handler, '?more=2')).status).toBe(200)
    return asked.flatMap((url) => url.searchParams.get('symbols')?.split(',') ?? [])
  }
  try {
    await symbols(0)
    expect(await symbols(8000)).not.toContain('CRWD')
    await ask(handler, '?id=CRWD&step=60')
    await ask(handler, '?id=HK0700&step=3600')
    // Nvidia i tak jest w najszybszej paczce.
    await ask(handler, '?id=NVDA&step=60')
    for (let i = 0; i < 3; i++) {
      const wanted = await symbols(8000)
      expect(wanted).toEqual(expect.arrayContaining(['CRWD', '0700.HK']))
      expect(wanted.filter((symbol) => symbol === 'NVDA')).toHaveLength(1)
    }
    // Po kilku minutach bez pytań o świece wraca do zwykłego tempa.
    await symbols(7 * 60_000)
    expect(await symbols(8000)).not.toContain('CRWD')
  } finally {
    Date.now = real
  }
})
test('awaria jednego źródła nie dopisuje mu cen z drugiego', async () => {
  down = ['api.hyperliquid.xyz']
  const first = await ask(createMarketPricesHandler(), '?more=2')
  expect(first.json.quotes.XAU.price).toBeGreaterThan(0)
  expect(first.json.quotes.HLGOLD).toBeUndefined()
  down = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']
  const second = await ask(createMarketPricesHandler(), '?more=2')
  expect(second.json.quotes.XAU).toBeUndefined()
  expect(second.json.quotes.HLGOLD.price).toBe(125)
  down.push('api.hyperliquid.xyz')
  expect((await ask(createMarketPricesHandler(), '?more=2')).status).toBe(503)
})

test('gdy przyjdzie tylko połowa listy, nikt nie dostaje kursów, które mogły się zestarzeć', async () => {
  const real = globalThis.fetch
  globalThis.fetch = async (input) =>
    String(input).includes('USDZAR') ? new Response('', { status: 500 }) : real(input)
  expect((await ask(createMarketPricesHandler(), '?more=1')).status).toBe(503)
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

test('instrument bez dziennej zmiany zachowuje kurs i nie zabiera go reszcie paczki', async () => {
  // Tak źródło podaje w weekend złoto, srebro i ropę.
  change = (symbol) => (symbol === 'GC=F' ? undefined : -1.25678)
  for (const query of ['', '?more=1', '?more=2']) {
    const { status, json } = await ask(createMarketPricesHandler(), query)
    expect(status, query).toBe(200)
    expect(Object.keys(json.quotes), query).toEqual(expect.arrayContaining(own))
    expect(json.quotes.XAU.price).toBeGreaterThan(0)
    expect(json.quotes.XAU).not.toHaveProperty('day')
    expect(json.quotes.CDR.day).toBe(-1.257)
  }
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

test('tydzień zaczyna się w poniedziałek, a miesiąc i rok pierwszego dnia', async () => {
  // W Warszawie okres zaczyna się o północy jej czasu, a na końcu źródło dokleja dzień, który trwa.
  list = (_, interval) =>
    interval === '1wk'
      ? [
          [at('2026-12-13T23:00Z'), 100],
          [at('2026-12-20T23:00Z'), 110],
          [at('2026-12-22T14:45Z'), 120],
        ]
      : [
          [at('2025-10-31T23:00Z'), 60],
          [at('2025-11-30T23:00Z'), 70],
          [at('2025-12-31T23:00Z'), 80],
          [at('2026-11-30T23:00Z'), 90],
          [at('2026-12-22T14:45Z'), 95],
        ]
  const handler = createMarketPricesHandler()
  const ofStep = async (step: number) => (await ask(handler, `?id=CDR&step=${step / 1000}`)).json.candles
  expect(await ofStep(WEEK)).toEqual([
    [Date.UTC(2026, 11, 14), 100, 102, 98, 101],
    [Date.UTC(2026, 11, 21), 110, 122, 108, 121],
  ])
  expect(await ofStep(MONTH)).toEqual([
    [Date.UTC(2025, 10), 60, 62, 58, 61],
    [Date.UTC(2025, 11), 70, 72, 68, 71],
    [Date.UTC(2026, 0), 80, 82, 78, 81],
    [Date.UTC(2026, 11), 90, 97, 88, 96],
  ])
  // Rok 2025 zna źródło dopiero od listopada, więc jego otwarcie byłoby zmyślone.
  expect(await ofStep(YEAR)).toEqual([[Date.UTC(2026, 0), 80, 97, 78, 96]])
  expect(asked.map((url) => url.searchParams.get('interval'))).toEqual(['1wk', '1mo', '1mo'])
})

test('miesiące surowców składają się z dni, a ropa poniżej zera zostaje w historii', async () => {
  // W miesięcznych świecach surowców źródło gubi miesiące, które zaczęły się w niedzielę.
  list = () => [
    [at('2020-03-30T04:00Z'), 21],
    [at('2020-04-01T04:00Z'), 20],
    [at('2020-04-20T04:00Z'), -37],
    [at('2020-04-30T04:00Z'), 18],
    [at('2020-05-01T04:00Z'), 19],
  ]
  const { json } = await ask(createMarketPricesHandler(), `?id=OIL&step=${MONTH / 1000}`)
  expect(asked[0].searchParams.get('interval')).toBe('1d')
  expect(json.candles).toEqual([
    [Date.UTC(2020, 3), 20, 22, -39, 19],
    [Date.UTC(2020, 4), 19, 21, 17, 20],
  ])
})

test('dawne świece monet pochodzą tylko ze sprawdzonych symboli', async () => {
  const handler = createMarketPricesHandler(),
    older = (id: string) => ask(handler, `?id=${id}&step=${MONTH / 1000}`)
  list = () => [
    [at('2022-10-01T00:00Z'), 10],
    [at('2022-11-01T00:00Z'), 20],
    [at('2022-12-01T00:00Z'), 30],
  ]
  expect((await older('BTC')).json.candles).toHaveLength(3)
  expect((await older('UNI')).json.candles).toHaveLength(3)
  // Do października 2022 ten skrót należał do innej monety, a sam październik zaczyna się jeszcze od jej ceny.
  expect((await older('OP')).json.candles[0][0]).toBe(Date.UTC(2022, 10))
  expect(asked.map((url) => url.pathname.split('/').pop())).toEqual(['BTC-USD', 'UNI7083-USD', 'OP-USD'])
  // Bez pewnego źródła odpowiedź jest pusta, a nie zmyślona.
  expect(await older('SHIB')).toMatchObject({ status: 200, json: { candles: [] } })
  expect(asked).toHaveLength(3)
  // Krótkie świece monet gra bierze prosto z giełdy.
  expect((await ask(handler, '?id=BTC&step=60')).status).toBe(400)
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
    '?id=ROKU&step=60',
    '?id=__proto__&step=60',
    '?id=CDR&step=61',
    '?id=CDR',
    '?hours=10y',
    '?more=3',
    '?more=2&id=CDR&step=60',
    '?now=CDR',
    '?now=XAU',
    '?now=DAX',
    '?now=BTC',
    '?now=NVDA&step=60',
    '?now=XYZXYZ',
    '?now=HLGOLD&step=60',
    '?now=HLGOLD&more=2',
    '?more=1&id=CDR&step=60',
    '?more=1&hours=5d',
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
