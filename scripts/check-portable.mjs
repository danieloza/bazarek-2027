import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { existsSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const app = await chromium.launch({
  executablePath: existsSync(chrome) ? chrome : undefined,
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const ctx = await app.newContext({ offline: true, viewport: { width: 1366, height: 840 } })
  const p = await ctx.newPage()
  const errors = []
  p.setDefaultTimeout(7500)
  p.on('pageerror', (err) => errors.push(err.message))
  // Paski i kurs wybranego krypto pytają TradingView. To jedyne dozwolone połączenia, bez internetu zostają napisy.
  const quotes = 'https://s3.tradingview.com/external-embedding/embed-widget-'
  p.on('console', (m) => {
    if (m.type() === 'error' && !m.location().url.startsWith(quotes)) errors.push(m.text().slice(0, 200))
  })
  p.on('request', (req) => {
    if (req.url().startsWith('http') && !req.url().startsWith(quotes)) errors.push(req.url())
  })
  // Zapisy kończą się 31 grudnia 2026, więc sprawdzenie ma stałą datę.
  await p.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
  await p.goto(pathToFileURL('Bazarek-2027.html').href)
  await p.evaluate(() => document.fonts.ready)
  await p.waitForSelector('.scene[style*="opacity: 1"]')
  assert(await p.locator('.poster').evaluate((i) => i.naturalWidth > 1000))
  await p.locator('.hero-tools button').last().click()
  await p.screenshot({ path: 'Bazarek-2027.jpg', quality: 94 })
  const click = (name) => p.getByRole('dialog').getByRole('button', { name, exact: true }).click()
  await p.locator('.hero-caption .pill').click()
  const painted = (selector) =>
    p.waitForFunction((q) => {
      const images = [...document.querySelectorAll(q)]
      return images.length > 0 && images[0].complete && images[0].naturalWidth > 0
    }, selector)
  await painted('.stock-list .company-logo img')
  // Dwie spółki z GPW, puste pole i jedna ze świata.
  const pick = async (ticker) => {
    await p.getByRole('dialog').getByRole('textbox').fill(ticker)
    await p.locator(`.stock-list button:first-child:has(b:text-is("${ticker}"))`).click()
    await p.waitForSelector(`.globe-about:has-text("${ticker} ·")`)
  }
  await pick('CDR')
  await click('Dalej')
  await pick('XTB')
  await click('Dalej')
  await click('Zostaw puste')
  await pick('AAPL')
  await click('Dalej')
  // Ceny i obrazki dzikich kart są w pliku.
  await click('Karty TCG')
  await painted('.stock-list .company-logo img')
  assert.match(await p.locator('.stock-list .price').first().innerText(), /\d zł$/)
  await click('Krypto')
  await painted('.stock-list .company-logo img')
  await p.locator('.stock-list button').first().click()
  assert.equal(await p.locator('.preview-wild b').innerText(), 'Bitcoin (BTC)')
  await p.waitForSelector('.preview-wild:has-text("Nie udało się wczytać notowań TradingView")')
  await click('Dalej')
  await painted('.team-card[tabindex="0"] img')
  assert.equal(await p.locator('.team-card img').count(), 10)
  assert(await p.locator('.team-card img').evaluateAll((all) => all.every((i) => i.naturalWidth > 600)))
  await click('Mokry Suchar')
  await click('Dalej')
  await click('Kick')
  await click('Załóż konto')
  await p.getByRole('dialog').getByRole('checkbox').check()
  await click('Zatwierdź skład')
  await click('Wejdź do swojego panelu')
  // Panel gracza działa też z pliku, razem ze zdjęciem teamu i ikonami spółek.
  await p.waitForSelector('#panel h1:text-is("Gracz_Kick")')
  await painted('.me-art img')
  await painted('.me-slots .company-logo img')
  await p.reload()
  await p.waitForSelector('#panel h1:text-is("Gracz_Kick")')
  // Wyniki, podsumowanie roku i ranking są w podglądzie finału.
  await p.goto(pathToFileURL('Bazarek-2027.html').href + '?etap=final#panel')
  await painted('.me-squad .company-logo img')
  await p.locator('.me-share').click()
  await painted('.share-preview')
  await click('Wynik')
  await click('9:16')
  await p.waitForFunction(() => document.querySelector('.share-preview')?.naturalHeight === 1920)
  const download = p.waitForEvent('download')
  await click('Pobierz PNG')
  const file = await download
  assert.equal(file.suggestedFilename(), 'bazarek-2027-Gracz_Kick.png')
  assert.equal(await file.failure(), null)
  await p.keyboard.press('Escape')
  await p.locator('.me-year').click()
  await p.waitForSelector('dialog.year[open]')
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowRight')
  await painted('.year .share-preview')
  await p.keyboard.press('Escape')
  await p.locator('.me-title a').click()
  await p.waitForSelector('.graph:has-text("Gracz_Kick")')
  await p.reload()
  assert((await p.locator('.graph h3').innerText()).includes('Gracz_Kick'))
  // Zatwierdzony skład zostaje po odświeżeniu i nie ma drogi do edycji.
  await p.locator('.mast .extra').click()
  await p.waitForSelector('dialog[open] .lineup-head:has-text("Gracz_Kick")')
  assert.equal(await p.locator('dialog .builder').count(), 0)
  assert.equal(
    await p
      .getByRole('dialog')
      .getByRole('button', { name: /zmień|edytuj/i })
      .count(),
    0,
  )
  await p.getByRole('dialog').getByRole('link', { name: 'Zobacz ranking' }).click()
  // Gra CFD otwiera się z pliku, ale bez internetu nie zna kursów. Mówi o tym i nie daje handlować, a do giełdy
  // nic nie wychodzi. We wtorek po południu wszystkie rynki są otwarte, więc przycisku nie blokuje godzina.
  await p.clock.setFixedTime(new Date('2026-12-22T16:00:00+01:00'))
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.goto(pathToFileURL('Bazarek-2027.html').href + '#cfd')
  await p.waitForSelector('.cfd-headline')
  await p.locator('.cfd-real .pill').click()
  await p.locator('.desk-terms .desk-link').click()
  await p.locator('.desk-terms .pill').click()
  await p.waitForSelector('.desk-chart:has-text("Kopia bez internetu nie zna kursów")')
  assert(await p.locator('.desk-open').isDisabled())
  await p.waitForSelector('.desk-rank li.self:has-text("Gracz_Kick")')
  await p.locator('.desk-assets button', { hasText: 'Złoto' }).click()
  await p.waitForSelector('.desk-chart h2:text-is("Złoto")')
  assert(await p.locator('.desk-open').isDisabled())
  await p.goto(pathToFileURL('Bazarek-2027.html').href)
  await p.emulateMedia({ reducedMotion: null })
  await p.evaluate(() => window.scrollTo(0, 0))
  for (const [width, height] of [
    [320, 600],
    [375, 812],
    [430, 932],
    [744, 1133],
    [900, 820],
    [1024, 768],
    [1600, 900],
  ]) {
    await p.setViewportSize({ width, height })
    const spill = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (spill) errors.push(width + ' overflows by ' + spill)
  }
  assert.deepEqual(errors, [])
  console.log(
    'OK: offline WebGL, fonts, company icons, wild card prices and pictures, team photo, player panel, season story and PNG, CFD game, no remote requests except TradingView quotes, lineup locked after reload, 7 responsive widths.',
  )
} finally {
  await app.close()
}
