import type { Page } from '@playwright/test'
import { hints, read } from '../src/cfd/commands'
import { enter, expect, start, test, type Stage } from './serwer.strona'

const phone = (page: Page) => page.viewportSize()!.width < 1140
const chat = (page: Page) => page.getByRole('complementary', { name: 'Stream Chat' })
const log = (page: Page) => chat(page).getByRole('log', { name: 'Wpisy' })
const field = (page: Page) => chat(page).getByRole('textbox', { name: 'Napisz na czacie' })
// Na komputerze otwarty czat wraca po odświeżeniu sam, a na telefonie zawsze jest zamknięty.
const open = async (page: Page, back = false) => {
  if (!back || phone(page)) await page.locator('.desk-talk').click()
  await expect(chat(page)).toBeVisible()
}
const send = async (page: Page, text: string) => {
  await field(page).fill(text)
  await field(page).press('Enter')
}
const own = { id: 1, nick: 'ada', platform: 'Discord' }
// Inni gracze z prawdziwym kontem na serwerze, żeby działały na nich komendy z nickiem.
function crowd(at: Stage) {
  const join = (nick: string) => ({ id: at.player(nick, 'Twitch'), nick, platform: 'Twitch' })
  return { boss: join('Szefowa'), foe: join('Troll') }
}
async function ready(page: Page, stand: () => Promise<Stage>, rank = 0) {
  const at = await stand()
  await start(page, at)
  const all = crowd(at)
  at.room.trust(all.boss.id, 2)
  at.room.trust(1, rank)
  at.room.say(all.foe, 'spam')
  await page.reload()
  await open(page)
  await expect(log(page)).toContainText('spam')
  return { at, ...all }
}

test('komendy mają składnię z Twitcha, a zwykły gracz zna tylko swoje', () => {
  const nicks = ['Król Rynku', 'Król', 'jd']
  expect(read('siema', 0, nicks)).toEqual({ do: 'say', text: 'siema' })
  expect(read('/me tańczy', 0, nicks)).toEqual({ do: 'say', text: '/me tańczy' })
  expect(read('/w król rynku co słychać', 0, nicks)).toEqual({
    ...{ do: 'whisper', nick: 'król rynku', text: 'co słychać' },
  })
  expect(read('/W @jd hej', 0, nicks)).toEqual({ do: 'whisper', nick: 'jd', text: 'hej' })
  expect(read('/w jd', 0, nicks)).toMatchObject({ do: 'wrong' })
  for (const text of ['/ban jd', '/clear', '/mod jd', '/', '/nic'])
    expect(read(text, 0, nicks), text).toMatchObject({ do: 'wrong' })
  expect(read('/mod jd', 1, nicks)).toMatchObject({ do: 'wrong' })
  expect(read('/mod jd', 2, nicks)).toEqual({ do: 'act', act: 'mod', nick: 'jd' })
  expect(read('/ban @Król Rynku', 1, nicks)).toEqual({ do: 'act', act: 'ban', nick: 'Król Rynku' })
  const times: [string, number][] = [
    ...([
      ['/timeout jd', 600],
      ['/timeout jd 45', 45],
      ['/timeout @jd 10m', 600],
    ] as [string, number][]),
    ...([
      ['/timeout jd 2h', 7200],
      ['/timeout jd 7d', 604_800],
    ] as [string, number][]),
  ]
  for (const [text, ile] of times)
    expect(read(text, 1, nicks), text).toEqual({ do: 'act', act: 'cisza', nick: 'jd', ile })
  expect(read('/timeout Król Rynku 5m', 1, nicks)).toMatchObject({ nick: 'Król Rynku', ile: 300 })
  expect(read('/slow', 1, nicks)).toEqual({ do: 'act', act: 'wolno', ile: 30 })
  expect(read('/slow dużo', 1, nicks)).toMatchObject({ do: 'wrong' })
  expect(hints('/', 0, nicks).map(({ key }) => key)).toEqual(['w', 'me'])
  expect(hints('/un', 2, nicks).map(({ key }) => key)).toEqual(['untimeout', 'unban', 'unmod'])
  expect(hints('/ban kr', 1, nicks).map(({ fill }) => fill)).toEqual(['/ban Król Rynku ', '/ban Król '])
  expect(hints('hej @j', 0, nicks).map(({ fill }) => fill)).toEqual(['hej @jd '])
  expect(hints('/ban kr', 0, nicks)).toEqual([])
  expect(hints('hej jd', 0, nicks)).toEqual([])
})

