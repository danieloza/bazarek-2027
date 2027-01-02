import type { Page } from '@playwright/test'
import { title } from './cfd.base'
import { enter, expect, start, test, type Stage } from './serwer.strona'

const knob = (page: Page) => page.locator('.mast').getByRole('button', { name: /^Wiadomości/ })
const inbox = (page: Page) => page.locator('#skrzynka')
const rows = (page: Page) => inbox(page).getByRole('list', { name: 'Rozmowy' }).getByRole('listitem')
const talk = (page: Page) => rows(page).locator('[data-who]')
const log = (page: Page, nick: string) => inbox(page).getByRole('log', { name: 'Rozmowa: ' + nick })
const field = (page: Page) => inbox(page).getByRole('textbox', { name: 'Napisz prywatnie' })
const find = (page: Page) => inbox(page).getByRole('textbox', { name: 'Nick gracza' })
const own = { id: 1, nick: 'ada', platform: 'Discord' }
async function ready(page: Page, stand: () => Promise<Stage>) {
  const at = await stand()
  await start(page, at)
  const join = (nick: string, platform = 'Kick') => ({ id: at.player(nick, platform), nick, platform })
  return { at, bob: join('Bob'), eve: join('Ewa', 'Twitch') }
}
const lists = (at: Stage) => at.asked.filter((one) => one === 'GET /api/czat/listy').length

test('ikona w nagłówku gry liczy nowe wiadomości i prowadzi do skrzynki, a z niej wraca się do gry', async ({
  page,
  stand,
  isMobile,
}) => {
  const { at, bob, eve } = await ready(page, stand)
  await expect(knob(page)).toHaveAccessibleName('Wiadomości')
  at.room.write(bob, own, 'siema, grasz US100?')
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 1')
  await at.pass(page, 2000)
  at.room.write(eve, own, 'a złoto?')
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 2')
  // Ikona stoi przed językiem i kontem.
  const box = (await knob(page).boundingBox())!,
    login = (await page.locator('.mast .login').boundingBox())!
  expect(box.x + box.width).toBeLessThan(login.x)
  await knob(page).click()
  await expect(title(page)).toHaveText('Skrzynka')
  expect(page.url()).toBe(at.home + '#skrzynka')
  await expect(knob(page)).toHaveAttribute('aria-current', 'page')
  await expect(
    inbox(page).locator('.inbox-top').getByRole('img', { name: 'Nieprzeczytane: 2' }),
  ).toBeVisible()
  // Samo wejście niczego nie czyta. Najnowsza rozmowa stoi na górze.
  await expect(rows(page)).toHaveCount(2)
  await expect(rows(page).first()).toContainText('Ewa')
  expect(at.room.start(1).unread).toBe(2)
  await talk(page).last().click()
  await expect(log(page, 'Bob')).toContainText('siema, grasz US100?')
  await expect.poll(() => at.room.start(1).unread).toBe(1)
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 1')
  // Na telefonie rozmowa zakrywa listę i nie wysuwa sama klawiatury.
  if (isMobile) {
    await expect(rows(page)).toHaveCount(0)
    await expect(field(page)).not.toBeFocused()
  } else {
    await expect(talk(page).last()).toHaveAttribute('aria-current', 'true')
    await expect(field(page)).toBeFocused()
  }
  await field(page).fill('tak, od rana monkaS')
  await field(page).press('Enter')
  await expect(log(page, 'Bob').getByRole('listitem')).toHaveCount(2)
  expect(at.room.threads(bob.id).rozmowy).toMatchObject([{ who: { id: 1 }, unread: 1 }])
  // Odpowiedź przychodzi na żywo i od razu jest przeczytana.
  await at.pass(page, 2000)
  at.room.write(bob, own, 'to powodzenia')
  await expect(log(page, 'Bob').getByRole('listitem')).toHaveCount(3)
  await expect.poll(() => at.room.start(1).unread).toBe(1)
  if (isMobile) await inbox(page).getByRole('button', { name: 'Wszystkie rozmowy' }).click()
  await expect(rows(page).first()).toContainText('to powodzenia')
  await inbox(page).getByRole('button', { name: 'Wróć do gry' }).click()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 1')
})

test('nową rozmowę zaczyna się od nicka albo od gracza z rankingu', async ({ page, stand }) => {
  const { at, eve } = await ready(page, stand)
  await knob(page).click()
  await expect(inbox(page).getByRole('heading', { name: 'Cicho tu' })).toBeVisible()
  await expect(inbox(page).getByRole('list', { name: 'Gracze z rankingu' })).toHaveCount(0)
  await find(page).fill('nikt taki')
  await find(page).press('Enter')
  await field(page).fill('halo?')
  await field(page).press('Enter')
  await expect(inbox(page).getByRole('alert')).toHaveText('Nie ma gracza z takim nickiem.')
  // Druga ikona w nagłówku zamyka rozmowę i wraca do listy.
  await knob(page).click()
  await expect(inbox(page).getByRole('heading', { name: 'Cicho tu' })).toBeVisible()
  await find(page).fill('@ewa')
  await find(page).press('Enter')
  await at.pass(page, 2000)
  await field(page).fill('hej Ewa')
  await field(page).press('Enter')
  await expect(log(page, 'Ewa')).toContainText('hej Ewa')
  expect(at.room.threads(eve.id).rozmowy[0].last.text).toBe('hej Ewa')
})

