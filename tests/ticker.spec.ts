import { expect, pokaz, test, type Page } from './base'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

async function checkTapes(page: Page, visible: boolean) {
  for (const market of ['gpw', 'world']) {
    const tape = page.locator('.market-tape--' + market)
    if (visible) {
      await expect(tape).toBeVisible()
      await expect(tape).toBeInViewport({ ratio: 0.95 })
    } else await expect(tape).toBeHidden()
  }
}

test('notowania pojawiają się przy rankingu i zostają do stopki', async ({ page, isMobile }) => {
  await page.goto('/')
  await expect(page.locator('.hero-caption .pill')).toBeVisible()
  await checkTapes(page, false)
  if (isMobile) await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.locator('.mast').getByRole('link', { name: 'Ranking' }).click()
  await expect(page.locator('.mast.dark')).toBeVisible()
  await checkTapes(page, true)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(page.locator('footer')).toBeInViewport()
  await checkTapes(page, true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('link', { name: 'Na górę' }).click()
  await expect(page.locator('.hero-caption .pill')).toBeInViewport()
  await checkTapes(page, false)
})

test('paski przekazują spółki i krypto do TradingView i dają się wstrzymać', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  let requests = 0
  await page.route('https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `(() => {
      const script = document.currentScript
      const config = JSON.parse(script.textContent)
      const frame = document.createElement('iframe')
      frame.dataset.logos = config.showSymbolLogo
      frame.dataset.symbols = config.symbols.map(({ proName }) => proName).join(',')
      frame.srcdoc = '<p>TradingView</p>'
      script.parentElement.appendChild(frame)
      })()`,
    }),
  )
  page.on('request', (request) => {
    if (request.url().endsWith('embed-widget-ticker-tape.js')) requests += 1
  })
  await page.goto('/')
  await expect(page.locator('.hero-caption .pill')).toBeVisible()
  expect(requests).toBe(0)
  await sectionAt(page, '#ranking', 90)
  await checkTapes(page, true)
  const gpw = page.locator('.market-tape--gpw iframe')
  const world = page.locator('.market-tape--world iframe')
  await expect(gpw).toHaveAttribute(
    'data-symbols',
    'GPW:PKO,GPW:11B,GPW:PKN,GPW:PEO,GPW:PZU,GPW:KGH,GPW:CDR,GPW:DNP,GPW:XTB',
  )
  await expect(world).toHaveAttribute(
    'data-symbols',
    'NASDAQ:NVDA,COINBASE:BTCUSD,COINBASE:ETHUSD,NASDAQ:AAPL,NASDAQ:MSFT,NASDAQ:GOOGL,NASDAQ:AMZN,NASDAQ:TSLA,EURONEXT:ASML,XETR:RHM,NYSE:TSM',
  )
  await expect(gpw).toHaveAttribute('data-logos', 'true')
  await expect(world).toHaveAttribute('data-logos', 'true')
  await expect(gpw).toHaveAttribute('title', /koniec sesji/)
  await expect(world).toHaveAttribute('title', /Akcje i krypto/)
  await page.getByRole('button', { name: 'Wstrzymaj paski notowań' }).click()
  await expect(gpw).toBeHidden()
  await expect(world).toBeHidden()
  await expect(page.getByRole('link', { name: '11B w TradingView' })).toBeVisible()
  await page.getByRole('button', { name: 'Wznów paski notowań' }).click()
  await expect(gpw).toBeVisible()
  await expect(world).toBeVisible()
})

test('paski otwierają się animacją i czekają z odsłonięciem na notowania', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  let release = () => {}
  const quotes = new Promise<void>((done) => (release = done))
  await page.route(
    'https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js',
    async (route) => {
      await quotes
      await route.fulfill({
        contentType: 'application/javascript',
        body: `(() => {
        const frame = document.createElement('iframe')
        frame.srcdoc = '<p>TradingView</p><script>parent.postMessage("gotowe", "*")</' + 'script>'
        document.currentScript.parentElement.appendChild(frame)
      })()`,
      })
    },
  )
  // Wstrzymany skrypt trzyma też zdarzenie load.
  await page.goto('/#ranking', { waitUntil: 'domcontentloaded' })
  const opening = page.locator('.tape-opening')
  await expect(opening).toHaveCount(2)
  const lime = (canvas: HTMLCanvasElement) => {
    if (!canvas.width) return 0
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    let count = 0
    for (let i = 0; i < data.length; i += 4)
      if (data[i + 3] > 200 && data[i] < 220 && data[i + 1] > 240 && data[i + 2] < 120) count++
    return count
  }
  for (const canvas of await page.locator('canvas.tape-session').all())
    await expect.poll(() => canvas.evaluate(lime)).toBeGreaterThan(300)
  // Wejście trwa około półtorej sekundy. Bez notowań świece zostają, a nie odsłaniają pustego paska.
  await page.waitForTimeout(2500)
  await expect(opening).toHaveCount(2)
  await expect(page.locator('.market-tape.revealing')).toHaveCount(0)
  release()
  await expect(opening).toHaveCount(0)
  await checkTapes(page, true)
  for (const market of ['gpw', 'world']) {
    await expect(page.locator(`.market-tape--${market} .market-tag`)).toHaveText(/^(GPW|Świat)$/)
    await expect(page.locator(`.market-tape--${market} .market-embed`)).toHaveCSS('opacity', '1')
  }
})

test('zablokowane notowania: linki do spółek wchodzą dopiero po animacji, a nie pod świecami', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route('https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js', (route) =>
    route.abort(),
  )
  await page.addInitScript(() => {
    const seen = window as unknown as { early?: boolean }
    const look = () => {
      for (const links of document.querySelectorAll('.opening:not(.revealing) .market-message-inline'))
        if (getComputedStyle(links).opacity !== '0') seen.early = true
      requestAnimationFrame(look)
    }
    look()
  })
  await page.goto('/#ranking')
  await expect(page.locator('.opening .market-message-inline')).toHaveCount(2)
  await expect(page.locator('.tape-opening')).toHaveCount(0)
  await expect(page.locator('.market-message-inline').first()).toHaveCSS('opacity', '1')
  await expect(page.getByRole('link', { name: 'PKO w TradingView' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { early?: boolean }).early)).toBeUndefined()
})

test('przy ograniczonym ruchu paski są od razu, bez animacji', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = window as unknown as { opened?: boolean }
    new MutationObserver(() => {
      if (document.querySelector('.tape-opening, .market-tape.opening')) seen.opened = true
    }).observe(document, { childList: true, subtree: true })
  })
  await page.goto('/#ranking')
  await checkTapes(page, true)
  expect(await page.evaluate(() => (window as unknown as { opened?: boolean }).opened)).toBeUndefined()
})

const sectionAt = (page: Page, section: string, top: number) =>
  page
    .locator(section)
    .evaluate((el, y) => window.scrollTo(0, scrollY + el.getBoundingClientRect().top - y), top)

test('paski startują przy rankingu, także przed rozpoczęciem sezonu', async ({ page }) => {
  for (const stage of ['przed', 'trwa']) {
    await page.goto('/?etap=' + stage)
    await expect(page.locator('.hero-caption .pill')).toBeVisible()
    await sectionAt(page, '#ranking', 250)
    await checkTapes(page, false)
    await sectionAt(page, '#ranking', 90)
    await checkTapes(page, true)
    await page.locator('#zasady').evaluate((el) => el.scrollIntoView())
    await checkTapes(page, true)
    await page.reload()
    await checkTapes(page, true)
  }
})

test('błąd widżetu pokazuje linki do spółek', async ({ page }) => {
  await page.route('https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js', (route) =>
    route.abort(),
  )
  await page.goto('/')
  await expect(page.locator('.hero-caption .pill')).toBeVisible()
  await sectionAt(page, '#ranking', 90)
  await checkTapes(page, true)
  for (const ticker of ['PKO', '11B', 'NVDA']) {
    await expect(page.getByRole('link', { name: ticker + ' w TradingView' })).toBeVisible()
  }
  await expect(page.getByRole('link', { name: 'ETHUSD w TradingView' })).toBeVisible()
})

test('paski nie zasłaniają nagłówka, tytułu ani końca stopki', async ({ page, isMobile }) => {
  await page.goto('/')
  await expect(page.locator('.hero-caption .pill')).toBeVisible()
  const edge = async (selector: string) => {
    const box = (await page.locator(selector).boundingBox())!
    return { top: box.y, bottom: box.y + box.height }
  }
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  if (isMobile) await menu.click()
  await page.locator('.mast').getByRole('link', { name: 'Ranking' }).click()
  await checkTapes(page, true)
  await expect.poll(async () => (await edge('.market-tape--gpw')).top - (await edge('.mast')).bottom).toBe(0)
  const tape = await edge('.market-tape--gpw')
  // Sekcje nad rankingiem mają ułamkowe wysokości, więc liczy się cały piksel.
  expect(Math.round((await edge('#ranking')).top)).toBeGreaterThanOrEqual(tape.bottom)
  if (isMobile) {
    await menu.click()
    expect((await edge('.mast nav')).top).toBeGreaterThan(tape.bottom)
    await menu.click()
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(page.locator('footer')).toBeInViewport()
  expect((await edge('footer .wrap:last-child')).bottom).toBeLessThan((await edge('.market-tape--world')).top)
})
