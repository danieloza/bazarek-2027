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
// Spółki z innych krajów, których akcje są też w Nowym Jorku.
const abroad = Object.values(catalog.world).flatMap(Object.keys)
const funds = [...Object.keys(catalog.etf), ...Object.keys(catalog.funds)]
// Skrót w źródle. W grze jest inny, gdy taki sam ma już kryptowaluta, jak Ethena i Enea, albo inna spółka.
const tickerOf = (id) => catalog.twins[id] ?? id
const list = (ids, end = '') => {
  for (const id of ids) symbols[id] = tickerOf(id) + end
}
list([...Object.keys(catalog.us), ...abroad, ...funds])
// Giełdy spoza Stanów mają w źródle końcówkę.
const ends = { xetra: '.DE', gpw: '.WA', paris: '.PA', amsterdam: '.AS', milan: '.MI', madrid: '.MC' }
list(Object.keys(catalog.de), ends.xetra)
list(Object.keys(catalog.pl), ends.gpw)
for (const [market, names] of Object.entries(catalog.europe)) list(Object.keys(names), ends[market])
for (const id of Object.keys(catalog.hongkong)) symbols[id] = id.slice(2) + '.HK'
// Warszawa i Mediolan mają indeksy pod skrótem giełdy, a reszta z daszkiem na początku.
for (const [market, names] of Object.entries(catalog.indexes))
  for (const id of Object.keys(names))
    symbols[id] = market === 'gpw' || market === 'milan' ? id + ends[market] : '^' + id
Object.assign(symbols, { WIGBANKI: 'WIG-BANKI.WA', WIGGAMES5: 'WIG-GAMES5.WA', HSTECH: 'HSTECH.HK' })
for (const pair of `GBPAUD GBPCAD GBPNZD EURNZD USDSGD USDCNH EURCNH USDDKK USDHUF EURMXN GBPSEK GBPNOK`.split(
  ' ',
))
  symbols[pair] = pair + '=X'
