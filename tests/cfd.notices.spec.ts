import { expect, pokaz, test, type Page } from './base'
import type { Entry, Stock } from '../src/model'
import { EMAIL } from '../src/streamers'
import { DAY, exchange, join, kept, mine, MINUTE, notes, quick, title, visit } from './cfd.base'
import { quoteAt } from './cfd.prices'

const stock = (symbol: string, country: string, market: string) =>
  ({ symbol, name: symbol, country, market }) as Stock
const entry = (nick: string, team: string, provider: string): Entry => ({
  picks: [
    stock('CDR', 'PL', 'GPW'),
    stock('PKO', 'PL', 'GPW'),
    stock('NVDA', 'US', 'Nasdaq'),
    stock('TSM', 'US', 'NYSE'),
  ],
  ...{ wild: '', category: '', nick, team, reason: '', accepted: true, provider },
  lockedAt: '2026-12-14T08:00:00.000Z',
})
// Pozycja otwarta dziesięć minut temu po 50 000 $.
const long = (id: string, lever: number, more: object = {}) => ({
  ...{ id, asset: 'BTC', long: true, stake: 1000, lever, entry: 50_000 },
  ...{ at: DAY - 10 * MINUTE, seen: DAY - 1000 },
  ...more,
})
const door = (page: Page) => page.locator('#panel').getByRole('button', { name: /gr[ęy] CFD/ })
const bell = (page: Page) => page.locator('.mast').getByRole('button', { name: /^Powiadomienia z CFD/ })
const box = (page: Page) => page.getByRole('dialog', { name: 'Powiadomienia z CFD' })

test('z panelu konta jest droga do gry, na każdym etapie sezonu i na koncie streamera', async ({
  browser,
}) => {
  const discord = entry('Gracz_Discord', 'Patiro', 'Discord'),
    boss = { nick: 'Patiro', provider: EMAIL, streamer: 'Patiro' }
  const states: [string, string, object][] = [
    ['skład w budowie', 'przed', {}],
    ['skład zatwierdzony', 'przed', { entry: discord }],
    ['w trakcie sezonu', 'trwa', { entry: discord }],
    ['bez składu po terminie', 'trwa', {}],
    ['streamer przed startem', 'przed', boss],
    ['streamer w trakcie', 'trwa', { ...boss, entry: entry('Patiro', 'Patiro', EMAIL) }],
  ]
  await Promise.all(
    states.map(async ([name, stage, more]) => {
      const context = await browser.newContext()
      await exchange(context)
      const page = await context.newPage()
      await visit(page, `${pokaz}/?etap=${stage}#panel`, { cash: 10_500 }, more as Record<string, unknown>)
      await expect(door(page), name).toHaveCount(1)
      await expect(door(page), name).toContainText('Wróć do gry CFD')
      await expect(door(page), name).toContainText('+5,00%')
      const spill = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      expect(await spill(), name).toBeLessThanOrEqual(0)
      await context.close()
    }),
  )
})

test('przycisk w panelu pokazuje rachunek na żywo i wraca do gry', async ({ page, context }) => {
  const market = await exchange(context)
  await visit(page, '/#panel', { cash: 8000, open: [long('a', 20), long('b', 10)] })
  await expect(door(page)).toContainText('2 otwarte pozycje')
  market.trade(50_500)
  await expect(door(page)).toContainText('+2,91%')
  market.trade(49_500)
  await expect(door(page)).toContainText('-3,09%')
  await door(page).click()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(page).toHaveURL(/#cfd-gra$/)
})

test('poza grą strona pyta o kursy akcji tylko wtedy, gdy gracz ma coś na giełdzie', async ({ browser }) => {
  // Ile razy w półtorej minuty panel konta pyta nasz serwer, gdy otwarta jest jedna pozycja.
  const asks = async (asset: string, entry: number) => {
    const context = await browser.newContext()
    const market = await exchange(context)
    const page = await context.newPage()
    let count = 0
    page.on('request', (request) => void (request.url().endsWith('/api/market-prices?more=2') && count++))
    await visit(page, '/#panel', { cash: 9000, open: [long('a', 2, { asset, entry })] })
    await expect(door(page)).toContainText('1 otwarta pozycja')
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(400)
      await market.pass(page, 31_000)
    }
    await page.waitForTimeout(400)
    await context.close()
    return count
  }
  expect(await asks('NVDA', quoteAt('NVDA', DAY).price)).toBe(4)
  expect(await asks('BTC', 50_000)).toBe(1)
})

