import { expect, type Page } from './base'

// Słowa i nicki z wymyślonego sezonu. Na stronie dla graczy nie ma prawa być żadnego z nich.
const invented =
  /\bdemo|symulac|pokazow|przykładow|w(y)?myśl|zmyśl|@streamer|w składach graczy|(Hossa|Wektor|Fala|Mika|Byk|Neon|Fin|Puls|Ryś|Akcja|Mewa|Kosmos)_\d/i

// Wszystko, co widać albo słychać na stronie: napisy i opisy dla czytników, także w zwiniętych częściach.
const words = (page: Page) =>
  page.evaluate(() =>
    [...document.body.querySelectorAll('*')]
      .filter((el) => !/^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName))
      .flatMap((el) => [
        ...[...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent ?? ''),
        ...['aria-label', 'aria-valuetext', 'title', 'alt', 'placeholder'].map(
          (name) => el.getAttribute(name) ?? '',
        ),
      ]),
  )

// Strona bez śladu wymyślonego sezonu i bez liczb, których nie dało się policzyć.
export async function clean(page: Page) {
  expect((await words(page)).filter((text) => invented.test(text))).toEqual([])
  expect(
    await page.evaluate(() => document.body.innerHTML.match(/.{0,60}(NaN|Infinity|undefined).{0,60}/g)),
  ).toBeNull()
}
