import { readFile } from 'node:fs/promises'
import { expect, pokaz, test, type Page } from './base'
import { cash, percent, type Entry } from '../src/model'
import { rankPlayers } from '../src/rank'
import { simulate } from '../src/simulation'
import { EMAIL } from '../src/streamers'
import { button } from './kreator'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

const entry: Entry = {
  picks: [
    { symbol: 'CDR', name: 'CD Projekt RED', country: 'PL', market: 'GPW' },
    { symbol: 'XTB', name: 'XTB', country: 'PL', market: 'GPW' },
    { symbol: 'NVDA', name: 'NVIDIA', country: 'US', market: 'Nasdaq' },
    { symbol: 'AAPL', name: 'Apple', country: 'US', market: 'Nasdaq' },
  ],
  nick: 'Gracz_Discord',
  team: 'Karol Kowalczyk',
  wild: 'Bitcoin (BTC)',
  wildId: 'crypto:BTC',
  category: 'Krypto',
  reason: '',
  provider: 'Discord',
  accepted: true,
  lockedAt: '2026-12-14T08:00:00.000Z',
}
const open = (page: Page) => page.locator('#panel').getByRole('button', { name: 'Udostępnij kartę' })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Udostępnij kartę' })
const preview = (page: Page) => dialog(page).locator('img.share-preview')

async function enter(page: Page, saved: Entry | null, streamer = '') {
  await page.addInitScript(
    ({ saved, streamer }) => {
      const set = (key: string, value: unknown) =>
        localStorage.setItem('bazarek.2027.' + key, JSON.stringify(value))
      set('provider', streamer ? 'E-mail' : 'Discord')
      if (streamer) set('streamer', streamer)
      if (saved) set('entry', saved)
    },
    { saved, streamer },
  )
  await page.goto('/?etap=final#panel')
  await expect(page.locator('#panel .me-card')).toBeVisible()
}

// Rejestrujemy rzeczywiste napisy i granice liter, bez OCR i bez zmiany rysunku.
type Caption = { text: string; left: number; right: number; font: string }
declare global {
  interface Window {
    captions: Caption[]
  }
}
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
  await page.addInitScript(() => {
    window.captions = []
    const proto = CanvasRenderingContext2D.prototype
    const original = proto.fillText
    proto.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.width === 1080) {
        const m = this.measureText(text)
        const scale = Math.min(1, (maxWidth ?? Infinity) / m.width)
        const transform = this.getTransform()
        const edge = (offset: number) => transform.transformPoint({ x: x + scale * offset, y }).x
        window.captions.push({
          text: String(text),
          left: edge(-m.actualBoundingBoxLeft),
          right: edge(m.actualBoundingBoxRight),
          font: this.font,
        })
      }
      if (maxWidth === undefined) original.call(this, text, x, y)
      else original.call(this, text, x, y, maxWidth)
    }
  })
})

async function render(page: Page, choice?: string) {
  const image = preview(page)
  const old = choice && (await image.getAttribute('src'))
  await page.evaluate(() => (window.captions = []))
  await (choice ? button(page, choice) : open(page)).click()
  await expect(image).toHaveAttribute('src', /^blob:/)
  if (old) await expect(image).not.toHaveAttribute('src', old)
  await image.evaluate((img: HTMLImageElement) => img.decode())
  await expect(button(page, 'Pobierz PNG')).toBeEnabled()
  return page.evaluate(() => window.captions.map((line) => line.text).join(' '))
}

async function download(page: Page, height: number) {
  const event = page.waitForEvent('download')
  await button(page, 'Pobierz PNG').click()
  const file = await event
  const png = await readFile(await file.path())
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, height])
  return { name: file.suggestedFilename(), png }
}

