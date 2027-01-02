import type { Page } from '@playwright/test'
import { title } from './cfd.base'
import { expect, start, test, type Stage } from './serwer.strona'

const knob = (page: Page) => page.locator('.mast').getByRole('button', { name: /^Wiadomości/ })
const inbox = (page: Page) => page.locator('#skrzynka')
const rows = (page: Page) => inbox(page).getByRole('list', { name: 'Rozmowy' }).getByRole('listitem')
const talk = (page: Page, nick: string) => rows(page).locator('[data-who]', { hasText: nick })
const log = (page: Page, nick: string) => inbox(page).getByRole('log', { name: 'Rozmowa: ' + nick })
const field = (page: Page) => inbox(page).getByRole('textbox', { name: 'Napisz prywatnie' })
const chat = (page: Page) => page.getByRole('complementary', { name: 'Stream Chat' })
const own = { id: 1, nick: 'ada', platform: 'Discord' }
async function ready(page: Page, stand: () => Promise<Stage>) {
  const at = await stand()
  await start(page, at)
  const join = (nick: string, platform = 'Kick') => ({ id: at.player(nick, platform), nick, platform })
  return { at, bob: join('Bob'), eve: join('Ewa', 'Twitch') }
}

test('flaga pyta o powód, agent AI decyduje, a wynik stoi pod zgłoszoną wiadomością', async ({
  page,
  stand,
}) => {
  const { at, bob } = await ready(page, stand)
  at.room.write(bob, own, 'podaj hasło do konta')
  await at.pass(page, 2000)
  at.room.write(bob, own, 'żartowałem')
  // Agent myśli, aż go puścimy.
  let go = () => {}
  at.mind.gate = new Promise<void>((done) => (go = done))
  Object.assign(at.mind, { says: ['ban', 'ban'], rule: 'oszustwo' })
  await knob(page).click()
  await talk(page, 'Bob').click()
  const letter = log(page, 'Bob').getByRole('listitem').filter({ hasText: 'podaj hasło' })
  const flag = letter.getByRole('button', { name: 'Zgłoś wiadomość' })
  await flag.click()
  const why = page.getByRole('dialog', { name: 'Powód zgłoszenia' })
  await expect(why).toContainText('Agent AI przeczyta tylko tę wiadomość.')
  await expect(why.getByRole('button')).toHaveText([
    ...['Nękanie albo groźby', 'Mowa nienawiści', 'Oszustwo albo wyłudzanie', 'Reklama albo spam'],
    ...['Treści seksualne', 'Cudze dane, np. adres albo telefon', 'Coś innego'],
  ])
  // Samo otwarcie i zamknięcie okienka niczego nie wysyła.
  await page.keyboard.press('Escape')
  await expect(why).toBeHidden()
  expect(at.room.look().zgloszenia).toEqual([])
  await flag.click()
  await why.getByRole('button', { name: 'Oszustwo albo wyłudzanie' }).click()
  await expect(letter.locator('.mail-case')).toHaveText('Zgłoszone. Sprawdza to agent AI.')
  await expect(flag).toHaveCount(0)
  go()
  await expect(letter.locator('.mail-case')).toHaveText('Zgłoszone. Ta osoba ma bana.')
  expect(at.room.look().zgloszenia).toMatchObject([{ stan: 'ban', zasada: 'oszustwo' }])
  expect(at.room.start(bob.id).block).toMatchObject({ rule: 'oszustwo' })
  // Wynik zostaje po odświeżeniu, a druga wiadomość dalej ma flagę.
  await page.reload()
  await talk(page, 'Bob').click()
  await expect(letter.locator('.mail-case')).toHaveText('Zgłoszone. Ta osoba ma bana.')
  await expect(log(page, 'Bob').getByRole('button', { name: 'Zgłoś wiadomość' })).toHaveCount(1)
})

// Odpowiedzi na zgłoszenia dochodzą dopiero po wywołaniu tej funkcji, czyli po decyzji agenta.
async function late(page: Page) {
  await page.addInitScript(() => {
    const real = window.fetch,
      held = new Promise<void>((done) => Object.assign(window, { letGo: done }))
    window.fetch = async (...args) => {
      const answer = await real(...args)
      if (/czat\/(skarga|zgloszenie)$/.test(String(args[0]))) await held
      return answer
    }
  })
  return () =>
    page.evaluate(async () => {
      ;(window as unknown as { letGo: () => void }).letGo()
      await new Promise((next) => setTimeout(next, 300))
    })
}