const contracts = new Map(
  [catalog.xyz, catalog.futures, catalog.perpetual]
    .flatMap(Object.keys)
    .map((symbol) => ['HL' + symbol, 'xyz:' + symbol]),
)
// Tyle instrumentów źródło podaje w jednej odpowiedzi.
const PART = 20
// Pełny katalog idzie paczkami i nie każda jest potrzebna co 8 sekund. Kursy z Europy, Hongkongu i surowców są
// i tak opóźnione, a dalsze spółki z Nowego Jorku ogląda mało kto. Te, które ktoś ma na wykresie albo w pozycji, idą
// dodatkowo osobną paczką.
const american = [
  'SPX',
  'NVDA',
  'TSLA',
  'AAPL',
  ...Object.keys(catalog.indexes.usa),
  ...Object.keys(catalog.us),
]
const money = Object.keys(symbols).filter((id) => symbols[id].endsWith('=X'))
// Rynki z kursem na żywo.
const live = new Set([...american, ...abroad, ...funds, ...money])
const late = Object.keys(symbols).filter((id) => !live.has(id))
const batches = [
  [8, american.slice(0, PART)],
  [15, american.slice(PART, 3 * PART)],
  [45, [...american.slice(3 * PART), ...abroad, ...funds]],
  [8, money.slice(0, PART)],
  [15, money.slice(PART)],
  [60, late],
].flatMap(([seconds, list]) =>
  Array.from({ length: Math.ceil(list.length / PART) }, (_, i) => ({
    seconds,
    ids: list.slice(i * PART, (i + 1) * PART),
  })),
)
// Te są świeże i bez osobnej paczki.
const often = new Set(batches.filter(({ seconds }) => seconds < 10).flatMap(({ ids }) => ids))
// Świece długich okresów serwer oddaje z pamięci do pięciu minut, więc przez tyle nie słychać, że ktoś na nie patrzy.
const WATCHED = 6 * 60_000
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
// Dziennej historii indeksów z Warszawy, Hang Seng Tech i juana źródło nie prowadzi, więc ich dni powstają z godzin.
// W miesiącach surowców gubi te, które zaczęły się w niedzielę, więc powstają z dni.
const sourceOf = (id, step) =>
  (['W20', 'HSTECH', 'USDCNH', 'EURCNH'].includes(id) || Object.hasOwn(catalog.indexes.gpw, id)) &&
  step >= DAY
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
async function contractBars(coin, size, count) {
  const interval = size === 3600 ? '1h' : steps[size][0]
  const endTime = Date.now()
  const bars = await hyper({
    type: 'candleSnapshot',
    req: { coin, interval, startTime: endTime - count * size * 1000, endTime },
  })
  return bars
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
}
const inMs = (rows) => rows.map(([t, ...values]) => [t * 1000, ...values])
async function contractHistory(coin, step) {
  const list = await contractBars(coin, Math.min(step, DAY), step > DAY ? 4900 : COUNT)
  if (!list.length) throw Error('Brak świec kontraktu')
  const rows = step > DAY ? pack(list, step) : list
  return { candles: inMs(rows.slice(-COUNT)) }
}
// Kontrakt w chwili polecenia: ostatnie dwie godziny minuta po minucie i środek między najlepszymi ofertami. Świece
// powstają z transakcji, a na spokojnym kontrakcie ostatnia bywa sprzed godziny.
async function contractNow(coin) {
  const [recent, book] = await Promise.all([contractBars(coin, 60, 120), hyper({ type: 'l2Book', coin })])
  const [bid, ask] = book.levels.map(([best]) => Number(best?.px))
  const list = recent.length ? recent : await contractBars(coin, 60, COUNT)
  if (!good(bid, ask) || !list.length) throw Error('Brak ofert kontraktu')
  return { middle: (bid + ask) / 2, candles: inMs(list) }
}
// Zapamiętuje każdą paczkę osobno. Gdy cały rynek śpi, wystarczy zajrzeć co minutę, a pojedynczą wpadkę źródła
// przykrywa poprzednia odpowiedź.
function catalogue() {
  const kept = new Map()
  // Kiedy ostatnio ktoś pytał o świece instrumentu, od najdawniejszego. Wykres i rozliczanie pozycji robią to co chwilę.
  const watched = new Map()
  const batch = async ({ seconds, ids, key = ids }) => {
    const old = kept.get(key),
      now = Date.now()
    if (old && now < old.until) return old.made
    try {
      const { quotes: made } = await quotes(ids)
      const asleep = now - Math.max(...Object.values(made).map(({ t }) => t)) > 40 * 60_000
      kept.set(key, { made, at: now, until: now + (asleep ? 60 : seconds) * 1000 - 500 })
      return made
    } catch (error) {
      if (old && now - old.at < 100_000) return old.made
      throw error
    }
  }
  // Awaria jednego dostawcy lub paczki nie odbiera pozostałym instrumentom notowań.
  const run = async () => {
    const now = Date.now(),
      ids = [...watched.keys()].filter((id) => now - watched.get(id) < WATCHED).slice(-PART)
    const [fast, ...answers] = await Promise.allSettled([
      ids.length ? batch({ key: 'watched', seconds: 8, ids }) : {},
      liveContracts(),
      ...batches.map(batch),
    ])
    const made = Object.assign({}, ...answers.flatMap(({ value }) => value ?? []))
    for (const [id, quote] of Object.entries(fast.value ?? {})) if (!(made[id]?.t > quote.t)) made[id] = quote
    if (!Object.keys(made).length) throw Error('Brak kursów')
    return { quotes: made }
  }
  const watch = (id) => {
    if (!Object.hasOwn(symbols, id) || often.has(id)) return
    watched.delete(id)
    watched.set(id, Date.now())
  }
  return { run, watch }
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
    // W dni bez sesji źródło nie zawsze podaje zmianę. Sam kurs jest wtedy dalej dobry.
    const day = meta.regularMarketChangePercent
    made[id] = {
      price: meta.regularMarketPrice,
      t: meta.regularMarketTime * 1000,
      low: meta.regularMarketDayLow,
      high: meta.regularMarketDayHigh,
      day: Number.isFinite(day) ? +day.toFixed(3) : undefined,
    }
  }
  if (!Object.keys(made).length) throw new Error('Brak kursów')
  return { quotes: made }
}