test('kto jeszcze nie grał, trafia z panelu na stronę o CFD', async ({ page, context }) => {
  await exchange(context)
  await visit(page, '/#panel', null)
  await expect(bell(page)).toHaveCount(0)
  await expect(door(page)).toContainText('Poznaj grę CFD')
  await door(page).click()
  await expect(page).toHaveURL(/#cfd$/)
  await expect(page.locator('.cfd')).toBeVisible()
})

test('dzwonek z gry stoi w nagłówku każdej strony, tylko dla gracza z rachunkiem', async ({
  page,
  context,
}) => {
  await exchange(context)
  await visit(page, '/', { cash: 10_500 })
  for (const hash of ['', '#ranking', '#panel', '#gracz/Hossa_209', '#cfd']) {
    await page.goto('/' + hash)
    await expect(bell(page), hash).toBeVisible()
  }
  // W grze jest własny dzwonek, na jej pasku.
  await page.goto('/#cfd-gra')
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(bell(page)).toHaveCount(0)
})

test('dzwonek trzyma powiadomienia, które zniknęły z ekranu, i prowadzi z nich na wykres', async ({
  page,
  context,
}) => {
  const market = await exchange(context)
  const alert = { id: 'a', asset: 'HLGOLD', price: 5000, above: true, at: DAY - MINUTE, seen: DAY - MINUTE }
  await visit(page, '/', {}, { alerts: [alert] })
  await expect(bell(page)).toHaveAccessibleName('Powiadomienia z CFD')
  market.set('HLGOLD', 5010)
  await expect(async () => {
    await market.pass(page, 20_000)
    await expect(bell(page)).toHaveAccessibleName('Powiadomienia z CFD, nowe: 1', { timeout: 500 })
  }).toPass()
  await market.pass(page, 8000)
  await expect(notes(page).getByRole('status')).toHaveCount(0)
  await bell(page).click()
  await expect(box(page).getByRole('listitem')).toHaveCount(1)
  await expect(box(page).getByRole('listitem')).toContainText('Złoto: alarm cenowy')
  await expect(bell(page)).toHaveAccessibleName('Powiadomienia z CFD')
  await page.keyboard.press('Escape')
  await expect(box(page)).toHaveCount(0)
  await bell(page).click()
  await box(page)
    .getByRole('button', { name: /^Złoto: alarm/ })
    .click()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(page.locator('#desk-asset')).toHaveText('Złoto')
})

test('zdarzenie, które nie dotyczy instrumentu, też prowadzi z dzwonka do gry', async ({ page, context }) => {
  await exchange(context)
  const at = DAY - 5 * MINUTE
  const notice = { id: 'r', t: at, got: at, topic: 'rank', tone: 'good', title: 'Nowa runda', text: 'Start.' }
  const saved = { on: true, off: [], list: [notice], read: 0 }
  await visit(page, '/', {}, { 'powiadomienia.Gracz_Discord': saved })
  await expect(bell(page)).toHaveAccessibleName('Powiadomienia z CFD, nowe: 1')
  await bell(page).click()
  await box(page)
    .getByRole('button', { name: /^Nowa runda/ })
    .click()
  await expect(title(page)).toHaveText('Gra CFD')
})

test('dzwonek pokazuje rachunek i pozycje na żywo', async ({ page, context, isMobile }) => {
  const market = await exchange(context)
  // Na górze strony głównej logo spółek jeszcze się nie wczytały, więc dzwonek sam o nie prosi.
  await visit(page, '/', { cash: 7000, open: [long('a', 20), long('b', 10), long('c', 10)] })
  market.trade(50_500)
  if (!isMobile) await expect(bell(page)).toContainText('+3,88%')
  await bell(page).click()
  await expect(box(page)).toContainText('10 387,88 $')
  await expect(box(page)).toContainText('+3,88%')
  await expect(box(page).getByRole('button', { name: /^Bitcoin/ })).toContainText('3 pozycje')
  await expect(
    box(page)
      .getByRole('button', { name: /^Bitcoin/ })
      .locator('.company-logo'),
  ).toBeVisible()
  await expect(box(page).getByRole('button', { name: /^Bitcoin/ })).toContainText('+387,88 $')
  market.trade(49_500)
  await expect(box(page)).toContainText('-4,12%')
  await box(page).getByRole('button', { name: 'Wróć do gry' }).click()
  await expect(title(page)).toHaveText('Gra CFD')
})

test('gra ostrzega przed margin call i daje znać o dużym zysku, raz i razem dla podobnych pozycji', async ({
  page,
  context,
}) => {
  const market = await exchange(context)
  const lot = ['a', 'b', 'c'].map((id) => long(id, 100))
  await visit(page, '/', { cash: 6000, open: [...lot, long('d', 1)] })
  const said = async () => {
    const { list } = (await kept(page, 'powiadomienia.Gracz_Discord')) ?? { list: [] }
    return (list as { title: string; text: string }[]).map((n) => `${n.title} / ${n.text}`)
  }
  await expect(bell(page)).toBeVisible()
  market.trade(49_600)
  await expect(notes(page)).toContainText('Bitcoin: blisko margin call')
  await expect(notes(page)).toContainText('3 pozycje straciły już ponad 75% wkładu.')
  market.trade(49_700)
  market.trade(49_590)
  await market.pass(page, 3000)
  market.trade(50_600)
  await expect(notes(page)).toContainText('Bitcoin: +100% na 3 pozycjach')
  market.trade(50_400)
  market.trade(50_610)
  await market.pass(page, 3000)
  expect(await said()).toEqual([
    expect.stringMatching(/^Bitcoin: \+100% na 3 pozycjach \/ Razem \+3.508,92.\$$/),
    'Bitcoin: blisko margin call / 3 pozycje straciły już ponad 75% wkładu.',
  ])
})

test('powiadomienie z gry widać też nad otwartym oknem i da się w nie kliknąć', async ({ page, context }) => {
  const market = await exchange(context)
  await visit(page, '/', { cash: 9000, open: [long('a', 100)] })
  await expect(bell(page)).toBeVisible()
  await page.locator('.hero-caption').getByRole('button', { name: 'Zbuduj skład' }).click()
  await expect(page.getByRole('dialog', { name: 'Twój skład' })).toBeVisible()
  market.trade(49_600)
  await notes(page).getByRole('button', { name: 'Bitcoin: blisko margin call' }).click()
  await expect(title(page)).toHaveText('Gra CFD')
  await expect(page.getByRole('dialog', { name: 'Twój skład' })).toHaveCount(0)
})

test('gdy karta jest schowana, powiadomienie czeka, a za zgodą gracza przychodzi też od systemu', async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    const sent: string[] = []
    class Fake {
      static permission = 'default'
      static requestPermission = async () => (Fake.permission = 'granted')
      constructor(title: string, { body }: { body: string }) {
        sent.push(`${title} / ${body}`)
      }
      close() {}
    }
    Object.assign(window, { sent, Notification: Fake })
  })
  const market = await exchange(context)
  const sent = () => page.evaluate(() => (window as unknown as { sent: string[] }).sent)
  const hide = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => (hidden ? 'hidden' : 'visible'),
      })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await visit(page, '/', { cash: 8000, open: [long('a', 100), long('b', 1)] })
  await expect(bell(page)).toBeVisible()
  await hide(true)
  market.trade(49_600)
  await expect(notes(page)).toContainText('blisko margin call')
  await market.pass(page, 60_000)
  // Bez zgody system milczy, ale dymek czeka na powrót.
  expect(await sent()).toEqual([])
  await hide(false)
  await expect(notes(page)).toContainText('blisko margin call')
  await market.pass(page, 8000)
  await expect(notes(page).getByRole('status')).toHaveCount(0)

  await bell(page).click()
  await box(page).getByRole('button', { name: 'Ustawienia powiadomień' }).click()
  const far = box(page).getByRole('switch', { name: 'Na pulpicie, gdy karta jest schowana' })
  await expect(far).toHaveAttribute('aria-checked', 'false')
  await far.click()
  await expect(far).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')
  // Pierwsze przychodzi od razu, żeby było widać, że działa.
  await expect.poll(sent).toHaveLength(1)
  await hide(true)
  market.trade(49_400)
  await expect.poll(sent).toHaveLength(2)
  expect((await sent())[1]).toMatch(/^Bitcoin: margin call \/ Long ×100/)
})