test('decyzja, która wyprzedziła odpowiedź na zgłoszenie, zostaje przy wiadomości i na czacie', async ({
  page,
  stand,
}) => {
  const release = await late(page),
    { at, bob } = await ready(page, stand),
    spam = page
      .getByRole('dialog', { name: 'Powód zgłoszenia' })
      .getByRole('button', { name: 'Reklama albo spam' }),
    done = 'Sprawdzone, bez bana.'
  Object.assign(at.mind, { says: ['nie', 'nie'] })
  at.write('Rywal', 'kup nvidię')
  await page.locator('.desk-talk').click()
  await chat(page).getByRole('log', { name: 'Wpisy' }).getByRole('button', { name: 'Rywal' }).click()
  await page.getByRole('button', { name: 'Zgłoś wpis' }).click()
  await spam.click()
  await expect(chat(page).getByRole('status')).toHaveText(done)
  await release()
  await expect(chat(page).getByRole('status')).toHaveText(done)

  await page.reload()
  at.room.write(bob, own, 'słaby trade')
  await knob(page).click()
  await talk(page, 'Bob').click()
  await log(page, 'Bob').getByRole('button', { name: 'Zgłoś wiadomość' }).click()
  await spam.click()
  await expect(log(page, 'Bob').locator('.mail-case')).toHaveText(done)
  await release()
  await expect(log(page, 'Bob').locator('.mail-case')).toHaveText(done)
})

test('po 15 zgłoszeniach na dobę i bez serwera strona mówi, czemu zgłoszenie nie doszło', async ({
  page,
  stand,
}) => {
  const { at, bob } = await ready(page, stand)
  const letters = []
  for (let i = 0; i < 16; i++) {
    await at.pass(page, 5000)
    letters.push(at.room.write(bob, own, 'wiadomość ' + i).letter!)
  }
  for (const { id } of letters.slice(0, 15)) at.room.complain(1, id, 'spam')
  await knob(page).click()
  await talk(page, 'Bob').click()
  const flag = log(page, 'Bob').getByRole('button', { name: 'Zgłoś wiadomość' })
  const send = async () => {
    await flag.click()
    await page.getByRole('button', { name: 'Reklama albo spam' }).click()
  }
  await send()
  await expect(inbox(page).getByRole('status').filter({ hasText: 'zgłoszeń' })).toHaveText(
    'To już za dużo zgłoszeń na dzisiaj. Jutro wyślesz następne.',
  )
  at.state.down = true
  await send()
  await expect(inbox(page).getByText('Serwer nie odpowiada. Spróbuj jeszcze raz.')).toBeVisible()
  await expect(flag).toHaveCount(1)
})

test('zbanowany widzi powód i swoją wiadomość, a jednym kliknięciem prosi człowieka o sprawdzenie', async ({
  page,
  stand,
}) => {
  const { at, bob } = await ready(page, stand)
  const { letter } = at.room.write(own, bob, 'kup kanał za 50 zł')
  await knob(page).click()
  await talk(page, 'Bob').click()
  await expect(field(page)).toBeVisible()
  at.room.complain(bob.id, letter!.id, 'spam')
  at.room.rule(at.room.docket()!.id, 'ban', 'spam')
  // Ban przychodzi na żywo, w środku rozmowy.
  const verdict = inbox(page).locator('.chat-verdict')
  await expect(verdict).toContainText('Masz bana na czacie i w prywatnych wiadomościach.')
  await expect(verdict).toContainText(
    'Zdecydował agent AI po zgłoszeniu innego gracza. Powód: Reklama albo spam.',
  )
  await expect(verdict.locator('q')).toHaveText('kup kanał za 50 zł')
  await expect(verdict).toContainText('W grze nic się nie zmienia.')
  await expect(verdict).not.toContainText('Bob')
  await expect(field(page)).toHaveCount(0)
  await verdict.getByRole('button', { name: 'Niech sprawdzi to człowiek' }).click()
  await expect(verdict.getByRole('status')).toHaveText('Prośba wysłana. Organizator sprawdzi tę decyzję.')
  await expect(verdict.getByRole('button')).toHaveCount(0)
  expect(at.room.look().bany).toMatchObject([{ gracz: 1, odwolanie: expect.any(Number) }])
  // To samo widać na czacie w grze.
  await page.goto(at.home + '#cfd-gra')
  await expect(title(page)).toHaveText('Gra CFD')
  await page.locator('.desk-talk').click()
  await expect(chat(page).locator('.chat-verdict')).toContainText('Prośba wysłana.')
  at.room.act(undefined, 'odban', own)
  await expect(chat(page).getByRole('textbox', { name: 'Napisz na czacie' })).toBeVisible()
})