test('pobrany PNG zawiera zdjęcie i cztery loga w obu proporcjach', async ({ page }) => {
  await enter(page, entry)
  const lineup = await render(page)
  const supportsPng = await page.evaluate(
    () =>
      typeof ClipboardItem !== 'undefined' &&
      typeof navigator.clipboard?.write === 'function' &&
      (!ClipboardItem.supports || ClipboardItem.supports('image/png')),
  )
  await expect(button(page, 'Kopiuj obraz')).toHaveCount(supportsPng ? 1 : 0)
  expect(lineup).toMatch(/bitcoin|btc/i)
  expect(lineup).not.toMatch(/%|symulacja/i)
  expect(lineup).toMatch(/powered by.*DANIELOZA/s)
  for (const height of [1350, 1920]) {
    if (height === 1920) await render(page, '9:16')
    const { name, png } = await download(page, height)
    expect(name).toMatch(/^bazarek-2027-gracz_discord\.png$/i)
    // Odczytujemy pobrany plik, a nie sam podgląd ani układ DOM.
    const colors = await page.evaluate(async (data) => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + data
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      const h = (canvas.height = img.naturalHeight)
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(img, 0, 0)
      const count = (x: number, y: number, w: number, h: number) =>
        new Set(new Uint32Array(ctx.getImageData(x, y, w, h).data.buffer)).size
      return {
        photo: count(530, h - 960, 480, 490),
        logos: [180, 420, 660, 900].map((x) => count(x - 36, h - 318 - 36, 72, 72)),
      }
    }, png.toString('base64'))
    expect(colors.photo).toBeGreaterThan(1000)
    colors.logos.forEach((value, i) => expect(value, entry.picks[i].symbol).toBeGreaterThan(8))
  }
  await render(page, '4:5')
  await expect(preview(page)).toHaveJSProperty('naturalHeight', 1350)
  await button(page, 'Zamknij').click()
  await expect(dialog(page)).toBeHidden()
})

for (const streamer of [false, true]) {
  test(
    'przed zatwierdzeniem nie można udostępnić karty – ' + (streamer ? 'streamer' : 'gracz'),
    async ({ page }) => {
      await enter(page, null, streamer ? 'Nitro' : '')
      if (streamer) await expect(page.locator('#panel .captain-score')).toBeVisible()
      await expect(open(page)).toHaveCount(0)
    },
  )

  test(
    'Wynik pokazuje miesiąc, miejsce i wynik narastający – ' + (streamer ? 'streamer' : 'gracz'),
    async ({ page }) => {
      const saved = streamer ? { ...entry, nick: entry.team, provider: EMAIL, streamer: true } : entry
      await enter(page, saved, streamer ? saved.team : '')
      const month = 5
      await page.locator('#panel').getByRole('slider', { name: 'Miesiąc sezonu' }).fill(String(month))
      const players = simulate(saved)
      const row = rankPlayers(players, false, month).find((r) => r.player.self)!
      await render(page)
      const result = await render(page, 'Wynik')
      expect(result).toMatch(/symulacja/i)
      expect(result).toMatch(/maj 2027/i)
      expect(result).toContain(percent(row.player.series[month]))
      expect(result.split('Miejsce #')[1]?.split(' ')[0]).toBe(String(row.rank))
      for (const stock of entry.picks) expect(result).toContain(stock.symbol)
      expect(result).not.toMatch(/@|e-mail/i)
      expect(await render(page, 'Skład')).not.toMatch(/%|symulacja/i)
    },
  )
}

test('długi nick i team w całości, puste pola bez dzikiej karty, bezpieczna nazwa pliku', async ({
  page,
}) => {
  const nick = 'WWWWWWWWWWW/Żółw?*WWW:WWWWWWWWWW'
  await enter(page, {
    ...entry,
    nick,
    picks: [cash(true), cash(true), cash(false), cash(false)],
    wild: '',
    wildId: '',
  })
  const lineup = await render(page)
  expect(lineup.match(/puste/gi)).toHaveLength(4)
  expect(lineup).toContain('Bez dzikiej karty')
  expect(lineup).not.toMatch(/undefined|null|NaN|bitcoin|btc/i)
  const { name } = await download(page, 1350)
  expect(name).toMatch(/^bazarek-2027-[a-z0-9_-]+\.png$/i)
  const captions = await page.evaluate(() => window.captions)
  for (const name of [nick, entry.team]) {
    const line = captions.find((line) => line.text.toUpperCase().includes(name.toUpperCase()))
    expect(line, name).toBeDefined()
    expect(line!.left).toBeGreaterThanOrEqual(0)
    expect(line!.right).toBeLessThanOrEqual(1080)
  }
  expect(captions.some(({ font }) => /Anton/i.test(font))).toBe(true)
  expect(await render(page, 'Wynik')).toContain('0,00%')
})

