import type { Page } from '@playwright/test'
import { title } from './cfd.base'
import { enter, expect, start, test } from './serwer.strona'

type Frame = { covered: boolean; opening: boolean; loading: boolean; window: boolean; title?: string }
const frames = (page: Page) => page.evaluate(() => (window as unknown as { klatki: Frame[] }).klatki)
const curtain = (page: Page) => page.locator('.curtain')
const word = (page: Page) => page.locator('.curtain b')
const gone = (page: Page) => expect(curtain(page)).toHaveCount(0, { timeout: 15_000 })

// Zapisuje każdą klatkę strony od samego początku, więc widać też mignięcie, którego oko nie złapie.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    const klatki: Frame[] = []
    Object.assign(window, { klatki })
    const look = () => {
      const columns = [...document.querySelectorAll('.curtain i')]
      if (document.body)
        klatki.push({
          covered:
            columns.length > 0 ||
            (!!document.documentElement.dataset.door &&
              getComputedStyle(document.documentElement, '::before').position === 'fixed'),
          opening: columns.some((i) => new DOMMatrix(getComputedStyle(i).transform).f < -1),
          loading: !!document.querySelector('.cfd-wait, .desk-load'),
          window: !!document.querySelector('dialog[open]'),
          title: document.querySelector('h1')?.textContent ?? undefined,
        })
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
})

// Od pierwszej klatki do końca opadania świec strona jest zakryta, a spod świec wychodzi już gotowy widok.
async function smooth(page: Page) {
  // Wolna przeglądarka zapisuje mało klatek, a pierwszą odkrytą dopiero po chwili.
  const bare = (seen: Frame[]) => seen.findIndex((frame) => !frame.covered)
  await expect.poll(async () => bare(await frames(page))).not.toBe(-1)
  const seen = await frames(page),
    end = bare(seen)
  expect(end).toBeGreaterThan(0)
  expect(seen.slice(0, end).filter((frame) => frame.opening && frame.loading)).toEqual([])
  expect(seen.slice(end).filter((frame) => frame.covered || frame.loading)).toEqual([])
  return seen.slice(end)
}

test('wyjście na platformę i powrót idą pod jedną zasłoną, a na końcu czeka gra', async ({ page, stand }) => {
  const at = await stand()
  await page.goto(at.home + '#cfd-gra')
  const link = page.getByRole('dialog').getByRole('link', { name: 'Twitch' })
  await link.waitFor()
  // Platforma odpowiada po chwili, więc widać zasłonę na wyjściu.
  await page.route('**/api/wejscie/**', async (route) => {
    await new Promise((done) => setTimeout(done, 500))
    await route.continue()
  })
  await link.click({ noWaitAfter: true })
  await expect(word(page)).toHaveText('Twitch')
  const tone = await curtain(page).evaluate((node) =>
    getComputedStyle(node).getPropertyValue('--tone').trim(),
  )
  await expect(word(page)).toHaveText('BobTV')
  expect(
    await curtain(page).evaluate((node) => getComputedStyle(node).getPropertyValue('--tone').trim()),
  ).toBe(tone)
  await gone(page)
  await expect(title(page)).toHaveText('Warunki gry')
  await smooth(page)
  expect(page.url()).toBe(at.home + '#cfd-gra')
  // Zasłona nie wraca przy zwykłym odświeżeniu.
  await page.reload()
  await expect(title(page)).toHaveText('Warunki gry')
  expect((await frames(page)).filter((frame) => frame.covered)).toEqual([])
})

test('logowanie przez X ma własny kolor zasłony i przycisk tej samej szerokości co reszta', async ({
  page,
  stand,
}) => {
  const at = await stand()
  await page.goto(at.home + '#cfd-gra')
  const links = page.getByRole('dialog').locator('.providers a')
  await expect(links).toHaveText(['Discord', 'Twitch', 'Kick', 'YouTube', 'X'])
  const tones = await links.evaluateAll((all) =>
    all.map((a) => getComputedStyle(a).getPropertyValue('--tone').trim()),
  )
  expect(new Set(tones).size).toBe(5)
  const boxes = await Promise.all((await links.all()).map((link) => link.boundingBox()))
  expect(new Set(boxes.map((box) => Math.round(box!.width))).size).toBe(1)
  // Znak X jest w kolorze tekstu, więc widać go i na jasnym, i na ciemnym tle.
  const x = links.last()
  expect(
    await x
      .locator('svg')
      .first()
      .evaluate((svg) => getComputedStyle(svg).fill),
  ).toBe(await x.evaluate((a) => getComputedStyle(a).color))
  await x.click()
  await expect(word(page)).toHaveText('ela_gra')
  expect(
    await curtain(page).evaluate((node) => getComputedStyle(node).getPropertyValue('--tone').trim()),
  ).toBe(tones[4])
  await gone(page)
  await expect(title(page)).toHaveText('Warunki gry')
  await smooth(page)
})

