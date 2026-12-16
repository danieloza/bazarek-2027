import { test, expect, type Page } from './base'
import { simulate } from '../src/simulation'
import { cash, empty, percent } from '../src/model'
import { rankPlayers } from '../src/rank'
const players = simulate(null)
const nick = 'Karol Kowalczyk'
const route = (name: string) => '/#gracz/' + encodeURIComponent(name)
const profile = (p: Page) => p.locator('#profile')
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-20T14:00:00+01:00')))
async function account(p: Page, streamer = false, locked = true) {
  const provider = streamer ? 'E-mail' : 'Discord'
  const team = 'Patiro'
  const entry = {
    ...empty,
    team,
    nick: streamer ? team : 'Gracz_Discord',
    streamer,
    provider,
    accepted: true,
    lockedAt: '2026-12-10',
    picks: [cash(true), cash(true), cash(false), cash(false)],
  }
  await p.addInitScript(
    (saved) => {
      for (const [k, v] of Object.entries(saved)) localStorage.setItem('bazarek.27.' + k, JSON.stringify(v))
    },
    { provider, ...(streamer ? { streamer: team } : {}), ...(locked ? { entry } : {}) },
  )
}
test('profil odczytuje trzy osoby i miesiące z rankingu, także po odświeżeniu', async ({ page }) => {
  for (const p of [
    players[26],
    players.find((p) => p.nick === nick)!,
    players.find((p) => p.nick.startsWith('Ryś_'))!,
  ]) {
    await page.goto(route(p.nick))
    const panel = profile(page)
    await expect(panel.locator('h1')).toHaveText(p.nick)
    await expect(panel.locator('.me-stock-top b').first()).toHaveText(p.stocks[0].t)
    await expect(panel.locator('.me-badges li')).toHaveCount(p.streamer ? 7 : 8)
    await expect(panel.locator('.me-ladder li')).toHaveCount(5)
    await expect(panel.getByText('Porównaj ze mną')).toHaveCount(0)
    for (const month of [1, 6, 12]) {
      await panel.getByRole('slider').fill(String(month))
      await expect(panel.locator('.me-score > strong')).toHaveText(percent(p.series[month]))
      const rank = rankPlayers(players, false, month).find((r) => r.player === p)!.rank
      await expect(panel.locator('.me-score dd').first()).toContainText('#' + rank + '/ ')
    }
  }
  await page.reload()
  await expect(profile(page).locator('h1')).toContainText('Ryś_')
})
test('publiczne profile używają pełnych portretów drużyn', async ({ page }) => {
  const teams = new Map(players.map((player) => [player.team, player.nick]))
  const missing = new Set(['Mystek', 'Spragno'])
  for (const [team, name] of teams) {
    await page.goto(route(name))
    await expect(profile(page).locator('h1')).toHaveText(name)
    const bust = profile(page).locator('.public-portrait-art')
    await expect(profile(page).locator('.public-portrait-caption strong')).toHaveText(team)
    if (missing.has(team)) {
      await expect(bust.locator('.mystery')).toBeVisible()
    } else {
      const photo = bust.locator('img')
      await expect(photo).toHaveAttribute('src', /\/team-(?!.*-mini\.webp$).+\.webp$/)
      await photo.scrollIntoViewIfNeeded()
      await expect
        .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalHeight))
        .toBeGreaterThanOrEqual(680)
    }
  }
})

test('portret animuje się po wejściu w kadr i respektuje ograniczenie ruchu', async ({ page, isMobile }) => {
  const card = profile(page).locator('.public-portrait')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(route('Kosmos_124'))
  // Na telefonie karta leży pod zgięciem, więc przed przewinięciem czeka ukryta.
  if (isMobile) {
    await expect(card).toHaveCSS('opacity', '0')
    await expect(card).not.toHaveClass(/is-revealed/)
  }
  await card.scrollIntoViewIfNeeded()
  await expect(card).toHaveClass(/is-revealed/)
  await expect(card).toHaveCSS('opacity', '1')
  await expect(card).toHaveCSS('animation-name', 'public-card-arrive')
  await expect(card.locator('img')).toHaveCSS('animation-name', 'public-art-arrive')
  if (!isMobile) {
    const reflection = () => card.evaluate((node) => getComputedStyle(node, '::before').animationName)
    expect(await reflection()).toBe('none')
    await card.hover()
    await expect.poll(reflection).toBe('public-card-reflection')
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(card).toHaveCSS('animation-name', 'none')
  await expect(card.locator('img')).toHaveCSS('animation-name', 'none')
  await page.reload()
  await expect(card).toBeVisible()
  await expect(card).not.toHaveClass(/is-revealed/)
  await expect(card).toHaveCSS('opacity', '1')
})

test('portret pojawia się także wtedy, gdy zdjęcie się nie wczyta', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route(/team-.*\.webp/, (route) => route.abort())
  await page.goto(route('Kosmos_124'))
  const card = profile(page).locator('.public-portrait')
  await card.scrollIntoViewIfNeeded()
  await expect(card).toHaveCSS('opacity', '1')
  await expect(card.locator('figcaption strong')).toBeVisible()
})

