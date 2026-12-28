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
// Te instrumenty mają też godziny i przychodzą zawsze. Strona otwarta przed dołożeniem następnych zna tylko je.
const ids = Object.keys(symbols)
// Waluty dołożone później. Nowa strona prosi o nie dopiskiem more=1.
for (const pair of `CHFPLN EURUSD GBPUSD USDJPY AUDUSD USDCHF USDCAD NZDUSD EURGBP EURCHF GBPCHF EURAUD EURCAD
  EURHUF EURSEK EURNOK USDMXN USDZAR`.split(/\s+/))
  symbols[pair] = pair + '=X'
const base = Object.keys(symbols)
const catalog = require('./instruments.json')
for (const id of Object.keys(catalog.us)) symbols[id] = id
// ENA to już kryptowaluta Ethena.
for (const id of Object.keys(catalog.pl)) symbols[id === 'ENA' ? 'ENAPL' : id] = id + '.WA'
for (const [market, names] of Object.entries(catalog.indexes))
  for (const id of Object.keys(names)) symbols[id] = market === 'gpw' ? id + '.WA' : '^' + id
const added = Object.keys(symbols).filter((id) => !base.includes(id))
const contracts = new Map(
  [...Object.keys(catalog.xyz), ...Object.keys(catalog.futures)].map((s) => ['HL' + s, 'xyz:' + s]),
)
// Tyle instrumentów źródło podaje w jednej odpowiedzi.
const PART = 20
// Krypto idzie do graczy prosto z giełdy Kraken, a stąd tylko długie świece sprzed dwóch lat, których ona nie podaje.
// Symbol to skrót monety, a gdy w źródle jest ich kilka, skrót z numerem. Każdy zgadza się miesiąc po miesiącu
// z innymi giełdami. Pozostałych monet tu nie ma, bo ich skrót należał do czego innego albo mają za mało cyfr
// po przecinku.
const coins = Object.fromEntries(
  `BTC ETH SOL XRP TRX XMR DOGE ADA BNB HYPE32196 ZEC LINK XLM BCH LTC NEAR UNI7083 AVAX SUI20947 HBAR TAO22974 ENA
  QNT AAVE MORPHO34104 WLD SKY33038 ALGO DOT ICP ETC ARB11841 ONDO JUP29210 KAS MNT27075 POL28321 RENDER XDC ATOM INJ
  STRK22691 ZRO26997 VET DASH FIL RAY STX4847 FLR AERO29270 PYTH APT21794 GRASS32956 CRV VIRTUAL XTZ SEI FET LDO
  PENDLE OP ZBCN DCR BAT FARTCOIN AKT WIF AXS JTO EIGEN TRAC XCN18679`
    .split(/\s+/)
    .map((name) => [name.replace(/\d+$/, ''), name + '-USD']),
)
// Wcześniej pod tym skrótem była inna moneta.
const since = { WLD: Date.UTC(2023, 7) / 1000, OP: Date.UTC(2022, 10) / 1000 }
const DAY = 86400,
  WEEK = 7 * DAY,
  YEAR = 365.25 * DAY,
  MONTH = YEAR / 12
// Krok świecy w sekundach, jego nazwa w źródle i okres, w którym mieści się 720 świec. Miesiąc i rok mają tu
// średnią długość, bo ich świece idą za kalendarzem.
const steps = {
  60: ['1m', '5d'],
  300: ['5m', '1mo'],
  900: ['15m', '60d'],
  1800: ['30m', '60d'],
  3600: ['60m', '6mo'],
  14400: ['4h', '2y'],
  [DAY]: ['1d', '5y'],
  [WEEK]: ['1wk', '14y'],
  [MONTH]: ['1mo', '99y'],
  [YEAR]: ['1mo', '99y'],
}
const COUNT = 720
// Dziennej historii WIG20 źródło nie prowadzi, więc jego dni powstają z godzin. W miesiącach surowców gubi te,
// które zaczęły się w niedzielę, więc powstają z dni.
const sourceOf = (id, step) =>
  (id === 'W20' || Object.hasOwn(catalog.indexes.gpw, id)) && step >= DAY
    ? ['60m', '2y']
    : ['XAU', 'XAG', 'OIL'].includes(id) && step >= MONTH
      ? ['1d', '99y']
      : steps[step]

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