test('nagłówek mieści się z dzwonkiem na każdej szerokości', async ({ page, context, isMobile }) => {
  await exchange(context)
  await visit(page, '/', { cash: 11_234 })
  await expect(bell(page)).toBeVisible()
  const widths = isMobile
    ? [320, 355, 360, 375, 390, 412, 430, 480, 481, 600, 768, 900]
    : [901, 967, 968, 1000, 1031, 1100, 1200, 1280, 1365, 1366, 1440, 1920]
  for (const hash of ['#start', '#ranking', '#panel']) {
    await page.goto('/' + hash)
    if (hash === '#ranking') await expect(page.locator('.mast.dark')).toBeVisible()
    await page.evaluate(async () => {
      const nick = document.querySelector('.mast .login:not(.extra) span')!
      nick.textContent = 'Bardzo_Dlugi_Nick_24znak'
      await document.fonts.ready
    })
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 })
      const tightest = () =>
        page.evaluate(() => {
          const boxes = [...document.querySelectorAll('.mast .brand, .mast nav, .mast-actions > *')]
            .map((el) => el.getBoundingClientRect())
            .filter((b) => b.width)
            .sort((a, b) => a.left - b.left)
          const gaps = boxes.slice(1).map((b, i) => b.left - boxes[i].right)
          return Math.round(Math.min(...gaps, innerWidth - boxes.at(-1)!.right))
        })
      await expect.poll(tightest, { message: `${hash}, okno ${width}` }).toBeGreaterThanOrEqual(6)
    }
  }
})

