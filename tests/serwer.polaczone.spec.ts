import type { Page } from '@playwright/test'
import { enter, expect, start, test } from './serwer.strona'
import { ticket, mine, quick } from './cfd.base'
import { HOUR } from './serwer.base'

// Połączone konta w panelu gracza. Platformy są podstawione, serwer gry prawdziwy.
const box = (page: Page) => page.getByRole('region', { name: 'Połączone konta' })
const row = (page: Page, name: string) => box(page).getByRole('listitem').filter({ hasText: name })

test('platformę podłączysz w panelu, a potem wejdziesz przez nią do tej samej gry', async ({
  page,
  stand,
}) => {
  const at = await stand()
  await start(page, at)
  await page.goto(at.home + '#panel')
  await expect(box(page).getByRole('listitem')).toHaveCount(1)
  await expect(row(page, 'Discord')).toContainText('Główne')
  // Jedynej platformy nie da się odłączyć.
  await expect(row(page, 'Discord').getByRole('button', { name: 'Odłącz Discord' })).toHaveCount(0)
  await box(page).getByRole('button', { name: 'Podłącz Twitch' }).click()
  await expect(box(page).getByRole('status')).toHaveText(
    'Gotowe. Do gry wejdziesz teraz także przez Twitcha.',
  )
  await expect(box(page).getByRole('status')).toBeInViewport()
  await expect(page).toHaveURL(at.home + '#panel')
  await expect(row(page, 'Twitch')).toContainText('@bob_live')
  await expect(box(page).getByRole('button', { name: 'Podłącz Twitch' })).toHaveCount(0)
  await page.context().clearCookies()
  await page.goto('about:blank')
  await enter(page, at, 'Twitch')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gra CFD')
  expect(at.sql.all('SELECT nick, platform FROM players')).toEqual([{ nick: 'ada', platform: 'Discord' }])
})

test('na karcie gracza widać tylko te profile, które sam pokaże', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await page.goto(at.home + '#panel')
  for (const name of ['Twitch', 'YouTube']) {
    await box(page)
      .getByRole('button', { name: 'Podłącz ' + name })
      .click()
    await expect(row(page, name)).toBeVisible()
  }
  const show = (name: string) =>
    row(page, name).getByRole('button', { name: 'Pokaż link do profilu: ' + name })
  await show('Twitch').click()
  await expect(box(page).getByRole('status')).toHaveText('Profil jest publiczny.')
  // Google nie podaje kanału, więc bez wpisanej nazwy nie ma czego pokazać.
  await expect(show('YouTube')).toBeDisabled()
  await row(page, 'YouTube').getByRole('textbox', { name: 'Kanał YouTube' }).fill('zły adres')
  await show('YouTube').click()
  await expect(box(page).getByRole('alert')).toContainText('Wpisz nazwę kanału')
  await row(page, 'YouTube').getByRole('textbox', { name: 'Kanał YouTube' }).fill('@testfilm')
  await show('YouTube').click()
  await expect(row(page, 'YouTube').getByRole('button', { name: 'Ukryj link: YouTube' })).toBeVisible()
  const view = () => page.evaluate(async () => (await fetch('/api/cfd/profil/1')).json())
  expect(await view()).toEqual([
    { platform: 'Twitch', channel: 'bob_live' },
    { platform: 'YouTube', channel: 'testfilm' },
  ])
  await row(page, 'Twitch').getByRole('button', { name: 'Ukryj link: Twitch' }).click()
  await expect(box(page).getByRole('status')).toHaveText('Link został ukryty.')
  expect(await view()).toEqual([{ platform: 'YouTube', channel: 'testfilm' }])
})

test('odłączenie pyta dwa razy, a główną platformę puszcza po siedmiu dniach', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await page.goto(at.home + '#panel')
  for (const name of ['Twitch', 'Kick']) {
    await box(page)
      .getByRole('button', { name: 'Podłącz ' + name })
      .click()
    await expect(row(page, name)).toBeVisible()
  }
  await expect(row(page, 'Discord')).toContainText('co najmniej 7 dni')
  await row(page, 'Kick').getByRole('button', { name: 'Odłącz Kick' }).click()
  const ask = row(page, 'Kick').getByRole('group', { name: 'Odłączenie Kick' })
  await expect(ask).toContainText('Inne urządzenia zostaną wylogowane.')
  await ask.getByRole('button', { name: 'Zostaw' }).click()
  await expect(ask).toHaveCount(0)
  await row(page, 'Kick').getByRole('button', { name: 'Odłącz Kick' }).click()
  await ask.getByRole('button', { name: 'Odłącz na pewno' }).click()
  await expect(box(page).getByRole('status')).toHaveText(
    'Odłączone. Przez Kicka nie wejdziesz już do tej gry.',
  )
  await expect(row(page, 'Kick').getByRole('button', { name: /Odłącz/ })).toHaveCount(0)
  at.sql.all('UPDATE links SET at = at - ?', 8 * 24 * HOUR)
  await page.reload()
  await row(page, 'Discord').getByRole('button', { name: 'Odłącz Discord' }).click()
  await row(page, 'Discord').getByRole('button', { name: 'Odłącz na pewno' }).click()
  await expect(box(page).getByRole('status')).toContainText('Odłączone. Przez Discorda')
  await expect(box(page).getByRole('listitem')).toHaveCount(1)
  await expect(row(page, 'Twitch')).toContainText('Główne')
  // Gracz zostaje zalogowany i gra pod tym samym nickiem.
  expect(at.sql.all('SELECT nick, platform FROM players')).toEqual([{ nick: 'ada', platform: 'Twitch' }])
})

test('gdy platformy nie da się podłączyć, panel mówi dlaczego', async ({ page, stand }) => {
  const at = await stand()
  at.player('Inny', 'Kick')
  at.sql.all("UPDATE players SET subject = '77' WHERE nick = 'Inny'")
  await start(page, at)
  await page.goto(at.home + '#panel')
  await box(page).getByRole('button', { name: 'Podłącz Kick' }).click()
  await expect(box(page).getByRole('alert')).toContainText('dwóch kont w grze nie łączymy')
  await expect(box(page).getByRole('button', { name: 'Podłącz Twitch' })).toBeVisible()
  at.state.down = true
  await box(page).getByRole('button', { name: 'Podłącz Twitch' }).click()
  await expect(box(page).getByRole('alert')).toContainText('Serwer gry nie odpowiada')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('serwer przyjmuje dźwignię ×8 wpisaną z klawiatury', async ({ page, stand }) => {
  const at = await stand()
  await start(page, at)
  await quick(page).getByRole('textbox', { name: 'Dźwignia, wpisz liczbę' }).fill('8')
  await ticket(page).locator('.desk-open').click()
  await expect(mine(page).getByRole('listitem')).toContainText('Long ×8')
  await expect(mine(page).getByRole('listitem')).not.toHaveAttribute('aria-busy', 'true')
  expect(at.account(1).open[0].lever).toBe(8)
})