// Kontrakty perpetual mają własne identyfikatory. Nigdy nie zastępują cen istniejących pozycji CME.
async function hyper(body) {
  const r = await fetch('https://api.hyperliquid.xyz/info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(4500),
  })
  if (!r.ok) throw Error('Brak odpowiedzi Hyperliquid')
  return r.json()
}
async function liveContracts() {
  const t = Date.now()
  const [{ universe }, contexts] = await hyper({ type: 'metaAndAssetCtxs', dex: 'xyz' })
  const made = {}
  for (const [id, symbol] of contracts) {
    const i = universe.findIndex((a) => a.name === symbol && !a.isDelisted)
    const price = Number(contexts[i]?.midPx),
      prev = Number(contexts[i]?.prevDayPx)
    if (good(price, prev)) made[id] = { price, t, day: (price / prev - 1) * 100 }
  }
  return made
}
async function contractHistory(coin, step) {
  const size = Math.min(step, DAY)
  const interval = size === 3600 ? '1h' : steps[size][0]
  const endTime = Date.now()
  const bars = await hyper({
    type: 'candleSnapshot',
    req: {
      coin,
      interval,
      startTime: endTime - (step > DAY ? 4900 : COUNT) * size * 1000,
      endTime,
    },
  })
  const list = bars
    .filter(
      (b) =>
        b.s === coin &&
        b.i === interval &&
        Number.isSafeInteger(b.t) &&
        b.t <= endTime &&
        good(+b.o, +b.h, +b.l, +b.c) &&
        +b.l <= Math.min(+b.o, +b.c) &&
        +b.h >= Math.max(+b.o, +b.c),
    )
    .map((b) => [b.t / 1000, +b.o, +b.h, +b.l, +b.c])
  if (!list.length) throw Error('Brak świec kontraktu')
  const rows = step > DAY ? pack(list, step) : list
  return { candles: rows.slice(-COUNT).map(([t, ...values]) => [t * 1000, ...values]) }
}
// Awaria jednego dostawcy lub paczki nie odbiera pozostałym instrumentom notowań.
async function extended() {
  const jobs = [liveContracts()]
  for (const list of [base, added])
    for (let i = 0; i < list.length; i += PART)
      jobs.push(quotes(list.slice(i, i + PART)).then((r) => r.quotes))
  const made = Object.assign(
    {},
    ...(await Promise.allSettled(jobs)).flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])),
  )
  if (!Object.keys(made).length) throw Error('Brak kursów')
  return { quotes: made }
}
async function quotes(ids) {
  const parts = Array.from({ length: Math.ceil(ids.length / PART) }, (_, i) =>
    ids.slice(i * PART, (i + 1) * PART).map((id) => symbols[id]),
  )
  // Bez jednej części nie ma całej odpowiedzi. Inaczej gra uznałaby stary kurs za świeży.
  const answers = await Promise.all(
    parts.map((part) =>
      ask(
        `/v7/finance/spark?symbols=${encodeURIComponent(part.join(','))}&range=1d&interval=1d&indicators=close`,
      ),
    ),
  )
  const found = new Map(
    answers.flatMap(({ spark }) => spark.result).map(({ symbol, response }) => [symbol, response[0].meta]),
  )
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
  const symbol = encodeURIComponent(symbols[id] ?? coins[id])
  const answer = await ask(`/v8/finance/chart/${symbol}?interval=${interval}&range=${range}`)
  const { timestamp = [], indicators } = answer.chart.result[0]
  const { open = [], high = [], low = [], close = [] } = indicators.quote[0]
  // Puste dni mają null albo zero. Ujemna cena jest prawdziwa: w kwietniu 2020 za ropę dopłacano.
  return timestamp
    .map((t, i) => [t, open[i], high[i], low[i], close[i]])
    .filter(([, ...prices]) => prices.every((price) => Number.isFinite(price) && price !== 0))
}
// Na końcu listy źródło dokleja bieżący kurs z niepełną minutą. To nie jest świeca. Godziny w Nowym Jorku
// zaczynają się o wpół, stąd siatka co pół godziny.
const whole = (list, step) => list.filter(([t]) => t % Math.min(step, 1800) === 0)
// Sesje zaczynają się o różnych porach, a na walutach o północy w Londynie. Dzień stoi na osi o północy, tydzień
// w poniedziałek, a miesiąc i rok pierwszego dnia.
function startOf(t, step) {
  const day = Math.floor((t + 7200) / DAY),
    date = new Date(day * DAY * 1000)
  if (step === DAY) return day * DAY
  if (step === WEEK) return (day - ((date.getUTCDay() + 6) % 7)) * DAY
  return Date.UTC(date.getUTCFullYear(), step === MONTH ? date.getUTCMonth() : 0) / 1000
}
function pack(list, step) {
  const made = new Map()
  for (const [t, ...prices] of list) {
    const start = startOf(t, step),
      candle = made.get(start)
    if (!candle) made.set(start, [start, ...prices])
    else {
      candle[2] = Math.max(candle[2], prices[1])
      candle[3] = Math.min(candle[3], prices[2])
      candle[4] = prices[3]
    }
  }
  const ready = [...made.values()]
  // Źródło zaczyna zwykle w środku pierwszego okresu, więc nie zna jego otwarcia.
  return step > DAY && ready.length > 1 && startOf(list[0][0], DAY) > ready[0][0] ? ready.slice(1) : ready
}
async function candles(id, step) {
  const list = (await chart(id, ...sourceOf(id, step))).filter(([t]) => t >= (since[id] ?? 0))
  const ready = (step < DAY ? whole(list, step) : pack(list, step)).slice(-COUNT)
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
  const {
    id,
    step,
    hours: range,
    more,
    ...other
  } = Object.fromEntries(new URLSearchParams(url.split('?')[1]))
  if (Object.keys(other).length) return undefined
  if (more !== undefined)
    return id !== undefined || step !== undefined || range !== undefined
      ? undefined
      : more === '1'
        ? { key: 'quotes+', seconds: 8, run: () => quotes(base) }
        : more === '2'
          ? { key: 'quotes-v2', seconds: 8, run: extended }
          : undefined
  if (range !== undefined)
    return (range === '3mo' || range === '5d') && !id && !step
      ? { key: range, seconds: range === '5d' ? 60 : 300, run: () => hours(range) }
      : undefined
  if (id === undefined && step === undefined) return { key: 'quotes', seconds: 8, run: () => quotes(ids) }
  if (!Object.hasOwn(steps, step ?? '')) return undefined
  if (contracts.has(id))
    return {
      key: id + '/' + step,
      seconds: Math.min(300, step / 3),
      run: () => contractHistory(contracts.get(id), +step),
    }
  if (!Object.hasOwn(symbols, id ?? '')) {
    if (step < WEEK) return undefined
    // Pusta lista mówi grze, że starszych świec tej monety nie ma.
    if (!Object.hasOwn(coins, id ?? ''))
      return { key: 'none', seconds: 300, run: async () => ({ candles: [] }) }
  }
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