async function chart(id, interval, range) {
  return (await chartOf(id, interval, range)).rows
}
// fresh: źródło trzyma odpowiedź na ten sam adres do 14 sekund, a w chwili polecenia to za długo.
async function chartOf(id, interval, range, fresh = '') {
  const symbol = encodeURIComponent(symbols[id] ?? coins[id])
  const answer = await ask(`/v8/finance/chart/${symbol}?interval=${interval}&range=${range}${fresh}`)
  const { meta, timestamp = [], indicators } = answer.chart.result[0]
  const { open = [], high = [], low = [], close = [] } = indicators.quote[0]
  // Puste dni mają null albo zero. Ujemna cena jest prawdziwa: w kwietniu 2020 za ropę dopłacano.
  const rows = timestamp
    .map((t, i) => [t, open[i], high[i], low[i], close[i]])
    .filter(([, ...prices]) => prices.every((price) => Number.isFinite(price) && price !== 0))
  return { meta, rows }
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

// Strumień źródła podaje kurs co sekundę, zakodowany jako protobuf: pole 1 to symbol, 2 to cena, a 3 to chwila.
function quoteIn(data) {
  const bytes = Buffer.from(JSON.parse(data).message ?? '', 'base64'),
    found = {}
  let i = 0
  const varint = () => {
    let n = 0n
    for (let shift = 0n; i < bytes.length && shift < 70n; shift += 7n) {
      const byte = bytes[i++]
      n |= BigInt(byte & 127) << shift
      if (byte < 128) return n
    }
    throw Error('Urwana wiadomość')
  }
  while (i < bytes.length) {
    const key = Number(varint()),
      field = key >> 3,
      kind = key & 7
    if (kind === 0) {
      const n = varint()
      if (field === 3) found.t = Number((n >> 1n) ^ -(n & 1n))
    } else if (kind === 1) i += 8
    else if (kind === 5) {
      if (field === 2) found.price = bytes.readFloatLE(i)
      i += 4
    } else if (kind === 2) {
      const size = Number(varint())
      if (field === 1) found.symbol = bytes.toString('utf8', i, i + size)
      i += size
    } else throw Error('Nieznana wiadomość')
  }
  return found
}
// Pierwszy kurs waluty ze strumienia. Zwykła odpowiedź źródła odświeża kursy walut raz na minutę, a tu liczy się każda
// sekunda. near to kurs z tej odpowiedzi: cena, która od niego mocno odbiega, to pomyłka.
const STREAM = 'wss://streamer.finance.yahoo.com/?version=2'
function streamed(id, near) {
  // Pary z dolarem na początku strumień zna pod samą drugą walutą.
  const symbol = symbols[id].replace(/^USD(?=...=X$)/, '')
  return new Promise((done) => {
    let socket
    const finish = (quote) => {
      clearTimeout(timer)
      try {
        socket?.close()
      } catch {
        // Łącze i tak już nie działa.
      }
      done(quote)
    }
    const timer = setTimeout(finish, 3500)
    try {
      socket = new WebSocket(STREAM)
      socket.addEventListener('open', () => socket.send(JSON.stringify({ subscribe: [symbol] })))
      for (const end of ['error', 'close']) socket.addEventListener(end, () => finish())
      socket.addEventListener('message', async ({ data }) => {
        try {
          const quote = quoteIn(data),
            { price } = await near
          if (
            quote.symbol === symbol &&
            good(quote.price, quote.t) &&
            Math.abs(quote.price / price - 1) < 0.03
          )
            finish({ price: quote.price, t: quote.t })
        } catch {
          // Następna wiadomość może być dobra.
        }
      })
    } catch {
      finish()
    }
  })
}
// Żywy rynek w chwili polecenia: cena i chwila ostatniej transakcji oraz minuty z tej sesji, które już się skończyły.
async function justNow(id) {
  const reading = chartOf(id, '1m', '1d', '&_=' + Date.now()).then(({ meta, rows }) => {
    const { regularMarketPrice: price, regularMarketTime: t } = meta
    if (!good(price, t)) throw Error('Brak kursu')
    return { price, t, rows }
  })
  const [{ price, t, rows }, live] = await Promise.all([
    reading,
    money.includes(id) ? streamed(id, reading) : undefined,
  ])
  const now = Date.now() / 1000
  // Minuta jest pewna, gdy źródło widziało już późniejszą transakcję albo minęła cała następna.
  const done = whole(rows, 60).filter(([start]) => start + 60 <= Math.max(t, now - 60))
  return { price, t: t * 1000, ...live, candles: inMs(done.slice(-120)) }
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
function plan(url, extended) {
  const {
    id,
    step,
    hours: range,
    more,
    now,
    ...other
  } = Object.fromEntries(new URLSearchParams(url.split('?')[1]))
  if (Object.keys(other).length) return undefined
  if (now !== undefined) {
    const run = contracts.has(now)
      ? () => contractNow(contracts.get(now))
      : live.has(now) && (() => justNow(now))
    return run && [id, step, range, more].every((other) => other === undefined)
      ? { key: 'now/' + now, seconds: 1, run }
      : undefined
  }
  if (more !== undefined)
    return id !== undefined || step !== undefined || range !== undefined
      ? undefined
      : more === '1'
        ? { key: 'quotes+', seconds: 8, run: () => quotes(base) }
        : more === '2'
          ? { key: 'quotes-v2', seconds: 8, run: extended.run }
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
  extended.watch(id)
  return { key: `${id}/${step}`, seconds: Math.min(300, step / 3), run: () => candles(id, +step) }
}

function createMarketPricesHandler() {
  // Dwa równoczesne pytania o to samo czekają na jedną odpowiedź.
  const kept = new Map()
  const extended = catalogue()
  return async (request, response) => {
    if (request.method !== 'GET') return void response.writeHead(405, { Allow: 'GET' }).end()
    const job = plan(request.url, extended)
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