test('zasłona czeka, aż rachunek będzie gotowy', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await gone(page)
  await page.context().clearCookies()
  await page.route('**/api/cfd/stan*', async (route) => {
    await new Promise((done) => setTimeout(done, 1200))
    await route.continue().catch(() => {})
  })
  await page.reload()
  await page.getByRole('dialog').getByRole('link', { name: 'Discord' }).click()
  await expect(word(page)).toHaveText('ada')
  await gone(page)
  await expect(title(page)).toHaveText('Gra CFD')
  await smooth(page)
})

test('z YouTube zasłona odsłania wybór nicka, a potem prowadzi do gry', async ({ page, stand }) => {
  const at = await stand()
  await enter(page, at, 'YouTube')
  await expect(word(page)).toHaveText('Jeszcze nick')
  await gone(page)
  await smooth(page)
  const field = page.getByLabel('Twój nick w rankingu')
  await expect(field).toBeFocused()
  await expect(page.getByRole('heading', { name: 'Jeszcze nick' })).toHaveCSS('opacity', '1')
  await field.fill('Ewa z rynku')
  await field.press('Enter')
  await expect(word(page)).toHaveText('Ewa z rynku')
  await gone(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(title(page)).toHaveText('Warunki gry')
})

test('po nieudanym logowaniu spod zasłony wychodzi okno z powodem', async ({ page, stand }) => {
  const at = await stand()
  at.breakIt()
  await enter(page, at)
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Platforma nie odpowiedziała')
  await gone(page)
  const after = await smooth(page)
  expect(after.every((frame) => frame.window)).toBe(true)
})

test('gdy gra się nie wczyta, zasłona i tak opada', async ({ page, stand }) => {
  const at = await stand()
  await page.route(/\/assets\/Desk-.*\.js/, (route) => route.abort())
  await enter(page, at)
  // Zasłona z index.html żyje kilkadziesiąt milisekund, bo od razu przejmuje ją ta właściwa.
  await expect(curtain(page)).toHaveCount(1)
  await gone(page)
  await expect(page.locator('html')).not.toHaveAttribute('data-door')
  expect((await frames(page))[0].covered).toBe(true)
})

test('gdy serwer milczy, zasłona nie zostaje na zawsze', async ({ page, stand }) => {
  const at = await stand()
  await enter(page, at)
  await gone(page)
  await page.route('**/api/konto/', () => {})
  await page.goto(at.home + '?logowanie=ok&przez=kick#cfd-gra')
  await expect(page.locator('html')).toHaveAttribute('data-door', 'kick')
  await gone(page)
  await expect(page.locator('html')).not.toHaveAttribute('data-door')
})

test('kto wróci przyciskiem „wstecz” albo nie doczeka się platformy, widzi stronę', async ({
  page,
  stand,
}) => {
  const at = await stand()
  await page.goto(at.home + '#cfd-gra')
  const link = page.getByRole('dialog').getByRole('link', { name: 'Kick' })
  await link.waitFor()
  // Odpowiedź, po której przeglądarka zostaje na tej samej stronie.
  let asked = 0
  await page.route('**/api/wejscie/**', (route) => (asked++, route.fulfill({ status: 204 })))
  await link.click({ noWaitAfter: true })
  await expect(word(page)).toHaveText('Kick')
  // Przeglądarka oddaje stronę z pamięci dokładnie taką, jaką gracz zostawił, czyli z zasłoną.
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  await expect(curtain(page)).toHaveCount(0, { timeout: 500 })
  await link.click({ noWaitAfter: true })
  await expect(curtain(page)).toHaveCount(1)
  await expect.poll(() => asked).toBe(1)
  await page.clock.fastForward(15_000)
  await gone(page)
  await expect(link).toBeVisible()
})

test('przy ograniczonym ruchu nie ma zasłony', async ({ page, stand }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const at = await stand()
  await enter(page, at)
  await expect(title(page)).toHaveText('Warunki gry')
  expect((await frames(page)).filter((frame) => frame.covered)).toEqual([])
})

test('podłączanie platformy idzie pod tą samą zasłoną, a spod niej wychodzi wynik w panelu', async ({
  page,
  stand,
}) => {
  const at = await stand()
  await start(page, at)
  await gone(page)
  await page.goto(at.home + '#panel')
  const box = page.getByRole('region', { name: 'Połączone konta' })
  await box.getByRole('button', { name: 'Podłącz Twitch' }).click({ noWaitAfter: true })
  await expect(word(page)).toHaveText('Twitch')
  await expect(box.getByRole('status')).toContainText('także przez Twitcha', { timeout: 15_000 })
  await gone(page)
  await expect(box.getByRole('status')).toBeInViewport()
  await expect(page).toHaveURL(at.home + '#panel')
})
