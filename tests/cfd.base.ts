import type { BrowserContext, WebSocketRoute } from '@playwright/test'
import { expect, type Page } from './base'
import { RULES } from '../src/cfd/wire'
import { answer, quoteAt } from './cfd.prices'

export const MINUTE = 60_000
// Wtorek o 16:00 w Polsce. Wszystkie rynki w grze są wtedy otwarte, a prawdziwy zegar zamykałby je w nocy,
// w weekendy i w święta.
export const DAY = Date.parse('2026-12-22T16:00:00+01:00')
export const SAVE = 'cfd.Gracz_Discord'

// Podstawione giełdy i zegar strony. Cenę krypto ustala test, low to najniższa cena w historii, asked liczy
// zapytania i połączenia, lines same połączenia, a mute ucisza łącze bez zrywania go. still zatrzymuje zegar.
// Pozostałe kursy podaje cfd.prices.ts: shares wyłącza ich źródło, a quiet zatrzymuje je na poprzedniej sesji.
export async function exchange(
  context: BrowserContext,
  start: {
    price?: number
    low?: number
    works?: boolean
    shares?: boolean
    quiet?: boolean
    now?: number
    still?: boolean
    pin?: boolean
    tour?: boolean
  } = {},
) {
  // Samouczek zasłania grę, więc większość testów ma go już za sobą.
  if (!start.tour)
    await context.addInitScript(() => {
      const key = 'bazarek.2027.cfd-samouczek'
      if (!localStorage.getItem(key)) localStorage.setItem(key, '"koniec"')
    })
  // Zlecenie jest w testach przypięte, bo zwykle wysuwa się dopiero przy transakcji.
  if (start.pin !== false)
    await context.addInitScript(() => {
      const key = 'bazarek.2027.cfd-wyglad'
      if (!localStorage.getItem(key)) localStorage.setItem(key, '{"pin":true}')
    })
  const state = {
    ...{ price: 50_000, low: 0, works: true, shares: true, quiet: false },
    ...{ now: DAY, asked: 0, lines: 0, mute: false },
    ...start,
  }
  let ahead = state.now - Date.now()
  const clock = () => (start.still ? state.now : Date.now() + ahead)
  const moved = new Map<string, number>()
  await context.route('**/api/market-prices**', async (route) => {
    state.asked++
    if (!state.shares) return route.fulfill({ status: 503 })
    const now = clock(),
      json = answer(new URL(route.request().url()).searchParams, now)
    if (json.quotes)
      for (const id of Object.keys(json.quotes)) {
        if (state.quiet) json.quotes[id] = quoteAt(id, now - 12 * 36e5)
        if (moved.has(id)) json.quotes[id].price = moved.get(id)!
      }
    await route.fulfill({ json })
  })
  if (start.still) await context.clock.setFixedTime(state.now)
  else await context.clock.install({ time: state.now })
  const sockets = new Set<WebSocketRoute>()
  let serial = 1000
  const send = (ws: WebSocketRoute, message: object) => ws.send(JSON.stringify(message))
  // Kurs z podsumowaniem doby. Prawdziwa giełda przysyła go na wejściu i po każdej transakcji.
  const opening = state.price
  const ticker = (ws: WebSocketRoute, symbol: string, type: 'snapshot' | 'update') => {
    const { price: last, low } = state
    const data = { symbol, last, low: low || last * 0.999, high: last * 1.001 }
    send(ws, { channel: 'ticker', type, data: [{ ...data, change_pct: (last / opening - 1) * 100 }] })
  }
  await context.route('https://api.kraken.com/**', async (route) => {
    state.asked++
    if (!state.works) return route.abort()
    const query = new URL(route.request().url()).searchParams
    const step = Number(query.get('interval')) * 60
    // Jak prawdziwa: świece po since, ale najwyżej 720 ostatnich i ta, która trwa.
    const last = Math.floor(clock() / 1000 / step) * step,
      first = Math.max((Math.floor(Number(query.get('since')) / step) + 1) * step, last - 720 * step)
    const { price, low } = state
    const candle = [price, price * 1.001, low || price * 0.999, price].map(String)
    const list = Array.from({ length: (last - first) / step + 1 }, (_, i) => [first + i * step, ...candle])
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: { error: [], result: { [query.get('pair')!]: list, last } },
    })
  })
  await context.routeWebSocket(/api\.hyperliquid\.xyz/, () => {})
  await context.routeWebSocket(/ws\.kraken\.com/, (ws) => {
    state.asked++
    state.lines++
    if (!state.works) return void ws.close()
    sockets.add(ws)
    const beat = setInterval(() => state.mute || send(ws, { channel: 'heartbeat' }), 1000)
    context.once('close', () => clearInterval(beat))
    ws.onMessage((raw) => {
      const { method, req_id, params } = JSON.parse(String(raw)) as {
        method: string
        req_id?: number
        params?: { channel: string; symbol: string[]; snapshot?: boolean }
      }
      if (method === 'ping' && !state.mute) send(ws, { method: 'pong', req_id })
      if (method !== 'subscribe' || !params?.snapshot) return
      if (params.channel === 'ticker')
        return params.symbol.forEach((symbol) => ticker(ws, symbol, 'snapshot'))
      // Na wejściu przychodzą też starsze transakcje. Ich cena nie może niczego zmienić.
      for (const symbol of params.symbol)
        send(ws, {
          channel: 'trade',
          type: 'snapshot',
          data: [
            { symbol, price: 1, trade_id: 1 },
            { symbol, price: state.price, trade_id: ++serial },
          ],
        })
    })
  })
  return Object.assign(state, {
    clock,
    // Nowy kurs akcji, indeksu, surowca albo waluty. Strona zobaczy go przy najbliższym pytaniu.
    set: (id: string, price: number) => void moved.set(id, price),
    // Przewija czas na stronie i na giełdach. Po ośmiu sekundach ciszy strona uznaje łącze za zerwane, więc czas
    // idzie krokami, a między nimi giełda daje znak życia, tak jak prawdziwa.
    async pass(page: Page, ms: number) {
      const beat = async () => {
        if (!state.mute) for (const ws of sockets) send(ws, { channel: 'heartbeat' })
        await page.evaluate(() => {})
      }
      await beat()
      for (let left = ms; left > 0; left -= 6000) {
        const step = Math.min(left, 6000)
        ahead += step
        await page.clock.fastForward(step)
        await beat()
      }
    },
    // Przeskakuje cały dzień naraz, jak uśpiony komputer. Potem strona łączy się z giełdą od nowa.
    async leap(page: Page, ms: number) {
      ahead += ms
      await page.clock.fastForward(ms)
    },
    // Transakcja na bitcoinie po nowej cenie.
    trade(price: number) {
      state.price = price
      for (const ws of sockets) {
        send(ws, {
          channel: 'trade',
          type: 'update',
          data: [{ symbol: 'BTC/USD', price, trade_id: ++serial }],
        })
        ticker(ws, 'BTC/USD', 'update')
      }
    },
  })
}