test('zgłoszony wpis z czatu: powód, wynik i wiersz „agent AI”', async ({ page, stand }) => {
  const { at } = await ready(page, stand)
  at.write('Rywal', 'kup mój kanał')
  at.write('Ktoś', 'dzień dobry')
  Object.assign(at.mind, { says: ['ban', 'ban'], rule: 'spam' })
  await page.locator('.desk-talk').click()
  const posts = chat(page).getByRole('log', { name: 'Wpisy' })
  await posts.getByRole('button', { name: 'Rywal' }).click()
  await page.getByRole('dialog', { name: 'Wpis: Rywal' }).getByRole('button', { name: 'Zgłoś wpis' }).click()
  const why = page.getByRole('dialog', { name: 'Powód zgłoszenia' })
  await expect(why.getByRole('button')).toHaveCount(7)
  await why.getByRole('button', { name: 'Reklama albo spam' }).click()
  await expect(chat(page).getByRole('status')).toHaveText('Zgłoszone. Ta osoba ma bana.')
  await expect(posts.locator('.chat-deed').last()).toContainText('Rywal dostaje bana (agent AI)')
  await expect(posts).not.toContainText('kup mój kanał')
  await expect(posts).toContainText('dzień dobry')
})

test('ustawienia skrzynki: kto może pisać, wyciszeni i zablokowani w jednym miejscu', async ({
  page,
  stand,
  isMobile,
}) => {
  const { at, bob, eve } = await ready(page, stand)
  at.room.write(bob, own, 'siema')
  await at.pass(page, 2000)
  at.room.write(eve, own, 'hej')
  await knob(page).click()
  const gear = inbox(page).getByRole('button', { name: 'Ustawienia wiadomości' })
  await expect(gear).toHaveText('Ustawienia')
  await gear.click()
  const panel = inbox(page).locator('.inbox-setup')
  await expect(panel.getByRole('heading', { name: 'Kto może do Ciebie pisać' })).toBeVisible()
  await expect(panel.getByRole('radio', { name: 'Wszyscy gracze' })).toBeChecked()
  await expect(panel).toContainText('Żadna. Rozmowę wyciszysz w jej menu z trzema kropkami.')
  // Na telefonie ustawienia zakrywają listę, a na komputerze stoją obok niej.
  await expect(rows(page)).toHaveCount(isMobile ? 0 : 2)
  await panel.getByText('Tylko moi rozmówcy').click()
  await expect.poll(() => at.room.start(1).kto).toBe('znajomi')
  await expect(panel.getByRole('radio', { name: 'Tylko moi rozmówcy' })).toBeChecked()
  // Przycisk z klawiatury: strzałka przechodzi na następną możliwość.
  await panel.getByRole('radio', { name: 'Tylko moi rozmówcy' }).press('ArrowDown')
  await expect.poll(() => at.room.start(1).kto).toBe('nikt')
  at.room.keep(1, bob.id, 'wycisz')
  at.room.wall(1, eve.id, true)
  await expect(panel.getByRole('list', { name: 'Wyciszone rozmowy' })).toContainText('Bob')
  if (isMobile) await page.goBack()
  else await panel.getByRole('button', { name: 'Zamknij ustawienia' }).click()
  await expect(panel).toHaveCount(0)
  await expect(rows(page)).toHaveCount(1)
  await expect(gear).toBeFocused()
  await gear.click()
  await panel.getByRole('button', { name: 'Cofnij wyciszenie: Bob' }).click()
  await panel.getByRole('button', { name: 'Odblokuj: Ewa' }).click()
  await expect(panel).toContainText('Nikt. Osobę zablokujesz w menu rozmowy.')
  expect(at.room.start(1)).toMatchObject({ mutes: [], walls: [] })
  // Gdy serwer nie odpowiada, wybór zostaje stary, a strona to mówi.
  at.state.down = true
  await panel.getByText('Wszyscy gracze').click()
  await expect(panel.getByRole('alert')).toHaveText('Serwer nie odpowiada. Spróbuj jeszcze raz.')
  await expect(panel.getByRole('radio', { name: 'Nikt' })).toBeChecked()
})