test('moderator wycisza, banuje i cofa z karty, z listy i z wiersza na czacie', async ({ page, stand }) => {
  const { at, foe } = await ready(page, stand, 1)
  await log(page).getByRole('button', { name: 'Troll' }).click()
  await page.getByRole('dialog', { name: 'Wpis: Troll' }).getByRole('button', { name: '10 min' }).click()
  const deed = log(page).locator('.chat-deed')
  await expect(deed).toHaveText('Troll milczy przez 10 min (ada)Cofnij')
  // Wpisy wyciszonego znikają, a on nie może pisać.
  await expect(log(page)).not.toContainText('spam')
  expect(at.room.say(foe, 'halo')).toMatchObject({ powod: 'cisza' })
  await deed.getByRole('button', { name: 'Cofnij' }).click()
  await expect(deed.last()).toHaveText('Troll znowu może pisać (ada)')
  await expect(deed.getByRole('button', { name: 'Cofnij' })).toHaveCount(0)
  await send(page, '/ban troll')
  await expect(deed.last()).toHaveText('Troll dostaje bana (ada)Cofnij')
  await expect(field(page)).toHaveValue('')
  await chat(page).getByRole('button', { name: 'Ustawienia czatu' }).click()
  await page.getByRole('button', { name: /^Zablokowani/ }).click()
  const list = chat(page).getByRole('region', { name: 'Zablokowani' })
  await expect(list.getByRole('listitem')).toHaveText('TrollBan (ada)Cofnij')
  await list.getByRole('button', { name: 'Cofnij: Troll' }).click()
  await expect(list).toContainText('Nikt nie ma bana ani wyciszenia.')
  await list.getByRole('button', { name: 'Wróć do czatu' }).click()
  await expect(deed.last()).toHaveText('Troll znowu może pisać (ada)')
  expect(at.room.start(foe.id).block).toBeUndefined()
})

test('narzędzia po najechaniu ma tylko moderator, a właściciela czatu nikt nie rusza', async ({
  page,
  stand,
}) => {
  test.skip(phone(page), 'na telefonie to samo jest w karcie gracza')
  const { at, boss } = await ready(page, stand)
  const tools = () =>
    log(page)
      .locator('.chat-line', { hasText: 'spam' })
      .locator('.chat-tools button')
      .evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')))
  expect(await tools()).toEqual(['Odpowiedz'])
  at.room.act(boss, 'mod', own)
  await expect.poll(tools).toEqual(['Odpowiedz', 'Usuń wpis', 'Wycisz na 10 minut', 'Zbanuj'])
  at.room.say(boss, 'to ja, właścicielka')
  const line = log(page).locator('.chat-line', { hasText: 'właścicielka' })
  await expect(line.getByRole('img', { name: 'Właściciel czatu' })).toBeVisible()
  await expect(line.locator('.chat-tools button')).toHaveCount(1)
  await send(page, '/ban szefowa')
  await expect(chat(page).getByRole('alert')).toHaveText('Tego gracza nie możesz ruszyć.')
  await expect(field(page)).toHaveValue('/ban szefowa')
  await log(page).locator('.chat-line', { hasText: 'spam' }).hover()
  await log(page).getByRole('button', { name: 'Zbanuj' }).click()
  await expect(log(page).locator('.chat-deed').last()).toHaveText('Troll dostaje bana (ada)Cofnij')
})