test('zamknięta skrzynka mówi o tym i daje się otworzyć jednym kliknięciem', async ({ page, stand }) => {
  const { at, bob } = await ready(page, stand)
  await knob(page).click()
  await inbox(page).getByRole('button', { name: 'Ustawienia wiadomości' }).click()
  await inbox(page).getByRole('radio', { name: 'Nikt' }).check({ force: true })
  await expect.poll(() => at.room.start(1).kto).toBe('nikt')
  await inbox(page).getByRole('button', { name: 'Zamknij ustawienia' }).click()
  await expect(inbox(page)).toContainText('Nie przyjmujesz teraz wiadomości.')
  expect(at.room.write(bob, own, 'hej')).toEqual({ powod: 'mur' })
  await inbox(page).getByRole('button', { name: 'Przyjmuj znowu' }).click()
  await expect(inbox(page)).not.toContainText('Nie przyjmujesz teraz wiadomości.')
  await at.pass(page, 2000)
  at.room.write(bob, own, 'hej')
  await expect(rows(page)).toHaveCount(1)
})

test('wstecz w przeglądarce: z rozmowy na telefonie do listy, a z listy do gry', async ({
  page,
  stand,
  isMobile,
}) => {
  const { at, bob } = await ready(page, stand)
  at.room.write(bob, own, 'hej')
  await knob(page).click()
  await talk(page).click()
  await expect(log(page, 'Bob')).toBeVisible()
  if (isMobile) {
    await page.goBack()
    await expect(talk(page)).toBeFocused()
    await expect(log(page, 'Bob')).toHaveCount(0)
    // Przycisk w rozmowie robi to samo i nie zostawia śladu w historii.
    await talk(page).click()
    await inbox(page).getByRole('button', { name: 'Wszystkie rozmowy' }).click()
    await expect(rows(page)).toHaveCount(1)
    // Ikona w nagłówku też.
    await talk(page).click()
    await expect(log(page, 'Bob')).toBeVisible()
    await knob(page).click()
    await expect(rows(page)).toHaveCount(1)
  }
  await page.goBack()
  await expect(title(page)).toHaveText('Gra CFD')
  expect(page.url()).toBe(at.home + '#cfd-gra')
})

test('odświeżona skrzynka zostaje skrzynką, a poza grą ikona nie siada na czacie', async ({
  page,
  stand,
}) => {
  const { at, bob } = await ready(page, stand)
  await knob(page).click()
  await expect(title(page)).toHaveText('Skrzynka')
  expect(at.windows.size).toBe(1)
  await page.reload()
  await expect(title(page)).toHaveText('Skrzynka')
  await expect(page.getByRole('contentinfo')).toHaveCount(0)
  // Na stronie głównej nie ma łącza czatu, a znaczek bierze się z listy rozmów.
  at.room.write(bob, own, 'hej')
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 1')
  const before = lists(at)
  await page.goto(at.home + '#start')
  await expect(page.getByRole('contentinfo')).toBeVisible()
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 1')
  await expect.poll(() => at.windows.size).toBe(0)
  expect(lists(at)).toBeGreaterThan(before)
  await knob(page).click()
  await expect(title(page)).toHaveText('Skrzynka')
  await expect(rows(page)).toHaveCount(1)
})

