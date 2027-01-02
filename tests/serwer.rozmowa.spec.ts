import type { Page } from '@playwright/test'
import { ticket } from './cfd.base'
import { enter, expect, start, test } from './serwer.strona'

const phone = (page: Page) => page.viewportSize()!.width < 1140
const knob = (page: Page) => page.locator('.desk-top').getByRole('button', { name: /^Czat/ })
const chat = (page: Page) => page.getByRole('complementary', { name: 'Stream Chat' })
const log = (page: Page) => chat(page).getByRole('log')
const lines = (page: Page) => log(page).getByRole('listitem')
const field = (page: Page) => chat(page).getByRole('textbox', { name: 'Napisz na czacie' })
const open = async (page: Page) => {
  await knob(page).click()
  await expect(chat(page)).toBeVisible()
}
const boxOf = async (page: Page, css: string) => (await page.locator(css).boundingBox())!

test('czat staje w miejscu prawej kolumny, wykres nie drgnie, a drugie kliknięcie oddaje kafelki', async ({
  page,
  stand,
}) => {
  test.skip(phone(page), 'na telefonie czat wysuwa się z dołu')
  const at = await stand()
  await start(page, at)
  await expect(chat(page)).toHaveCount(0)
  const [chart, side] = [await boxOf(page, '.desk-chart'), await boxOf(page, '.desk-side')]
  await open(page)
  await expect(knob(page)).toHaveAttribute('aria-expanded', 'true')
  const room = await boxOf(page, '.desk-chat')
  for (const key of ['x', 'y', 'width', 'height'] as const)
    expect(Math.abs(room[key] - side[key]), key).toBeLessThan(1.5)
  expect(await boxOf(page, '.desk-chart')).toEqual(chart)
  // Schowanych kafelków nie da się kliknąć ani wybrać klawiaturą, a kupić można z wykresu.
  await expect(page.locator('.desk-side')).toHaveAttribute('inert')
  await expect(page.locator('.desk-order')).toBeHidden()
  await expect(page.locator('.desk-quick')).toBeVisible()
  await expect(field(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(chat(page)).toHaveCount(0)
  await expect(knob(page)).toBeFocused()
  await expect(ticket(page)).toBeVisible()
  await expect(page.locator('.desk-side')).not.toHaveAttribute('inert')
})

test('analiza staje na miejscu czatu, a po jej zamknięciu czat wraca', async ({ page, stand }) => {
  test.skip(phone(page), 'na telefonie czat zasłania wykres razem z przyciskiem')
  const at = await stand()
  await start(page, at)
  await open(page)
  const room = await boxOf(page, '.desk-chat')
  const insight = page.getByRole('complementary', { name: 'Analiza AI' })
  await page.locator('.desk-ai').click()
  await expect(insight).toBeVisible()
  await expect(chat(page)).toHaveCount(0)
  await expect(knob(page)).toHaveAttribute('aria-expanded', 'false')
  expect(await boxOf(page, '.insight')).toEqual(room)
  await page.keyboard.press('Escape')
  await expect(insight).toHaveCount(0)
  await expect(chat(page)).toBeVisible()
  // Przycisk czatu działa też wtedy, gdy na jego miejscu stoi analiza.
  await page.locator('.desk-ai').click()
  await expect(insight).toBeVisible()
  await knob(page).click()
  await expect(insight).toHaveCount(0)
  await expect(chat(page)).toBeVisible()
})

test('bez prawej kolumny czat dostaje własne miejsce obok wykresu', async ({ page, stand }) => {
  test.skip(phone(page), 'układy są tylko na komputerze')
  const at = await stand()
  await start(page, at)
  await page.getByRole('button', { name: 'Powiększ wykres' }).click()
  const before = await boxOf(page, '.desk-chart')
  await open(page)
  await expect
    .poll(async () => {
      const [chart, room] = [await boxOf(page, '.desk-chart'), await boxOf(page, '.desk-chat')]
      return Math.round(room.x - chart.x - chart.width)
    })
    .toBeGreaterThan(3)
  const room = await boxOf(page, '.desk-chat')
  expect(Math.abs(room.x + room.width - before.x - before.width)).toBeLessThan(1.5)
  await knob(page).click()
  await expect.poll(async () => (await boxOf(page, '.desk-chart')).width).toBeCloseTo(before.width, 0)
})

test('w każdym układzie i oknie czat stoi po prawej, a górny pasek się mieści', async ({ page, stand }) => {
  test.skip(phone(page), 'układy są tylko na komputerze')
  const at = await stand()
  await start(page, at)
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  for (const width of [1140, 1366]) {
    await page.setViewportSize({ width, height: 768 })
    await expect.poll(fits).toBeLessThanOrEqual(0)
  }
  await open(page)
  for (const plan of ['Pionowy', 'Poziomy', 'Domyślny']) {
    await page.getByRole('button', { name: 'Układ strony' }).click()
    await page.getByRole('dialog', { name: 'Układ strony' }).getByRole('button', { name: plan }).click()
    const [floor, room, chart] = [
      await boxOf(page, '.desk-floor'),
      await boxOf(page, '.desk-chat'),
      await boxOf(page, '.desk-chart'),
    ]
    expect(Math.abs(room.height - floor.height), plan).toBeLessThan(1.5)
    expect(Math.abs(room.x + room.width - floor.x - floor.width), plan).toBeLessThan(1.5)
    expect(room.width, plan).toBeLessThan(300)
    expect(chart.x + chart.width, plan).toBeLessThan(room.x)
    // Kafelki pod wykresem też nie wchodzą pod czat.
    const low = await boxOf(page, '.desk-low')
    expect(low.x + low.width, plan).toBeLessThan(room.x)
    expect(await fits(), plan).toBeLessThanOrEqual(0)
  }
})

test('na telefonie czat wysuwa się z dołu i chowa po stuknięciu obok', async ({ page, stand }) => {
  test.skip(!phone(page), 'na komputerze czat stoi w kolumnie')
  const at = await stand()
  await start(page, at)
  await open(page)
  const { width, height } = page.viewportSize()!
  const room = await boxOf(page, '.desk-chat')
  expect(Math.round(room.width)).toBe(width)
  expect(Math.round(room.y + room.height)).toBe(height)
  expect(room.y).toBeGreaterThan(height * 0.12)
  // Klawiatura nie wyskakuje sama, a pole ma pismo, przy którym iPhone nie powiększa strony.
  await expect(field(page)).not.toBeFocused()
  expect(
    await field(page).evaluate((node) => parseFloat(getComputedStyle(node).fontSize)),
  ).toBeGreaterThanOrEqual(16)
  await page.mouse.click(width / 2, 100)
  await expect(chat(page)).toHaveCount(0)
})

test('gracz pisze, a wpisy innych pojawiają się same', async ({ page, stand }) => {
  const at = await stand()
  at.write('Rywal', 'kto gra dziś na złocie?', 2)
  await start(page, at)
  await open(page)
  await expect(lines(page)).toHaveCount(1)
  await expect(lines(page)).toContainText('Rywal')
  await expect(lines(page).locator('.desk-from')).toHaveAttribute('title', 'Twitch')
  await expect(chat(page)).toContainText('1 osoba')
  await field(page).fill('ja, long x20 🚀')
  await field(page).press('Enter')
  await expect(lines(page)).toHaveCount(2)
  await expect(lines(page).last()).toContainText('ada')
  await expect(lines(page).last()).toContainText('ja, long x20 🚀')
  await expect(field(page)).toHaveValue('')
  expect(at.room.start().posts.at(-1)).toMatchObject({ who: 1, nick: 'ada', text: 'ja, long x20 🚀' })
  at.write('Druga', '@ada odważnie', 3)
  await expect(lines(page)).toHaveCount(3)
  // Wpis z moim nickiem się wyróżnia.
  await expect(lines(page).last()).toHaveAttribute('data-hit')
  const colors = await lines(page)
    .locator('.chat-nick')
    .evaluateAll((all) => all.map((one) => getComputedStyle(one).color))
  expect(new Set(colors).size).toBe(3)
  // Wpis to zwykły tekst, a nie kawałek strony.
  at.write('Zły', '<img src=x onerror=alert(1)><b>hej</b>')
  await expect(lines(page).last()).toContainText('<b>hej</b>')
  await expect(log(page).locator('img, li b b')).toHaveCount(0)
})

test('tryb wolny odlicza, a odrzucony wpis zostaje w polu z powodem', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await open(page)
  const send = chat(page).getByRole('button', { name: /^Wyślij/ })
  await expect(send).toBeDisabled()
  await field(page).fill('pierwszy')
  await send.click()
  await expect(lines(page)).toHaveCount(1)
  await field(page).fill('drugi')
  await expect(send).toHaveAccessibleName('Wyślij na czat, za 3 s')
  await field(page).press('Enter')
  await expect(field(page)).toHaveValue('drugi')
  await at.pass(page, 4000)
  await expect(send).toHaveAccessibleName('Wyślij na czat')
  await field(page).fill('wejdź na zysk.com')
  await send.click()
  await expect(chat(page).getByRole('alert')).toHaveText('Linków tu nie wysyłamy.')
  await expect(field(page)).toHaveValue('wejdź na zysk.com')
  await expect(lines(page)).toHaveCount(1)
  // Poprawiony wpis przechodzi, a powód znika.
  await field(page).fill('bez linka')
  await expect(chat(page).getByRole('alert')).toHaveCount(0)
  await send.click()
  await expect(lines(page)).toHaveCount(2)
  at.state.down = true
  await at.pass(page, 4000)
  await field(page).fill('halo?')
  await send.click()
  await expect(chat(page).getByRole('alert')).toHaveText('Serwer nie odpowiada. Tekst czeka w polu.')
  await expect(field(page)).toHaveValue('halo?')
})

test('przycisk liczy nowe wpisy, gdy czat jest schowany', async ({ page, stand }) => {
  const at = await stand()
  at.write('Rywal', 'stary wpis')
  await start(page, at)
  await expect(knob(page)).toHaveAccessibleName('Czat')
  at.write('Rywalka', 'nowy')
  at.write('Trzeci', 'jeszcze nowszy')
  await expect(knob(page)).toHaveAccessibleName('Czat, nowe wpisy: 2')
  await open(page)
  await expect(lines(page)).toHaveCount(3)
  await knob(page).click()
  await expect(knob(page)).toHaveAccessibleName('Czat')
  await page.reload()
  await expect(knob(page)).toHaveAccessibleName('Czat')
})

test('przewinięcie w górę zatrzymuje czat, a przycisk wraca na dół', async ({ page, stand }) => {
  const at = await stand()
  for (let i = 0; i < 50; i++) at.write('Gracz ' + i, 'wpis numer ' + i, 100 + i)
  await start(page, at)
  await open(page)
  await expect(lines(page).last()).toBeInViewport()
  await log(page).evaluate((node) => node.scrollTo({ top: 0, behavior: 'instant' }))
  const back = chat(page).getByRole('button', { name: /^Najnowsze/ })
  await expect(back).toBeVisible()
  at.write('Spóźniony', 'ostatni wpis')
  await expect(back).toHaveAccessibleName('Najnowsze wpisy, nowe: 1')
  await expect(lines(page).last()).not.toBeInViewport()
  await back.click()
  await expect(lines(page).last()).toBeInViewport()
  await expect(back).toHaveCount(0)
})

test('po kliknięciu nicka można odpowiedzieć i zgłosić wpis, a moderator go chowa', async ({
  page,
  stand,
}) => {
  const at = await stand()
  at.write('Rywal', 'brzydki wpis')
  await start(page, at)
  await open(page)
  const menu = page.getByRole('dialog', { name: 'Wpis: Rywal' })
  const nick = lines(page).getByRole('button', { name: 'Rywal' })
  await nick.click()
  await expect(menu.getByRole('button')).toHaveText([
    ...['Odpowiedz', 'Napisz prywatnie', 'Podgląd gracza', 'Zgłoś wpis'],
  ])
  await menu.getByRole('button', { name: 'Odpowiedz' }).click()
  await expect(chat(page).locator('.chat-goal')).toContainText('@Rywalbrzydki wpis')
  await expect(field(page)).toBeFocused()
  await chat(page).getByRole('button', { name: 'Nie odpowiadaj' }).click()
  await expect(chat(page).locator('.chat-goal')).toHaveCount(0)
  await nick.click()
  await menu.getByRole('button', { name: 'Zgłoś wpis' }).click()
  await page
    .getByRole('dialog', { name: 'Powód zgłoszenia' })
    .getByRole('button', { name: 'Coś innego' })
    .click()
  await expect(chat(page).getByRole('status')).toHaveText('Zgłoszone. Zdecyduje organizator.')
  expect(at.room.look().wpisy[0].zgloszenia).toBe(1)
  at.room.trust(1, 1)
  await page.reload()
  // Na komputerze czat wraca otwarty, a na telefonie zawsze jest zamknięty.
  if (phone(page)) await open(page)
  await nick.click()
  await expect(menu.getByRole('button')).toHaveText([
    ...['1 min', '10 min', '1 h', '24 h', '7 dni'],
    ...['Odpowiedz', 'Napisz prywatnie', 'Podgląd gracza', 'Zgłoś wpis', 'Ukryj wpis', 'Przypnij', 'Zbanuj'],
  ])
  await menu.getByRole('button', { name: 'Ukryj wpis' }).click()
  await expect(lines(page)).toHaveCount(0)
})

test('wpis ma godzinę, znak platformy i nick z dwukropkiem, a kreska oddziela to, co nowe', async ({
  page,
  stand,
}) => {
  const at = await stand()
  at.write('Rywal', 'stary wpis')
  await start(page, at)
  await open(page)
  const line = lines(page).first()
  await expect(line.locator('time')).toHaveText(/^\d{2}:\d{2}$/)
  // Kolejność jak na Twitchu: godzina, znaczki, nick, treść.
  expect(
    await line.evaluate((node) =>
      [...node.querySelectorAll('time, .desk-from, .chat-words')].map(
        (one) => one.className || one.localName,
      ),
    ),
  ).toEqual(['time', 'desk-from', 'chat-words'])
  expect(await line.locator('.chat-nick').evaluate((node) => getComputedStyle(node, '::after').content)).toBe(
    '":"',
  )
  await expect(log(page).locator('.chat-new')).toHaveCount(0)
  await expect(log(page).locator('ol + .chat-hello')).toHaveText('Siema na czacie graczy!')
  at.write('Druga', 'pierwszy nowy')
  at.write('Trzeci', 'drugi nowy')
  await expect(lines(page)).toHaveCount(3)
  await expect(lines(page).nth(1).locator('.chat-new')).toHaveText('Nowe')
  await expect(log(page).locator('.chat-new')).toHaveCount(1)
  // Po ponownym otwarciu wszystko jest już przeczytane.
  if (phone(page)) await chat(page).getByRole('button', { name: 'Zamknij: Czat' }).click()
  else await knob(page).click()
  await open(page)
  await expect(log(page).locator('.chat-new')).toHaveCount(0)
  const gear = chat(page).getByRole('button', { name: 'Ustawienia czatu' })
  await gear.click()
  const size = () => log(page).evaluate((node) => parseFloat(getComputedStyle(node).fontSize))
  const before = await size()
  await page.getByRole('button', { name: /^Godziny przy wpisach/ }).click()
  await page.getByRole('button', { name: /^Większe litery/ }).click()
  await expect(log(page).locator('time')).toHaveCount(0)
  expect(await size()).toBeGreaterThan(before)
  await page.reload()
  if (phone(page)) await open(page)
  await expect(lines(page)).toHaveCount(3)
  await expect(log(page).locator('time')).toHaveCount(0)
})

test('przycisk powrotu na dół nie zasłania paska odpowiedzi', async ({ page, stand }) => {
  const at = await stand()
  for (let i = 0; i < 40; i++) at.write('Gracz ' + i, 'wpis numer ' + i, 100 + i)
  await start(page, at)
  await open(page)
  await lines(page).last().getByRole('button', { name: 'Gracz 39' }).click()
  await page
    .getByRole('dialog', { name: 'Wpis: Gracz 39' })
    .getByRole('button', { name: 'Odpowiedz' })
    .click()
  const goal = chat(page).locator('.chat-goal'),
    back = chat(page).getByRole('button', { name: /^Najnowsze/ })
  await expect(goal).toBeVisible()
  // Pasek odpowiedzi zabiera miejsce, ale czat zostaje przy ostatnim wpisie.
  await expect(lines(page).last()).toBeInViewport({ ratio: 1 })
  await expect(back).toHaveCount(0)
  await log(page).evaluate((node) => node.scrollTo({ top: 0, behavior: 'instant' }))
  await expect(back).toBeVisible()
  const [over, under] = [(await back.boundingBox())!, (await goal.boundingBox())!]
  expect(over.y + over.height).toBeLessThanOrEqual(under.y)
})

test('odpowiedź stoi pod cytatem, cytat prowadzi do wpisu i znika razem z nim', async ({ page, stand }) => {
  const at = await stand()
  const { post } = at.write('Rywal', 'kto gra dziś na złocie?')
  for (let i = 0; i < 40; i++) at.write('Gracz ' + i, 'wpis numer ' + i, 100 + i)
  await start(page, at)
  await open(page)
  // Własny wpis z odpowiedzią na ostatni.
  await lines(page).last().getByRole('button', { name: 'Gracz 39' }).click()
  await page
    .getByRole('dialog', { name: 'Wpis: Gracz 39' })
    .getByRole('button', { name: 'Odpowiedz' })
    .click()
  await field(page).fill('zgoda')
  await field(page).press('Enter')
  const mine = lines(page).last()
  await expect(mine.locator('.chat-quote')).toHaveText('Odpowiedź do @Gracz 39: wpis numer 39')
  await expect(chat(page).locator('.chat-goal')).toHaveCount(0)
  expect(at.room.start().posts.at(-1)!.re!.nick).toBe('Gracz 39')
  // Odpowiedź na mój wpis się wyróżnia, choć nie ma w niej mojego nicka.
  const own = at.room.start().posts.at(-1)!
  at.room.say({ id: 700, nick: 'Znajomy', platform: 'Kick' }, 'ja też', own.id)
  await expect(lines(page).last()).toHaveAttribute('data-hit')
  at.room.say({ id: 701, nick: 'Złota', platform: 'YouTube' }, 'ja gram', post!.id)
  const quote = lines(page).last().locator('.chat-quote')
  await expect(quote).toHaveText('Odpowiedź do @Rywal: kto gra dziś na złocie?')
  await expect(lines(page).first()).not.toBeInViewport()
  await quote.click()
  await expect(lines(page).first()).toBeInViewport()
  await expect(lines(page).first()).toHaveAttribute('data-lit')
  at.room.hide(post!.id)
  await expect(log(page)).not.toContainText('kto gra dziś na złocie?')
  await expect(lines(page).last()).toContainText('ja gram')
  await expect(quote).toHaveCount(0)
})

test('na górze czatu stoi ranking i przypięty wpis, a bez niego zasady', async ({ page, stand }) => {
  const at = await stand()
  at.write(
    'Rywal',
    'O 20:00 gramy razem na złocie. Wpadajcie wszyscy, będzie się działo i będzie co wspominać!',
  )
  await start(page, at)
  // Po pierwszej pozycji gracz prowadzi, bo nikt inny jeszcze nie gra.
  await ticket(page)
    .getByRole('button', { name: /^Kup ×/ })
    .click()
  await open(page)
  await expect(chat(page).getByRole('region', { name: 'Ranking w skrócie' })).toContainText(
    'Grudzień: prowadzisz ada',
  )
  const pin = chat(page).getByRole('region', { name: 'Przypięte' })
  await expect(pin).toContainText('Zasady czatu')
  await expect(pin.getByRole('button')).toHaveAttribute('aria-expanded', 'false')
  const low = (await pin.boundingBox())!.height
  await pin.getByRole('button').click()
  await expect.poll(async () => (await pin.boundingBox())!.height).toBeGreaterThan(low + 10)
  at.room.trust(1, 1)
  await page.reload()
  if (phone(page)) await open(page)
  await lines(page).getByRole('button', { name: 'Rywal' }).click()
  await page.getByRole('dialog', { name: 'Wpis: Rywal' }).getByRole('button', { name: 'Przypnij' }).click()
  await expect(pin).toContainText('Przypięty wpis: Rywal')
  await expect(pin).toContainText('O 20:00 gramy razem')
  await pin.getByRole('button').click()
  await pin.getByRole('button', { name: 'Odepnij' }).click()
  await expect(pin).toContainText('Zasady czatu')
  expect(at.room.start().pin).toBeUndefined()
})

test('powiadomienie nie zasłania pola do pisania', async ({ page, stand }) => {
  test.skip(phone(page), 'na telefonie powiadomienia są na górze')
  const at = await stand()
  await start(page, at)
  await open(page)
  await page.locator('.desk-quick').getByRole('button', { name: /^Kup/ }).first().click()
  const note = page.locator('.watch-note').first()
  await expect(note).toContainText('pozycja otwarta')
  const [alert, room] = [(await note.boundingBox())!, await boxOf(page, '.desk-chat')]
  expect(alert.x + alert.width).toBeLessThanOrEqual(room.x)
})

test('zerwane łącze wraca samo i dogania wpisy', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await open(page)
  await expect(chat(page)).toContainText('1 osoba')
  at.state.deaf = true
  await at.cut()
  await expect(chat(page)).toContainText('Łączę się z czatem')
  at.write('Rywal', 'pisane w ciszy')
  at.state.deaf = false
  await at.exchange.pass(page, 20_000)
  await expect(lines(page)).toHaveCount(1)
  await expect(chat(page)).toContainText('1 osoba')
})

