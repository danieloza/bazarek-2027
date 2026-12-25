import type { BrowserContext, WebSocketRoute } from '@playwright/test'
import { expect, type Page } from './base'

export const MINUTE = 60_000
// Wtorek o 16:00 w Polsce. Wszystkie rynki w grze są wtedy otwarte, a prawdziwy zegar zamykałby je w nocy,
// w weekendy i w święta.
export const DAY = Date.parse('2026-12-22T16:00:00+01:00')
export const SAVE = 'cfd.Gracz_Discord'

// Podstawiona giełda i zegar strony. Cenę ustala test, low to najniższa cena w historii, asked liczy zapytania
// i połączenia, lines same połączenia, a mute ucisza łącze bez zrywania go. still zatrzymuje zegar.
export async function exchange(
  context: BrowserContext,
  start: { price?: number; low?: number; works?: boolean; now?: number; still?: boolean } = {},
) {
  const state = { price: 50_000, low: 0, works: true, now: DAY, asked: 0, lines: 0, mute: false, ...start }
  const shift = state.now - Date.now(),
    clock = () => (start.still ? state.now : Date.now() + shift)
  if (start.still) await context.clock.setFixedTime(state.now)
  else await context.clock.install({ time: state.now })
  const sockets = new Set<WebSocketRoute>()
  let serial = 1000
  const send = (ws: WebSocketRoute, message: object) => ws.send(JSON.stringify(message))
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
        params?: { channel: string; symbol: string[] }
      }
      if (method === 'ping' && !state.mute) send(ws, { method: 'pong', req_id })
      if (method !== 'subscribe' || params?.channel !== 'trade') return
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
    // Transakcja na bitcoinie po nowej cenie.
    trade(price: number) {
      state.price = price
      for (const ws of sockets)
        send(ws, {
          channel: 'trade',
          type: 'update',
          data: [{ symbol: 'BTC/USD', price, trade_id: ++serial }],
        })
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
// Nazwa od początku, bo obok stoi gwiazdka „Ulubione: …”.
export const choose = (page: Page, name: RegExp) => list(page).getByRole('button', { name }).click()
export const kept = (page: Page, key: string) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem('bazarek.27.' + key) ?? 'null'), key)

export async function createAccount(page: Page) {
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Discord' }).click()
  await dialog.getByRole('button', { name: 'Załóż konto' }).click()
  await expect(title(page)).toHaveText('Warunki gry')
}
export async function join(page: Page) {
  await page.goto('/#cfd-gra')
  await createAccount(page)
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(title(page)).toHaveText('CFD demo')
}
// Rachunek zapisany wcześniej, na przykład przed zamknięciem karty.
export async function comeBack(page: Page, account: object) {
  await page.goto('/#cfd-gra')
  await createAccount(page)
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    'bazarek.27.' + SAVE,
    JSON.stringify({ accepted: '2026-01-01T00:00:00.000Z', account }),
  ] as const)
  await page.reload()
  await expect(title(page)).toHaveText('CFD demo')
}
