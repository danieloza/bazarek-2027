import { test as base, type Page } from '@playwright/test'

export { expect } from '@playwright/test'
export type { Locator, Page } from '@playwright/test'

// Strona z wymyślonym sezonem. Biorą ją testy, które potrzebują wielu graczy i wyników: test.use({ baseURL: pokaz }).
export const pokaz = process.env.POKAZ_URL

// WebKit z Playwright 1.66 na Windows potrafi na kilkanaście sekund przestać rysować stronę z WebGL.
// Stają wtedy przewijanie i klikanie, choć skrypty strony działają. Błąd jest w WebKicie, a nie u nas:
// https://github.com/microsoft/playwright/issues/43989 i https://github.com/WebKit/WebKit/pull/80415.
// Zmiana rozmiaru jednego piksela wznawia rysowanie. Do usunięcia, gdy wydany Playwright dostanie poprawkę.
function wakeFrames() {
  if (window !== top) return
  // Testy podmieniają zegar strony, więc strażnik trzyma oryginalne funkcje.
  const now = performance.now.bind(performance)
  const frame = requestAnimationFrame.bind(window)
  let last = now()
  let waiting = false
  let pixel: HTMLElement | undefined
  setInterval(() => {
    if (!waiting) {
      waiting = true
      last = now()
      frame(() => (waiting = false))
    } else if (now() - last > 700 && document.documentElement) {
      if (!pixel) {
        pixel = document.createElement('i')
        pixel.ariaHidden = 'true'
        pixel.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;pointer-events:none'
        document.documentElement.append(pixel)
      }
      pixel.style.width = pixel.style.width === '1px' ? '2px' : '1px'
    }
  }, 250)
}

// Podstawiony widżet kursu: ramka zna symbol, o który prosi strona, i od razu zgłasza, że narysowała cenę.
export async function fakeQuotes(page: Page, ready: () => Promise<unknown> = async () => {}) {
  await page.route(/\/embed-widget-(single-quote|symbol-info)\.js$/, async (route) => {
    await ready()
    await route.fulfill({
      contentType: 'text/javascript',
      body: `(() => {
        const script = document.currentScript
        const frame = document.createElement('iframe')
        frame.setAttribute('data-tv-symbol', JSON.parse(script.textContent).symbol)
        frame.srcdoc = '<p>Kurs</p><script>parent.postMessage({ name: "tv-widget-ready" }, "*")<\\/script>'
        // Prawdziwy skrypt też wpisuje ramce własną wysokość.
        script.parentElement.style.height = '101px'
        script.parentElement.append(frame)
      })()`,
    })
  })
}

export const test = base.extend<{ frames: void }>({
  frames: [
    async ({ context, browserName }, use) => {
      if (browserName === 'webkit') await context.addInitScript(wakeFrames)
      // Kurs w podglądzie dzikiej karty i w panelu notowań. Testy nie pytają o niego TradingView, chyba że same
      // go podstawią. Chrome tuż po przewinięciu strony potrafi też oddać klik ramce, która dopiero co tam była.
      await context.route(/\/embed-widget-(single-quote|symbol-info)\.js$/, (route) =>
        route.fulfill({ contentType: 'text/javascript', body: '' }),
      )
      await use()
    },
    { auto: true },
  ],
})