test('gość czyta czat, a do pisania ma logowanie', async ({ page, stand }) => {
  const at = await stand()
  at.write('Rywal', 'siema')
  await page.goto(at.home + '#cfd-gra')
  await page.getByRole('button', { name: /bez konta/i }).click()
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await open(page)
  await expect(lines(page)).toHaveCount(1)
  await expect(field(page)).toHaveCount(0)
  // Bez konta widać tylko własny wynik, więc nie ma kogo ogłaszać liderem.
  await expect(chat(page).getByRole('region', { name: 'Ranking w skrócie' })).toHaveCount(0)
  await chat(page).getByRole('button', { name: 'Zaloguj się i pisz' }).click()
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Discord' })).toBeVisible()
})

test('animacja kończy się na swoim miejscu, także przy szybkim klikaniu', async ({ page, stand }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const at = await stand()
  at.write('Rywal', 'siema')
  await enter(page, at)
  await page.getByRole('button', { name: 'Zaznacz wszystkie' }).click()
  await page.getByRole('button', { name: 'Akceptuję i gram' }).click()
  await expect(knob(page)).toBeVisible()
  // Kurtyna, fajerwerki i samouczek najpierw się kończą.
  await page.evaluate(() => localStorage.setItem('bazarek.2027.cfd-samouczek', '"koniec"'))
  await page.reload()
  await expect(knob(page)).toBeVisible()
  const top = (await boxOf(page, '.desk-top')).y
  for (let i = 0; i < 3; i++) await knob(page).click()
  await expect(chat(page)).toBeVisible()
  await expect(lines(page)).toBeInViewport()
  await expect
    .poll(() => page.locator('.desk-chat').evaluate((node) => node.getAnimations({ subtree: true }).length))
    .toBe(0)
  // Strona nie dostaje przy tym poziomego paska i nie skacze.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect((await boxOf(page, '.desk-top')).y).toBe(top)
  await knob(page).click()
  await expect(chat(page)).toHaveCount(0)
  await expect(page.locator('.desk-order')).toBeVisible()
})

