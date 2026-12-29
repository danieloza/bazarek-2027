import { expect, type Page } from './base'

// Słowa i nicki z wymyślonego sezonu. Na stronie dla graczy nie ma prawa być żadnego z nich.
const invented =
  /\bdemo|symulac|pokazow|przykładow|w(y)?myśl|zmyśl|@streamer|w składach graczy|(Hossa|Wektor|Fala|Mika|Byk|Neon|Fin|Puls|Ryś|Akcja|Mewa|Kosmos)_\d/i

// Wszystko, co widać albo słychać na stronie: napisy i opisy dla czytników, także w zwiniętych częściach.
const words = (page: Page, besides: string) =>
  page.evaluate(
    (besides) =>
      [...document.body.querySelectorAll('*')]
        .filter((el) => !/^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName) && !(besides && el.closest(besides)))
        .flatMap((el) => [
          ...[...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent ?? ''),
          ...['aria-label', 'aria-valuetext', 'title', 'alt', 'placeholder'].map(
            (name) => el.getAttribute(name) ?? '',
          ),
        ]),
    besides,
  )

// Sezonu 2027 nie będzie, więc strona nie podaje terminów, nie obiecuje nagród ani niczego, co miało dopiero ruszyć.
const promised =
  /stycznia|30 grudnia|30\.12|1 000 zł|paczka edukacyjna|nagroda specjalna|organizator|przed startem|zapisy|ruszą|włączymy|weźmiemy|wyślemy|na razie/i

// Strona bez śladu wymyślonego sezonu, bez obietnic i bez liczb, których nie dało się policzyć. besides to część,
// która ma prawo o nim mówić, na przykład paragraf o trybie gościa.
export async function clean(page: Page, besides = '') {
  const seen = await words(page, besides)
  expect(seen.filter((text) => invented.test(text))).toEqual([])
  expect(seen.filter((text) => promised.test(text))).toEqual([])
  await expect(page.getByRole('timer')).toHaveCount(0)
  expect(
    await page.evaluate(() => document.body.innerHTML.match(/.{0,60}(NaN|Infinity|undefined).{0,60}/g)),
  ).toBeNull()
}