test('kto ma bana albo wyciszenie, zamiast pola widzi powód i czas, a po cofnięciu pisze dalej', async ({
  page,
  stand,
}) => {
  const { at, boss } = await ready(page, stand)
  at.room.act(boss, 'cisza', own, 600)
  const wall = chat(page).locator('.chat-muted')
  await expect(wall).toContainText(/Wyciszenie mija za (10:00|9:5\d)/)
  await expect(field(page)).toHaveCount(0)
  await expect(log(page).locator('.chat-deed')).toHaveText('ada milczy przez 10 min (Szefowa)')
  await at.pass(page, 9 * 60_000)
  await expect(wall).toContainText(/mija za (1:00|0:5\d)/)
  await at.pass(page, 61_000)
  await expect(field(page)).toBeVisible()
  at.room.act(boss, 'ban', own)
  await expect(wall).toContainText(
    'Masz bana na czacie i w prywatnych wiadomościach.Cofnąć go może moderator.',
  )
  await page.reload()
  await open(page, true)
  await expect(wall).toContainText(
    'Masz bana na czacie i w prywatnych wiadomościach.Cofnąć go może moderator.',
  )
  at.room.act(boss, 'odban', own)
  await expect(field(page)).toBeVisible()
  await send(page, 'dzięki')
  await expect(log(page)).toContainText('dzięki')
})

test('tryb wolny i czyszczenie czatu widać u wszystkich, a skrajny wulgaryzm zostaje w polu', async ({
  page,
  stand,
}) => {
  const { at, boss } = await ready(page, stand)
  at.room.act(boss, 'wolno', undefined, 30)
  await expect(chat(page).locator('.chat-bar')).toContainText('co 30 s')
  await expect(log(page)).toContainText('Tryb wolny: jeden wpis co 30 s (Szefowa)')
  await send(page, 'co za k u r w a')
  await expect(chat(page).getByRole('alert')).toHaveText('Tych słów czat nie przepuści.')
  await send(page, '/me trzyma złoto')
  await expect(log(page).locator('.chat-line').last()).toHaveAttribute('data-me')
  await expect(log(page).locator('.chat-line').last()).toContainText('ada' + 'trzyma złoto')
  await expect(chat(page).getByRole('button', { name: /^Wyślij/ })).toHaveAccessibleName(
    'Wyślij na czat, za 30 s',
  )
  at.room.act(boss, 'czysc')
  await expect(log(page).locator('.chat-line')).toHaveCount(0)
  await expect(log(page)).toContainText('Czat jest wyczyszczony (Szefowa)')
})

test('ukośnik podpowiada komendy, a małpa nicki, także z klawiatury', async ({ page, stand }) => {
  await ready(page, stand)
  const list = chat(page).getByRole('listbox', { name: 'Podpowiedzi' })
  await field(page).fill('/')
  await expect(list.getByRole('option')).toHaveCount(2)
  await field(page).press('ArrowDown')
  await field(page).press('Enter')
  await expect(field(page)).toHaveValue('/w ')
  await field(page).pressSequentially('tr')
  await expect(list.getByRole('option')).toHaveText(['Troll'])
  await field(page).press('Tab')
  await expect(field(page)).toHaveValue('/w Troll ')
  await expect(list).toHaveCount(0)
  await field(page).fill('hej @tro')
  await list.getByRole('option', { name: 'Troll' }).click()
  await expect(field(page)).toHaveValue('hej @Troll ')
  // Escape chowa same podpowiedzi, a czat zostaje.
  await field(page).fill('/m')
  await field(page).press('Escape')
  await expect(list).toHaveCount(0)
  await expect(chat(page)).toBeVisible()
  await send(page, '/taniec')
  await expect(chat(page).getByRole('alert')).toContainText('Nie ma takiej komendy.')
})

test('drugie konto tej samej osoby: strona pokazuje platformę, przez którą już gra', async ({
  page,
  stand,
}) => {
  const at = await stand()
  await start(page, at)
  await page.context().clearCookies()
  await page.reload()
  // Ta sama osoba na telefonie: inna platforma, ten sam potwierdzony e-mail.
  const mail = at.people['https://discord.com/api/users/@me'] as { email: string }
  const twitch = at.people['https://api.twitch.tv/helix/users'] as { data: { email: string }[] }
  twitch.data[0].email = mail.email
  await enter(page, at, 'Twitch')
  const box = page.getByRole('dialog')
  await expect(box).toContainText('Masz już konto')
  await expect(box.getByRole('link')).toHaveText([/Discord/, 'Regulamin', 'Prywatność'])
  await box.getByRole('button', { name: 'Pokaż inne platformy' }).click()
  expect(await box.getByRole('link').count()).toBeGreaterThan(5)
  await box.getByRole('link', { name: 'Discord' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gra CFD')
})
