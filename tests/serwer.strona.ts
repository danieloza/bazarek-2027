import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import type { WebSocketRoute } from '@playwright/test'
import { test as base, expect, type Page } from './base'
import { handle } from '../worker/router'
import { MINUTE, world } from './serwer.base'
import { around, env } from './serwer.wejscia'
import { DAY, exchange } from './cfd.base'
import { quoteAt } from './cfd.prices'

// Zbudowana strona i prawdziwy serwer gry pod jednym adresem, tak jak w sieci. Podstawione są tylko giełdy, zegar
// i pięć platform.
const dir = process.env.SERWER_DIR || 'dist-serwer'
const kinds: Record<string, string> = {
  ...{ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' },
  ...{ '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' },
}
type Start = { price?: number; now?: number; tour?: boolean }
export type Stage = Awaited<ReturnType<typeof stage>>

// Nagłówki, które Cloudflare dokłada do każdego pliku strony. Bierze je z pliku w zbudowanym katalogu.
async function shields() {
  const text = await readFile(join(dir, '_headers'), 'utf8').catch(() => '')
  const lines = /^\/\*\n((?:  .+\n?)+)/m.exec(text)?.[1].trim().split(/\n\s*/) ?? []
  return Object.fromEntries(lines.map((line) => line.split(/: (.*)/).slice(0, 2)))
}

async function stage(page: Page, { price = 50_000, now = DAY, tour }: Start = {}) {
  const market = await exchange(page.context(), { price, now, tour }),
    w = world({
      now,
      first: { BTC: price, ...Object.fromEntries(['CDR', 'AAPL'].map((id) => [id, quoteAt(id, now).price])) },
    }),
    { game, chat, room, mind, windows, ask, people, breakIt } = around(w),
    asked: string[] = []
  // Serwer i strona mają jeden zegar.
  Object.defineProperty(w.market, 'now', { get: market.clock })
  // deaf: łącze czatu się nie otwiera.
  const state = { down: false, lost: false, deaf: false },
    shield = await shields(),
    lines = new Set<WebSocketRoute>()
  await page.context().routeWebSocket(/\/api\/czat\/$/, (ws) => {
    if (state.deaf) return void ws.close()
    const hear = (news: object) => ws.send(JSON.stringify(news))
    windows.add(hear)
    const count = () => windows.forEach((hear) => hear({ k: 'online', n: windows.size }))
    hear({ ...room.start(1), online: windows.size })
    count()
    lines.add(ws)
    ws.onMessage((text) => text === '.' && ws.send('.'))
    ws.onClose(() => {
      windows.delete(hear)
      lines.delete(ws)
      count()
    })
  })
  const site = createServer(async (request, response) => {
    const url = new URL(request.url!, 'http://' + request.headers.host)
    // Strona platformy, na której gracz od razu się zgadza i wraca z kodem.
    if (url.pathname === '/zgoda') {
      const back = new URL(url.searchParams.get('redirect_uri')!)
      back.search = new URLSearchParams({ code: 'kod', state: url.searchParams.get('state')! }).toString()
      return void response.writeHead(302, { Location: back.href }).end()
    }
    if (!url.pathname.startsWith('/api/')) {
      const file = join(dir, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname))
      const body = await readFile(file).catch(() => undefined)
      return void response
        .writeHead(body ? 200 : 404, {
          ...shield,
          'Content-Type': kinds[extname(file)] ?? 'application/octet-stream',
        })
        .end(body)
    }
    asked.push(`${request.method} ${url.pathname}`)
    if (state.down) return void response.writeHead(503).end('przerwa')
    const parts: Buffer[] = []
    for await (const part of request) parts.push(part as Buffer)
    const answer = await handle(
      new Request(url, {
        method: request.method,
        headers: request.headers as Record<string, string>,
        body: parts.length ? Buffer.concat(parts) : undefined,
      }),
      env,
      game,
      chat,
      ask,
      w.market.now,
    )
    // Polecenie doszło i się wykonało, ale odpowiedź zginęła po drodze.
    if (state.lost && request.method === 'POST') {
      state.lost = false
      return void response.destroy()
    }
    const headers: Record<string, string | string[]> = Object.fromEntries(answer.headers)
    // Test nie wychodzi do sieci. Platforma stoi pod inną nazwą, więc powrót jest z obcej strony, tak jak naprawdę.
    const near = (address: string) => `http://localhost:${url.port}/zgoda` + new URL(address).search
    if (headers.location && URL.canParse(headers.location as string))
      headers.location = near(headers.location as string)
    let body = Buffer.from(await answer.arrayBuffer())
    // Podłączanie platformy dostaje jej adres w treści odpowiedzi.
    if (url.pathname === '/api/konto/polacz' && answer.ok)
      body = Buffer.from(JSON.stringify({ adres: near(JSON.parse(body.toString()).adres) }))
    const cookies = answer.headers.getSetCookie()
    if (cookies.length) headers['set-cookie'] = cookies
    response.writeHead(answer.status, headers).end(body)
  })
  await new Promise<void>((done) => site.listen(0, '127.0.0.1', done))
  const home = `http://127.0.0.1:${(site.address() as { port: number }).port}/`
  const old = { price: w.price }
  return {
    ...w,
    ...{ room, mind },
    // Ktoś inny pisze na czacie.
    write: (nick: string, text: string, id = 50 + [...nick].reduce((n, c) => n + c.charCodeAt(0), 0)) =>
      room.say({ id, nick, platform: 'Twitch' }, text),
    // Łącze czatu pada.
    cut: () => Promise.all([...lines].map((ws) => ws.close())),
    ...{ asked, people, breakIt, state, home, windows, exchange: market },
    // Bitcoin zmienia cenę na giełdzie, więc widzi to i strona, i serwer.
    trade(to: number) {
      old.price('BTC', to)
      market.trade(to)
    },
    // Mija czas na stronie i na serwerze, a serwer co minutę robi swoje.
    async pass(page: Page, ms: number) {
      for (let left = ms; left > 0; left -= MINUTE) {
        await market.pass(page, Math.min(left, MINUTE))
        await w.arena.tick()
      }
    },
    close: () => new Promise((done) => (site.closeAllConnections(), site.close(done))),
  }
}

export const test = base.extend<{ stand: (start?: Start) => Promise<Stage> }>({
  stand: async ({ page }, use) => {
    const open: Stage[] = []
    await use(async (start) => {
      const made = await stage(page, start)
      open.push(made)
      return made
    })
    for (const one of open) await one.close()
  },
})
export { expect }
// Od okna logowania do gry na nowym rachunku.
export async function enter(page: Page, { home }: Stage, platform = 'Discord') {
  await page.goto(home + '#cfd-gra')
  await page.getByRole('dialog').getByRole('link', { name: platform }).click()
}
export async function start(page: Page, at: Stage) {
  await enter(page, at)
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gra CFD')
}