test('litery w przycisku konta nie są ucięte od dołu', async ({ page, stand }) => {
  const at = await stand()
  await page.goto(at.home + '#cfd')
  const text = page.locator('.mast .login span').first()
  await expect(text).toHaveText('Zaloguj się')
  test.skip(!phone(page), 'tylko na telefonie napis jest przycinany do szerokości przycisku')
  // Ogonki liter g, j i ę schodzą poniżej linii, więc wiersz musi być wyższy od samego pisma.
  const spare = await text.evaluate((node) => node.clientHeight / parseFloat(getComputedStyle(node).fontSize))
  expect(spare).toBeGreaterThan(1.3)
})

test('emotki Twitch, Kick i BetterTTV, tekst i link w wizytówce gracza', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await page.goto(at.home + '#panel')
  await page.getByRole('button', { name: 'Pokaż link do profilu' }).click()
  await expect(page.getByRole('button', { name: 'Ukryj link' })).toBeVisible()
  await page.goto(at.home + '#cfd-gra')
  // Dopiero po pierwszej pozycji gracz ma kartę w tej rundzie.
  await ticket(page)
    .getByRole('button', { name: /^Kup ×/ })
    .click()
  await open(page)
  await chat(page).getByRole('button', { name: 'Emotki' }).click()
  for (const [set, word] of [
    ['Twitch', 'Kappa'],
    ['Kick', 'KEKW'],
    ['BTTV', ':tf:'],
  ]) {
    await chat(page).getByRole('button', { name: set, exact: true }).click()
    await chat(page).getByRole('button', { name: word, exact: true }).click()
  }
  await expect(field(page)).toHaveValue('Kappa KEKW :tf: ')
  await field(page).press('Enter')
  const line = lines(page).last()
  await expect(line.locator('img.stream-emote')).toHaveCount(3)
  expect(at.room.start().posts.at(-1)?.text).toBe('Kappa KEKW :tf:')
  await line.locator('.chat-nick').click()
  const link = page.getByRole('dialog', { name: 'Wpis: ada' }).getByRole('link')
  await expect(link).toHaveAttribute('href', 'https://discord.com/users/175928847299117063')
  await page
    .getByRole('dialog', { name: 'Wpis: ada' })
    .getByRole('button', { name: 'Podgląd gracza' })
    .click()
  const card = page.locator('.desk-card')
  await expect(card.getByRole('link')).toHaveAttribute('href', 'https://discord.com/users/175928847299117063')
  await card.getByRole('button', { name: 'Zamknij', exact: true }).click()
  if (!(await chat(page).isVisible())) await open(page)
  at.write('Testowy', '@Kappa antyKappa cmonBruh! XD: tf monkaSs')
  await expect(lines(page).last()).toContainText('antyKappa')
  await expect(lines(page).last().locator('img.stream-emote')).toHaveCount(1)
  at.write('Druga', 'D: ale spadek (monkaS)')
  await expect(lines(page).last().locator('img.stream-emote')).toHaveCount(2)
  await expect(lines(page).last().locator('img.stream-emote').last()).toHaveAttribute(
    'src',
    /^https:\/\/cdn\.betterttv\.net\/emote\/[0-9a-f]{24}\/2x\.webp$/,
  )
})