test('skrzynkę ma tylko gracz, który przyjął warunki', async ({ page, stand }) => {
  const at = await stand()
  await page.goto(at.home + '#skrzynka')
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(knob(page)).toHaveCount(0)
  expect(lists(at)).toBe(0)
  await page.getByRole('dialog').getByRole('link', { name: 'Discord' }).click()
  await expect(title(page)).toHaveText('Warunki gry')
  await expect(knob(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(knob(page)).toBeVisible()
  // Po wylogowaniu adres skrzynki znowu prosi o konto, a po powrocie z platformy od razu ją otwiera.
  await page.context().clearCookies()
  await page.evaluate(() => localStorage.clear())
  await page.goto(at.home + '#start')
  await page.goto(at.home + '#skrzynka')
  await page.reload()
  await page.getByRole('dialog').getByRole('link', { name: 'Discord' }).click()
  await expect(title(page)).toHaveText('Skrzynka')
})

test('gdy serwer milczy, skrzynka mówi o tym, a potem sama się wypełnia', async ({ page, stand }) => {
  const { at, bob } = await ready(page, stand)
  at.room.write(bob, own, 'hej')
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 1')
  at.state.down = true
  await knob(page).click()
  await expect(inbox(page).getByRole('alert')).toHaveText(
    'Serwer nie odpowiada. Rozmowy pojawią się, gdy wróci.',
  )
  at.state.down = false
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(rows(page)).toHaveCount(1)
})

// Nagłówek ma teraz o jedną ikonę więcej, więc musi się zmieścić na każdej szerokości.
for (const lang of ['pl', 'en'])
  test(`nagłówek mieści się od telefonu po duży ekran, także z długim nickiem: ${lang}`, async ({
    page,
    stand,
    isMobile,
  }) => {
    test.skip(isMobile, 'Ten test sam zmienia szerokość okna.')
    const at = await stand()
    await enter(page, at, 'YouTube')
    await page.getByLabel('Twój nick w rankingu').fill('Długi_nick_gracza_24')
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
    await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
    await expect(title(page)).toHaveText('Gra CFD')
    if (lang === 'en')
      await page
        .locator('.mast')
        .getByRole('button', { name: /EN|English/ })
        .click()
    for (const place of ['#cfd-gra', '#skrzynka', '#ranking']) {
      await page.evaluate((hash) => void (location.hash = hash), place)
      await expect(page.locator('.mast .cfd-mail')).toBeVisible()
      for (const width of [
        ...[320, 344, 360, 375, 390, 412, 430, 481, 540, 600, 768, 900, 901, 940, 967, 1000, 1030, 1110],
        ...[1140, 1210, 1280, 1365, 1366, 1440, 1600, 1920],
      ]) {
        await page.setViewportSize({ width, height: 800 })
        const wrong = await page.evaluate(() => {
          const seen = [
            ...document.querySelectorAll('.mast .brand, .mast nav:not(.open) > a, .mast-actions > *'),
          ]
            .map((node) => ({ node, box: node.getBoundingClientRect() }))
            .filter(({ box }) => box.width > 0)
            .sort((a, b) => a.box.left - b.box.left)
          const name = (node: Element) => node.className || node.textContent
          return [
            ...seen
              .filter(({ box }) => box.left < 0 || box.right > innerWidth + 0.5)
              .map(({ node }) => 'poza oknem: ' + name(node)),
            ...seen
              .slice(1)
              .filter(({ box }, i) => box.left < seen[i].box.right - 0.5)
              .map(({ node }) => 'nachodzi: ' + name(node)),
          ]
        })
        expect(wrong, `${place}, ${width} px`).toEqual([])
      }
    }
  })

test.describe('odświeżenie gry', () => {
  test.use({ reducedMotion: 'no-preference' })
  type Shot = { word: number; soft: boolean; ready: boolean }
  // Zapisuje klatka po klatce, jak mocno widać nazwę gry na środku i czy gra wchodzi miękko.
  async function reload(page: Page, wait: number) {
    await page.route('**/api/cfd/stan*', async (route) => {
      await new Promise((done) => setTimeout(done, wait))
      await route.continue().catch(() => {})
    })
    await page.addInitScript(() => {
      const klatki: Shot[] = []
      Object.assign(window, { klatki })
      const look = () => {
        const word = document.querySelector('.desk-load h1'),
          desk = document.querySelector('.desk')
        klatki.push({
          word: word ? Number(getComputedStyle(word).opacity) : 0,
          soft: !!desk?.classList.contains('arriving'),
          ready: !!desk,
        })
        requestAnimationFrame(look)
      }
      requestAnimationFrame(look)
    })
    await page.reload()
    await expect(page.locator('.desk')).toBeVisible()
    await expect(page.locator('.desk')).not.toHaveClass(/arriving/)
    return page.evaluate(() => (window as unknown as { klatki: Shot[] }).klatki)
  }
  test('przy szybkim serwerze wielki napis nie miga, a gra wyłania się miękko', async ({ page, stand }) => {
    const at = await stand()
    await start(page, at)
    await expect(page.locator('.curtain')).toHaveCount(0, { timeout: 15_000 })
    const seen = await reload(page, 60)
    expect(Math.max(...seen.map(({ word }) => word))).toBeLessThan(0.35)
    expect(seen.find(({ ready }) => ready)?.soft).toBe(true)
  })
  test('przy wolnym serwerze napis wchodzi łagodnie i przelatuje do nagłówka gry', async ({
    page,
    stand,
  }) => {
    const at = await stand()
    await start(page, at)
    await expect(page.locator('.curtain')).toHaveCount(0, { timeout: 15_000 })
    await page.addInitScript(() => {
      const lot: string[] = []
      Object.assign(window, { lot })
      const go = Element.prototype.animate
      Element.prototype.animate = function (...how) {
        if (this.matches('.desk-top h1')) lot.push(JSON.stringify(how[0]))
        return go.apply(this, how)
      }
    })
    const seen = await reload(page, 1600)
    expect(Math.max(...seen.map(({ word }) => word))).toBeGreaterThan(0.9)
    const flight = await page.evaluate(() => (window as unknown as { lot: string[] }).lot)
    expect(flight).toHaveLength(1)
    expect(flight[0]).toContain('scale(')
    await expect(page.locator('.desk-top h1')).not.toHaveAttribute('data-flying')
  })
})