export const title = (page: Page) => page.getByRole('heading', { level: 1 })
export const ticket = (page: Page) => page.getByRole('form', { name: 'Nowa pozycja' })
export const mine = (page: Page) => page.getByRole('region', { name: 'Twoje pozycje' })
export const ranking = (page: Page) => page.getByRole('region', { name: 'Ranking' })
export const moves = (page: Page) => page.getByRole('region', { name: 'Ruchy graczy' })
export const quick = (page: Page) => page.getByRole('group', { name: 'Kup albo sprzedaj na wykresie' })
export const chart = (page: Page) => page.getByRole('img', { name: /^Wykres/ })
export const list = (page: Page) => page.getByRole('navigation', { name: 'Instrumenty' })
export const notes = (page: Page) => page.locator('.watch-stack')
// Kurs na żywo: pod nazwą instrumentu nie ma wtedy żadnej uwagi, a źródło kursu jest w podpowiedzi.
export async function running(page: Page, source = 'giełdy Kraken', timeout?: number) {
  const head = page.locator('.desk-chart > header')
  await expect(head.locator('#desk-asset button')).toHaveAttribute(
    'title',
    `Zmień instrument. Kursy z ${source}.`,
  )
  await expect(head.locator('div > small')).toHaveCount(0, { timeout })
  await expect(head.locator('strong')).toHaveText(/\d/)
}
// Nazwa od początku, bo obok stoi gwiazdka „Ulubione: …”.
export const choose = (page: Page, name: RegExp) => list(page).getByRole('button', { name }).click()
export const kept = (page: Page, key: string) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem('bazarek.2027.' + key) ?? 'null'), key)