test('przy braku obsługi plików i schowka zostaje pobieranie', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      share: { value: async () => {} },
      canShare: { value: () => false },
      clipboard: { value: undefined },
    })
  })
  await enter(page, entry)
  await render(page)
  await expect(button(page, 'Udostępnij')).toHaveCount(0)
  await expect(button(page, 'Kopiuj obraz')).toHaveCount(0)
})

test('udostępnia gotowy PNG przy kliknięciu, obsługuje anulowanie i kopiuje ten sam obraz', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => {
    // WebKit na Windows ma metodę write, ale nie deklaruje obsługi PNG.
    Object.defineProperty(ClipboardItem, 'supports', { value: (type: string) => type === 'image/png' })
    let clicking = false
    window.addEventListener('click', () => (clicking = true), true)
    window.addEventListener('click', () => (clicking = false))
    Object.defineProperties(navigator, {
      canShare: { value: (data: ShareData) => data.files?.[0]?.type === 'image/png' },
      share: {
        value: async (data: ShareData) => {
          const file = data.files![0]
          document.body.dataset.shared = JSON.stringify([clicking, file.name, file.type, file.size])
          throw new DOMException('Anulowano', 'AbortError')
        },
      },
      clipboard: {
        value: {
          write: async ([item]: ClipboardItem[]) => {
            const blob = await item.getType('image/png')
            document.body.dataset.copied = String(blob.size)
          },
        },
      },
    })
  })
  await enter(page, entry)
  await render(page)
  const { name, png } = await download(page, 1350)
  await button(page, 'Udostępnij').click()
  await expect(page.locator('body')).toHaveAttribute(
    'data-shared',
    JSON.stringify([true, name, 'image/png', png.length]),
  )
  await expect(dialog(page).getByRole('alert')).toHaveCount(0)
  await expect(dialog(page)).not.toContainText(/błąd|nie udało|anulowano/i)
  await button(page, 'Kopiuj obraz').click()
  await expect(page.locator('body')).toHaveAttribute('data-copied', String(png.length))
  expect(errors).toEqual([])
})

test('post na X dostaje tekst, a karta czeka w schowku', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(ClipboardItem, 'supports', { value: () => true })
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        write: async (items: ClipboardItem[]) => void (document.body.dataset.copied = items[0].types[0]),
      },
    })
  })
  await enter(page, entry)
  await render(page)
  await button(page, 'X').click()
  await expect(page.locator('body')).toHaveAttribute('data-copied', 'image/png')
  const step = dialog(page).locator('.share-step')
  await expect(step).toContainText('Karta jest w schowku.')
  const link = step.getByRole('link', { name: 'Otwórz X' })
  await expect(link).toBeInViewport()
  const url = new URL((await link.getAttribute('href'))!)
  expect(url.origin + url.pathname).toBe('https://x.com/intent/tweet')
  expect(url.searchParams.get('text')).toBe(
    'Mój skład na Bazarek 2027: CDR, XTB, NVDA, AAPL. Gram dla: Karol Kowalczyk.',
  )
  // Tekst idzie ze zwykłymi spacjami, a nie z plusami.
  expect(url.search).not.toContain('+')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', /noopener/)
  // Zmiana proporcji to inny obraz, więc stara instrukcja znika.
  await button(page, '9:16').click()
  await expect(step).toHaveCount(0)
  expect(await dialog(page).evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true)
})

test('YouTube dostaje plik, tak samo każdy portal bez dostępu do schowka', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        write: async () => {
          throw new DOMException('Brak zgody', 'NotAllowedError')
        },
      },
    })
  })
  await enter(page, entry)
  await render(page)
  for (const [name, address] of [
    ['YouTube', 'https://www.youtube.com/'],
    ['Facebook', 'https://www.facebook.com/'],
    ['Discord', 'https://discord.com/channels/@me'],
  ]) {
    const event = page.waitForEvent('download')
    await button(page, name).click()
    expect((await event).suggestedFilename()).toBe('bazarek-2027-Gracz_Discord.png')
    await expect(dialog(page).locator('.share-step')).toContainText('Karta jest w pobranych.')
    await expect(dialog(page).getByRole('link', { name: 'Otwórz ' + name })).toHaveAttribute('href', address)
  }
})
