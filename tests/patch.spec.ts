import { expect, pokaz, test, type Page } from './base'
import { unfold } from './kreator'

// Te widoki potrzebują wielu graczy i wyników, więc sprawdza je strona z wymyślonym sezonem.
test.use({ baseURL: pokaz })

const noPhoto = ['Spragno', 'Mystek']
const at = (page: Page, id: string) =>
  page.locator(id).evaluate((el) => el.scrollIntoView({ behavior: 'instant' }))
const loaded = (page: Page, images: string) =>
  page
    .locator(images)
    .evaluateAll((all) => all.filter((i) => (i as HTMLImageElement).naturalWidth > 0).length)
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
  await page.goto('/')
})

test('nagłówek rankingu i porównań jest bez dopisku o symulacji', async ({ page }) => {
  for (const id of ['#ranking', '#porownania'])
    await expect(page.locator(id + ' .section-title')).not.toContainText(/symulacja/i)
  await expect(page.locator('.paging')).toContainText('symulacja')
  await expect(page.locator('.groups-note')).toContainText('symulacja')
})

test('społeczności: dziesięć zdjęć, dwie sylwetki ze znakiem zapytania', async ({ page }) => {
  await at(page, '.groups')
  await unfold(page, '.groups')
  await page.locator('.groups details').last().scrollIntoViewIfNeeded()
  const rows = page.locator('.groups details')
  await expect(rows).toHaveCount(12)
  await expect.poll(() => loaded(page, '.groups .team-bust img')).toBe(10)
  await expect(page.locator('.groups .team-bust .mystery')).toHaveCount(2)
  for (const name of noPhoto)
    await expect(rows.filter({ hasText: 'Team' + name }).locator('.mystery')).toHaveCount(1)
  expect(await fits(page)).toBe(true)
})

test('lista miesięcy: zwycięzcy, klawiatura, Escape i klik obok', async ({ page }) => {
  await at(page, '.switch-month')
  const now = page.getByRole('button', { name: /^Miesiąc rywalizacji/ })
  const list = page.getByRole('listbox')
  const option = (name: string) => list.getByRole('option', { name })
  await now.click()
  await expect(list.getByRole('option')).toHaveCount(12)
  await expect(option('Styczeń')).toBeFocused()
  expect(await fits(page)).toBe(true)
  // Żaden miesiąc ani team nie jest ucięty.
  const cut = () =>
    list
      .locator('b, small')
      .evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent))
  expect(await cut()).toEqual([])
  await page.keyboard.press('ArrowRight')
  await expect(option('Luty')).toBeFocused()
  await page.keyboard.press('End')
  await expect(option('Grudzień')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await expect(now).toBeFocused()
  await expect(now).toHaveText('Styczeń 2027')
  await now.click()
  await page.locator('.community-header h2').click()
  await expect(list).toHaveCount(0)

  // Team z listy to ten sam, który po wyborze miesiąca prowadzi i jest na czeku.
  for (const name of ['Kwiecień', 'Lipiec']) {
    await now.click()
    const team = (await option(name).locator('small').innerText()).trim()
    await option(name).click()
    await expect(now).toHaveText(name + ' 2027')
    await expect(page.locator('.groups .winner .group-name b')).toHaveText(team)
    await expect(page.locator('.cheque')).toContainText(name + ' 2027')
    await expect(page.locator('.cheque')).toContainText('1 000 zł')
    await expect(page.locator('.cheque')).toContainText('Team ' + team)
    await expect(page.locator('.prize-star .mystery')).toHaveCount(noPhoto.includes(team) ? 1 : 0)
    await expect(page.locator('.prize-star img')).toHaveCount(noPhoto.includes(team) ? 0 : 1)
  }
})