export async function createAccount(page: Page) {
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Discord' }).click()
  await dialog.getByRole('button', { name: 'Załóż konto' }).click()
  await expect(title(page)).toHaveText('Warunki gry')
}
// Koło, które przenosi do CFD, żyje niecałą sekundę, więc jego ślady zbiera obserwator w samej stronie:
// skąd ruszyło i czy pod znikającym kołem było już to, na co czeka gracz.
export async function watchCircle(page: Page, from: string, ready: string) {
  await page.evaluate(
    ([from, ready]) => {
      const seen = ((window as unknown as { seen: string[] }).seen = [])
      const is = (node: Node) => (node as Element).className === 'dip'
      const middle = (el: Element) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return [x + width / 2, y + height / 2]
      }
      const button = middle(document.querySelector(from)!)
      new MutationObserver((changes) => {
        for (const { addedNodes, removedNodes } of changes) {
          for (const node of [...addedNodes].filter(is)) {
            const drops = [...(node as Element).children].map(middle)
            const near = drops.every((p) => Math.hypot(p[0] - button[0], p[1] - button[1]) < 2)
            seen.push(near ? 'rusza z przycisku' : 'rusza skądinąd')
          }
          if ([...removedNodes].some(is)) seen.push(document.querySelector(ready) ? 'gotowe' : 'pusto')
        }
      }).observe(document.body, { childList: true })
    },
    [from, ready],
  )
  return () => page.evaluate(() => (window as unknown as { seen: string[] }).seen)
}
export async function join(page: Page) {
  await page.goto('/#cfd-gra')
  await createAccount(page)
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(title(page)).toHaveText('Gra CFD')
}
// Zalogowany gracz, który otwiera dowolną stronę Bazarka. account to jego rachunek z gry, a null znaczy, że
// jeszcze w nią nie wszedł. more dokłada resztę pamięci przeglądarki.
export async function visit(
  page: Page,
  url: string,
  account: object | null = {},
  { nick = 'Gracz_Discord', alerts = [], ...more }: Record<string, unknown> = {},
) {
  const saved = {
    ...(account && {
      ['cfd.' + nick]: {
        accepted: '2026-12-01T00:00:00.000Z',
        rules: RULES,
        account: {
          round: '2026-12',
          since: DAY - 864e5,
          cash: 10_000,
          open: [],
          orders: [],
          closed: [],
          ...account,
        },
        alerts,
      },
    }),
    ...{ provider: 'Discord', account: { provider: 'Discord', since: '2026-12-14T07:00:00.000Z' }, ...more },
  }
  await page.addInitScript((saved) => {
    // Tylko przed pierwszą stroną. Potem w pamięci jest już to, co zapisała gra.
    if (localStorage.getItem('bazarek.2027.provider')) return
    for (const [key, value] of Object.entries(saved))
      localStorage.setItem('bazarek.2027.' + key, JSON.stringify(value))
  }, saved)
  await page.goto(url)
}
// Rachunek zapisany wcześniej, na przykład przed zamknięciem karty.
export async function comeBack(page: Page, account: object, more: object = {}) {
  await page.goto('/#cfd-gra')
  await createAccount(page)
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    'bazarek.2027.' + SAVE,
    JSON.stringify({
      accepted: '2026-01-01T00:00:00.000Z',
      rules: RULES,
      account: { orders: [], ...account },
      ...more,
    }),
  ] as const)
  await page.reload()
  await expect(title(page)).toHaveText('Gra CFD')
}
