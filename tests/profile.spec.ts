import { expect, pokaz, test, type Page } from './base'
import { simulate } from '../src/simulation'
import { cash, empty, percent } from '../src/model'
import { rankPlayers } from '../src/rank'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })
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
      for (const [k, v] of Object.entries(saved)) localStorage.setItem('bazarek.2027.' + k, JSON.stringify(v))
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
    if (area === 'lidera') await page.locator('#spolecznosci .groups summary > strong').first().click()
    const link = page.locator(selector).first()
    const name = await link.textContent()
    await expect(link).toHaveAttribute('href', route(name!).slice(1))
    await link.click()
    await expect(profile(page).locator('h1')).toHaveText(name!)
  })
}
for (const [area, hash, link, beside, opened] of [
  ['rankingu', '#gracze', '.person .person-link', '.person .rank-row > strong', '.person .detail'],
  ['podium', '#gracze', '.podium .person-link', '.podium-card > strong', '.person .detail'],
  ['porównań', '#porownania', '.cmp-player .person-link', '', ''],
  [
    'społeczności',
    '#spolecznosci',
    '.groups summary .person-link',
    '.groups summary > strong',
    '.groups details[open]',
  ],
]) {
  test('nick z ' + area + ' otwiera profil, a klik obok nie', async ({ page }) => {
    await page.goto('/' + hash)
    const name = page.locator(link).nth(1)
    const text = await name.innerText()
    await name.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const y = await page.evaluate(() => scrollY)
    await name.click()
    await expect(profile(page).locator('h1')).toHaveText(text)
    await page.goBack()
    await expect(profile(page)).toHaveCount(0)
    await expect(name).toBeInViewport()
    await expect.poll(async () => Math.abs(y - (await page.evaluate(() => scrollY)))).toBeLessThan(12)
    if (!beside) return
    // Samo wejście na profil niczego na liście nie rozwija.
    await expect(page.locator(opened)).toHaveCount(0)
    // Nad wynikiem leży przycisk na cały wiersz, więc klikamy w miejsce, a nie w sam napis.
    await page.locator(beside).nth(1).click({ force: true })
    await expect(page.locator(opened)).toHaveCount(1)
    await expect(profile(page)).toHaveCount(0)
  })
}
test('nazwa drużyny prowadzi do jej streamera, w każdym wierszu', async ({ page }) => {
  await page.goto('/#spolecznosci')
  const names = page.locator('.groups summary .person-link')
  await expect(names).toHaveCount(12)
  for (const name of await names.all()) {
    const team = (await name.textContent())!
    const streamer = players.find((p) => p.streamer && p.team === team)!
    await expect(name).toHaveAttribute('href', route(streamer.nick).slice(1))
  }
})
for (const [area, hash, link] of [
  ['kolumny Społeczność', '#gracze', '.person .rank-row .crew-link'],
  ['podium', '#gracze', '.podium .crew-link'],
  ['czeku', '#spolecznosci', '.cheque dd:has-text("Team") .person-link'],
]) {
  test('streamer z ' + area + ' otwiera swój profil', async ({ page, isMobile }) => {
    test.skip(isMobile && area.startsWith('kolumny'), 'na telefonie streamer jest w rozwiniętym wierszu')
    await page.goto('/' + hash)
    const name = page.locator(link).first()
    const team = await name.innerText()
    expect(players.find((p) => p.nick === team)?.streamer).toBe(true)
    await name.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const y = await page.evaluate(() => scrollY)
    await name.click()
    await expect(profile(page).locator('h1')).toHaveText(team)
    await page.goBack()
    await expect(profile(page)).toHaveCount(0)
    // Klik w streamera nie rozwija wiersza, w którym stoi.
    await expect(page.locator('.person .detail')).toHaveCount(0)
    await expect.poll(async () => Math.abs(y - (await page.evaluate(() => scrollY)))).toBeLessThan(12)
  })
}
test('z rozwiniętego wiersza do profilu gracza, a stamtąd do jego streamera', async ({ page }) => {
  await page.goto('/#gracze')
  const row = page.locator('.person').first()
  await row.locator('.rank-row > strong').click({ force: true })
  const team = await row.locator('.detail .crew-link').innerText()
  await row.locator('.detail .crew-link').click()
  await expect(profile(page).locator('h1')).toHaveText(team)
  await page.goBack()
  await page.locator('.person .rank-row .person-link').first().click()
  await expect(profile(page).locator('.me-duel .person-link')).toHaveText(team)
  await profile(page).locator('.public-portrait-caption .person-link').click()
  await expect(profile(page).locator('h1')).toHaveText(team)
  // Streamer nie ma linku do samego siebie.
  await expect(profile(page).locator('.public-portrait-caption .person-link')).toHaveCount(0)
})
test('wiersz rankingu i nick działają osobno z klawiatury', async ({ page }) => {
  await page.goto('/#gracze')
  const row = page.locator('.person').first()
  const name = row.locator('.rank-row .person-link')
  const text = await name.innerText()
  const open = row.getByRole('button', { name: 'Szczegóły gracza ' + text, exact: true })
  await open.press('Enter')
  await expect(open).toHaveAttribute('aria-expanded', 'true')
  await open.press('Enter')
  await expect(open).toHaveAttribute('aria-expanded', 'false')
  await name.press('Enter')
  await expect(profile(page).locator('h1')).toHaveText(text)
})
test('własny nick w rankingu prowadzi do panelu, a powrót do tego samego miejsca', async ({ page }) => {
  await account(page)
  await page.goto('/#gracze')
  await page.locator('.tools .jump').click()
  const mine = page.locator('.my-row .rank-row .person-link')
  await expect(mine).toHaveText('Gracz_Discord (Ty)')
  await mine.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const y = await page.evaluate(() => scrollY)
  await mine.click()
  await expect(page).toHaveURL(/#panel$/)
  await page.goBack()
  await expect(mine).toBeInViewport()
  await expect.poll(async () => Math.abs(y - (await page.evaluate(() => scrollY)))).toBeLessThan(12)
})