test('powiadomienie o pozycji ma symbol instrumentu i strzałkę kierunku', async ({ page, context }) => {
  await exchange(context)
  await visit(page, '/#cfd-gra')
  const signs = notes(page).locator('.news-sign')
  const buy = (name: string) => quick(page).getByRole('button', { name })
  await buy('Kup 50').click()
  await expect(signs).toHaveCount(1)
  await expect(signs.locator('.company-logo')).toHaveCount(1)
  await expect(signs).toHaveAttribute('data-way', 'long')
  await buy('Sprzedaj 49').click()
  await expect(signs).toHaveCount(2)
  await expect(signs.first()).toHaveAttribute('data-way', 'short')
  // Zielona w górę i różowa w dół, czyli kolory wzrostu i spadku.
  const look = (way: string) =>
    notes(page)
      .locator(`[data-way="${way}"] > b`)
      .evaluate((node) => [
        getComputedStyle(node).backgroundColor,
        node.querySelector('svg')!.classList.value,
      ])
  expect(await look('long')).toEqual(['rgb(208, 255, 99)', expect.stringContaining('arrow-up')])
  expect(await look('short')).toEqual(['rgb(255, 161, 214)', expect.stringContaining('arrow-down')])
  // Tak samo wygląda na liście, a połączenie z giełdą i rynki mają dalej swoje znaki.
  await page
    .locator('.desk-status')
    .getByRole('button', { name: /^Powiadomienia/ })
    .click()
  const listed = page.locator('.desk-news .news-sign')
  await expect(listed).toHaveCount(2)
  await expect(listed.first()).toHaveAttribute('data-way', 'short')
})
