// Prawdziwe kursy akcji, indeksów, surowców i walut do gry CFD. Podaje je Yahoo Finance, za darmo i bez klucza,
// ale nie wpuszcza przeglądarek z innych stron. Pyta je więc nasz serwer, raz na kilka sekund dla wszystkich graczy.
// Instrumenty i kroki świec są na stałe, więc nikt nie zrobi z tego adresu przejścia do innych stron.
const hosts = ['query1', 'query2']
const symbols = {
  CDR: 'CDR.WA',
  PKN: 'PKN.WA',
  KGH: 'KGH.WA',
  NVDA: 'NVDA',
  TSLA: 'TSLA',
  AAPL: 'AAPL',
  SPX: '^GSPC',
  W20: 'WIG20.WA',
  DAX: '^GDAXI',
  XAU: 'GC=F',
  XAG: 'SI=F',
  OIL: 'CL=F',
  EURPLN: 'EURPLN=X',
  USDPLN: 'USDPLN=X',
}
const ids = Object.keys(symbols)
const DAY = 86400
// Krok świecy w sekundach, jego nazwa w źródle i okres, w którym mieści się 720 świec.
const steps = {
  60: ['1m', '5d'],
  300: ['5m', '1mo'],
  900: ['15m', '60d'],
  1800: ['30m', '60d'],
  3600: ['60m', '6mo'],
  14400: ['4h', '2y'],
  [DAY]: ['1d', '5y'],
}
const COUNT = 720

async function ask(path) {
  for (const host of hosts) {
    try {
      const answer = await fetch(`https://${host}.finance.yahoo.com${path}`, {
        signal: AbortSignal.timeout(4000),
      })
      if (answer.ok) return await answer.json()
    } catch {
      // Drugi adres ma te same dane.
    }
  }
  throw new Error('Yahoo Finance nie odpowiada')
}
const good = (...prices) => prices.every((price) => Number.isFinite(price) && price > 0)

async function quotes() {
  const list = encodeURIComponent(Object.values(symbols).join(','))
  const { spark } = await ask(`/v7/finance/spark?symbols=${list}&range=1d&interval=1d&indicators=close`)
  const found = new Map(spark.result.map(({ symbol, response }) => [symbol, response[0].meta]))
  const made = {}
  for (const id of ids) {
    const meta = found.get(symbols[id])
    if (!meta || !good(meta.regularMarketPrice, meta.regularMarketTime)) continue
    made[id] = {
      price: meta.regularMarketPrice,
      t: meta.regularMarketTime * 1000,
      low: meta.regularMarketDayLow,
      high: meta.regularMarketDayHigh,
      day: meta.regularMarketChangePercent,
    }
  }
  if (!Object.keys(made).length) throw new Error('Brak kursów')
  return { quotes: made }
}

async function chart(id, interval, range) {
  const symbol = encodeURIComponent(symbols[id])
  const answer = await ask(`/v8/finance/chart/${symbol}?interval=${interval}&range=${range}`)
  const { timestamp = [], indicators } = answer.chart.result[0]
  const { open = [], high = [], low = [], close = [] } = indicators.quote[0]
  return timestamp
    .map((t, i) => [t, open[i], high[i], low[i], close[i]])
    .filter(([, ...prices]) => good(...prices))
}
// Na końcu listy źródło dokleja bieżący kurs z niepełną minutą. To nie jest świeca. Godziny w Nowym Jorku
// zaczynają się o wpół, stąd siatka co pół godziny.
const whole = (list, step) => list.filter(([t]) => t % Math.min(step, 1800) === 0)
// Sesje zaczynają się o różnych porach, a na walutach o północy w Londynie. Dzień stoi na osi o północy.
const dayOf = (t) => Math.floor((t + 7200) / DAY) * DAY
function toDays(list) {
  const days = new Map()
  for (const [t, o, h, l, c] of list) {
    const day = days.get(dayOf(t))
    if (!day) days.set(dayOf(t), [dayOf(t), o, h, l, c])
    else {
      day[2] = Math.max(day[2], h)
      day[3] = Math.min(day[3], l)
      day[4] = c
    }
  }
  return [...days.values()]
}
async function candles(id, step) {
  // Dziennej historii WIG20 źródło nie prowadzi.
  const [interval, range] = step === DAY && id === 'W20' ? ['60m', '2y'] : steps[step]
  const list = await chart(id, interval, range)
  const ready = (step === DAY ? toDays(list) : whole(list, step)).slice(-COUNT)
  if (!ready.length) throw new Error('Brak świec')
  return { candles: ready.map(([t, ...prices]) => [t * 1000, ...prices]) }
}

// Otwarcia kolejnych godzin wszystkich instrumentów naraz. Na nich grają wymyśleni gracze z rankingu.
async function hours(range) {
  const made = {}
  const waiting = [...ids]
  // Czternaście zapytań w jednej chwili wygląda jak atak, więc idą po trzy.
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let id = waiting.shift(); id; id = waiting.shift())
        made[id] = whole(await chart(id, '60m', range), 3600).map(([t, open]) => [t * 1000, open])
    }),
  )
  return { hours: made }
}

// Co odpowiedzieć i ile sekund ta odpowiedź jest dobra dla wszystkich.
function plan(url) {
  const { id, step, hours: range, ...other } = Object.fromEntries(new URLSearchParams(url.split('?')[1]))
  if (Object.keys(other).length) return undefined
  if (range !== undefined)
    return (range === '3mo' || range === '5d') && !id && !step
      ? { key: range, seconds: range === '5d' ? 60 : 300, run: () => hours(range) }
      : undefined
  if (id === undefined && step === undefined) return { key: 'quotes', seconds: 8, run: quotes }
  if (!Object.hasOwn(symbols, id ?? '') || !Object.hasOwn(steps, step ?? '')) return undefined
  return { key: `${id}/${step}`, seconds: Math.min(300, step / 3), run: () => candles(id, +step) }
}

function createMarketPricesHandler() {
  // Dwa równoczesne pytania o to samo czekają na jedną odpowiedź.
  const kept = new Map()
  return async (request, response) => {
    if (request.method !== 'GET') return void response.writeHead(405, { Allow: 'GET' }).end()
    const job = plan(request.url)
    if (!job) return void response.writeHead(400, { 'Cache-Control': 'no-store' }).end()
    const { key, seconds, run } = job
    let entry = kept.get(key)
    if (!entry || Date.now() - entry.at >= seconds * 1000) {
      entry = { at: Date.now(), body: run().then((result) => JSON.stringify(result)) }
      kept.set(key, entry)
    }
    try {
      const body = await entry.body
      response
        .writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': `public, max-age=0, s-maxage=${seconds}`,
        })
        .end(body)
    } catch {
      if (kept.get(key) === entry) kept.delete(key)
      response.writeHead(503, { 'Cache-Control': 'no-store' }).end()
    }
  }
}

module.exports = { createMarketPricesHandler }