test('streamerzy grają: są w rankingu ze zdjęciem i mają swoją listę', async ({ page }) => {
  await at(page, '#gracze')
  await expect(page.locator('.paging')).toContainText('300 graczy')
  await expect(page.locator('.podium .team-face')).toHaveCount(3)
  await page.getByRole('button', { name: 'Streamerzy', exact: true }).click()
  await expect(page.locator('.paging')).toContainText('12 streamerów')
  await expect(page.getByRole('heading', { name: 'Podium streamerów' })).toBeVisible()
  // Nazwa ekipy to nazwa streamera, więc zamiast niej jest wynik jego graczy.
  await expect(page.locator('.rank-row.head')).not.toContainText('Społeczność')
  for (const row of await page.locator('.person .rank-row').all()) {
    const nick = (await row.locator('b > span:last-child').first().innerText()).trim()
    expect((await row.innerText()).split(nick)).toHaveLength(2)
    await expect(row.locator('.crew')).toContainText('24 gracze')
    await expect(row.locator('.crew b')).toHaveText(/^[+-]\d+,\d\d%$/)
  }
  const names = await page.locator('.person .rank-row > b > span:last-child').allInnerTexts()
  await page.getByRole('button', { name: 'Następna strona' }).click()
  names.push(...(await page.locator('.person .rank-row > b > span:last-child').allInnerTexts()))
  expect(new Set(names).size).toBe(12)
  expect(names).toEqual(expect.arrayContaining(['Delord', 'Franio', 'Lewus', ...noPhoto]))

  await page.getByRole('button', { name: 'Gracze', exact: true }).click()
  await page.locator('#nick-search').fill('Patiro')
  const row = page.locator('.person').first()
  await expect(row.locator('.rank-row b')).toContainText('Patiro')
  await expect(row.locator('.rank-row b em')).toHaveText('Streamer')
  await expect
    .poll(() => row.locator('b img').evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(0)
  expect(await fits(page)).toBe(true)
})

test('zasady: cztery kroki, licznik i zamknięte zapisy po terminie', async ({ page }) => {
  await at(page, '#zasady')
  await expect(page.locator('.rules-steps li')).toHaveCount(4)
  await expect.poll(() => loaded(page, '.rules-steps .company-logo img')).toBe(4)
  // Od 20 grudnia w południe do końca 30 grudnia.
  await expect(page.locator('.signup-clock b')).toHaveText(['10', '12', '00', '00'])
  const faq = page.locator('#zasady details')
  await faq.filter({ hasText: 'Czy streamerzy też grają?' }).locator('summary').click()
  await expect(faq.filter({ hasText: 'Każdy streamer wybiera własny skład' }).locator('p')).toBeVisible()
  expect(await fits(page)).toBe(true)
  await page.clock.setFixedTime(new Date('2027-01-04T12:00:00+01:00'))
  await page.reload()
  await expect(page.locator('.rules-clock')).toHaveText('Zapisy zamknięte')
})

test('logo przy ograniczonym ruchu działa jak zwykły link', async ({ page }) => {
  await at(page, '#zasady')
  await page.locator('.mast .brand').click()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await expect(page.locator('.flight')).toHaveCount(0)
})

test.describe('intro', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.reload()
  })
  test('cztery hasła, dwa panele i dalej zapisy', async ({ page }) => {
    const track = page.locator('.track')
    const next = page.locator('.scroll-next')
    await expect(page.locator('.scene-steps button')).toHaveText(['01', '02', '03', '04'])
    for (const slide of ['0', '1', '2', '3']) {
      await expect(track).toHaveAttribute('data-slide', slide)
      await expect(track).toHaveAttribute('data-end', '0')
      await next.click()
    }
    await expect(track).toHaveAttribute('data-end', '1')
    await expect(page.getByRole('heading', { name: 'Grasz też dla swojej ekipy.' })).toBeInViewport()
    await next.click()
    await expect(track).toHaveAttribute('data-end', '2')
    await expect(page.getByRole('heading', { name: 'Masz własny typ?' })).toBeInViewport()
    await expect(next).toContainText('Zapisy')
    await next.click()
    await expect(page.locator('#zapisy h2').first()).toBeInViewport()
  })

  test('po utracie karty graficznej scena 3D i dzika karta wracają same', async ({ page }) => {
    const drop = (canvas: string) =>
      page
        .locator(canvas)
        .evaluate((c) =>
          (c as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(),
        )
    const track = page.locator('.track')
    await expect(track).toHaveAttribute('data-gl', '')
    await page.locator('.scene').evaluate((c) => c.setAttribute('data-stara', ''))
    await drop('.scene')
    await expect(page.locator('.scene[data-stara]')).toHaveCount(0)
    await expect(track).toHaveAttribute('data-gl', '')
    await expect(page.locator('.scene')).toHaveCSS('opacity', '1')

    const ace = page.locator('.wild-ace')
    await ace.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect(ace).toHaveAttribute('data-gl', 'true')
    await drop('.wild-ace canvas')
    await expect(page.locator('.ace-flat')).toBeVisible()
    await expect(ace).toHaveAttribute('data-gl', 'true')
    await expect(page.locator('.ace-flat')).toHaveCount(0)
  })

  test('bez WebGL hasła też jadą razem z przewijaniem', async ({ page }) => {
    await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        kind: string,
        ...rest: unknown[]
      ) {
        return kind === 'webgl2' ? null : (real as Function).call(this, kind, ...rest)
      } as typeof real
    })
    await page.reload()
    const track = page.locator('.track')
    const word = (text: string) =>
      page
        .locator('.backdrop > div', { hasText: text })
        .evaluate((e) => (e.getBoundingClientRect().left + e.getBoundingClientRect().right) / 2 / innerWidth)
    await expect.poll(() => word('BAZAREK')).toBeCloseTo(0.5, 1)
    expect(await word('BAJKA')).toBeGreaterThan(1)
    await page.locator('.scroll-next').click()
    await expect(track).toHaveAttribute('data-slide', '1')
    await expect.poll(() => word('BAJKA')).toBeCloseTo(0.5, 1)
    expect(await word('BAZAREK')).toBeLessThan(0)
    await expect(track).not.toHaveAttribute('data-gl', '')
  })
})

test.describe('lot na górę', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.reload()
    await at(page, '#zasady')
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(2000)
  })

  test('logo rysuje się na ekranie i zabiera na samą górę', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.locator('.mast .brand').click()
    await expect(page.locator('.flight')).toHaveCount(1)
    // Podwójny klik nie zatrzymuje lotu ani nie zaczyna drugiego.
    await page.locator('.mast .brand').click()
    await expect(page.locator('.flight')).toHaveCount(1)
    await expect(page.locator('.flight')).toHaveCount(0, { timeout: 15000 })
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await expect(page).toHaveURL(/#start$/)
    await expect(page.locator('.mast .brand svg')).toHaveCSS('opacity', '1')
    expect(errors).toEqual([])
  })

  test('kółko myszy przerywa lot i oddaje przewijanie', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Na telefonie nie ma kółka.')
    await page.locator('.mast .brand').click()
    await expect(page.locator('.flight')).toHaveCount(1)
    await page.waitForTimeout(450)
    await page.mouse.wheel(0, 40)
    await expect(page.locator('.flight')).toHaveCount(0)
    const stopped = await page.evaluate(() => scrollY)
    expect(stopped).toBeGreaterThan(0)
    await page.waitForTimeout(600)
    expect(Math.abs((await page.evaluate(() => scrollY)) - stopped)).toBeLessThan(120)
    await expect(page.locator('.mast .brand svg')).toHaveCSS('opacity', '1')
  })
})