test('profil rywala nie zawiera danych konta ani własnego składu, porównuje obie osoby', async ({ page }) => {
  await account(page)
  await page.goto(route(nick))
  const box = profile(page)
  await expect(box.locator('h1')).toHaveText(nick)
  await expect(box.locator('.me-exit,.me-back,.me-share,.me-cash')).toHaveCount(0)
  await expect(box).not.toContainText(
    /Dane konta|Udostępnij kartę|Wyloguj|Twój skład|Grasz bez|\(Ty\)|Konto demo/,
  )
  await expect(box.locator('.me-squad')).not.toContainText(/Discord|Puste pole/)
  await box.getByText('Porównaj ze mną').click()
  await expect(page).toHaveURL(/#porownania$/)
  for (const name of [nick, 'Gracz_Discord']) await expect(page.locator('.cmp-legend')).toContainText(name)
  await expect(page.locator('#porownania h2')).toBeInViewport()
})
test('profil przed zatwierdzeniem nie pozwala dodać siebie do porównania', async ({ page }) => {
  await account(page, false, false)
  await page.goto(route(nick))
  await expect(profile(page).locator('h1')).toHaveText(nick)
  await expect(profile(page).getByText('Porównaj ze mną')).toHaveCount(0)
})
test('profil własny otwiera panel, brakujący lub źle zakodowany nick wraca do rankingu', async ({ page }) => {
  await account(page)
  await page.goto(route('Gracz_Discord'))
  await expect(page).toHaveURL(/#panel$/)
  await expect(page.locator('#panel h1')).toHaveText('Gracz_Discord')
  for (const unknown of ['nieznany', '%E0%A4']) {
    await page.goto('/#gracz/' + unknown)
    await expect(page).toHaveURL(/#ranking$/)
    await expect(page.locator('.profile-notice')).toContainText('Nie znaleziono')
    await expect(profile(page)).toHaveCount(0)
  }
})
test('powrót z profilu zachowuje filtr, stronę i przewinięcie rankingu', async ({ page }) => {
  await page.goto('/#gracze')
  const search = page.locator('#nick-search')
  await search.fill('a')
  await page.getByRole('button', { name: 'Następna strona', exact: true }).click()
  const marker = await page.locator('.paging > div').innerText()
  expect(marker).toContain('2 /')
  await page.locator('.person .rank-row').nth(3).click()
  const link = page.getByRole('link', { name: 'Profil', exact: true })
  await link.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const y = await page.evaluate(() => scrollY)
  const href = await link.getAttribute('href')
  await link.click()
  await expect(profile(page).locator('h1')).toHaveText(decodeURIComponent(href!.slice(7)))
  await page.goBack()
  await expect(search).toHaveValue('a')
  await expect(page.locator('.paging > div')).toHaveText(marker)
  await expect(link).toBeInViewport()
  await expect.poll(async () => Math.abs(y - (await page.evaluate(() => scrollY)))).toBeLessThan(12)
})
for (const [area, selector] of [
  ['rywali', '.me-ladder a'],
  ['dziesiątki', '.captain-top a'],
  ['lidera', '#spolecznosci details p a.person-link'],
]) {
  test('przejście z listy ' + area, async ({ page }) => {
    if (area !== 'lidera') await account(page, area === 'dziesiątki')
    await page.goto(area === 'lidera' ? '/#spolecznosci' : '/?etap=final#panel')
    if (area === 'lidera') await page.locator('#spolecznosci .groups summary').first().click()
    const link = page.locator(selector).first()
    const name = await link.textContent()
    await expect(link).toHaveAttribute('href', route(name!).slice(1))
    await link.click()
    await expect(profile(page).locator('h1')).toHaveText(name!)
  })
}