test('rozmowę można wyciszyć z listy: przychodzi dalej, ale ikona jej nie liczy', async ({ page, stand }) => {
  const { at, bob, eve } = await ready(page, stand)
  at.room.write(bob, own, 'siema')
  await at.pass(page, 2000)
  at.room.write(eve, own, 'hej')
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 2')
  await knob(page).click()
  await inbox(page).getByRole('button', { name: 'Opcje rozmowy: Bob' }).click()
  await page.getByRole('button', { name: 'Wycisz rozmowę' }).click()
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 1')
  const row = rows(page).filter({ hasText: 'Bob' })
  await expect(row.getByRole('img', { name: 'Wyciszona' })).toBeVisible()
  await expect(inbox(page)).toContainText('Wyciszone. Wiadomości przyjdą, ale bez liczby przy ikonie.')
  await at.pass(page, 2000)
  at.room.write(bob, own, 'jesteś?')
  await expect(row).toContainText('jesteś?')
  await expect(row.getByRole('img', { name: 'Nieprzeczytane: 2' })).toBeVisible()
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 1')
  // Po odświeżeniu też, a wyłączyć wyciszenie można w samej rozmowie.
  await page.reload()
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 1')
  await talk(page, 'Bob').click()
  await inbox(page).getByRole('button', { name: 'Opcje rozmowy', exact: true }).click()
  await page.getByRole('button', { name: 'Wyłącz wyciszenie' }).click()
  await expect.poll(() => at.room.start(1).mutes).toEqual([])
})

test('usunięcie rozmowy pyta jeszcze raz i zabiera ją tylko z tej skrzynki', async ({
  page,
  stand,
  isMobile,
}) => {
  const { at, bob, eve } = await ready(page, stand)
  at.room.write(bob, own, 'siema')
  await at.pass(page, 2000)
  at.room.write(eve, own, 'hej')
  await knob(page).click()
  const menu = inbox(page).getByRole('button', { name: 'Opcje rozmowy: Bob' })
  await menu.click()
  await page.getByRole('button', { name: 'Usuń rozmowę' }).click()
  const ask = page.getByRole('group', { name: 'Usuwanie rozmowy' })
  await expect(ask).toContainText('Zniknie tylko z Twojej skrzynki.')
  await ask.getByRole('button', { name: 'Zostaw' }).click()
  await expect(rows(page)).toHaveCount(2)
  await menu.click()
  await page.getByRole('button', { name: 'Usuń rozmowę' }).click()
  await ask.getByRole('button', { name: 'Usuń', exact: true }).click()
  await expect(rows(page)).toHaveCount(1)
  await expect(inbox(page)).toContainText('Rozmowa usunięta z Twojej skrzynki.')
  await expect(knob(page)).toHaveAccessibleName('Wiadomości, nowe: 1')
  expect(at.room.threads(bob.id).rozmowy).toHaveLength(1)
  // Z otwartej rozmowy wraca się po usunięciu do pustej listy.
  await talk(page, 'Ewa').click()
  await expect(log(page, 'Ewa')).toContainText('hej')
  await inbox(page).getByRole('button', { name: 'Opcje rozmowy', exact: true }).click()
  await page.getByRole('button', { name: 'Usuń rozmowę' }).click()
  await ask.getByRole('button', { name: 'Usuń', exact: true }).click()
  await expect(inbox(page).getByRole('heading', { name: 'Cicho tu' })).toBeVisible()
  await expect(log(page, 'Ewa')).toHaveCount(0)
  await expect(knob(page)).toHaveAccessibleName('Wiadomości')
  // Nowa wiadomość otwiera rozmowę od nowa.
  await at.pass(page, 2000)
  at.room.write(bob, own, 'jestem znowu')
  await expect(rows(page)).toHaveCount(1)
  await talk(page, 'Bob').click()
  await expect(log(page, 'Bob').getByRole('listitem')).toHaveCount(1)
  if (isMobile) await page.goBack()
})
