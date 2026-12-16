import { expect, test, type Page } from './base'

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
