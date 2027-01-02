import { expect, test } from '@playwright/test'
import { RULES } from '../src/cfd/wire'
import { HOME, server } from './serwer.wejscia'
import { HOUR } from './serwer.base'

// Jedno konto w grze i kilka platform, przez które się do niego wchodzi.
const DAY = 24 * HOUR
type Guest = ReturnType<ReturnType<typeof server>['visitor']>
const account = async (guest: Guest) => (await guest.json('/api/konto/')).ja
// Wejście przez platformę i zgoda na warunki.
async function play(guest: Guest, door: string) {
  await guest.enter(door)
  return (await guest.json('/api/konto/warunki', 'POST', { rules: RULES })).ja
}
// Podłączenie platformy: przycisk w panelu, strona platformy i powrót. Zwraca wynik z adresu.
async function link(guest: Guest, door: string, back = guest) {
  const { adres } = await guest.json('/api/konto/polacz', 'POST', { platforma: door }),
    url = new URL(adres)
  const answer = await back.call(`/api/powrot/${door}?code=kod&state=${url.searchParams.get('state')}`)
  return { url, back: answer.headers.get('Location') }
}
const part = (guest: Guest, platform: string) =>
  guest.json('/api/konto/odlacz', 'POST', { platforma: platform })

test('przez podłączoną platformę wchodzi się na to samo konto', async () => {
  const { visitor, sql } = server(),
    ada = visitor()
  const { id } = await play(ada, 'discord')
  const { url, back } = await link(ada, 'twitch')
  expect(back).toBe('/?polaczenie=polaczone&przez=twitch#panel')
  // Twitch pyta, które konto podłączyć, zamiast po cichu brać to, na które ktoś jest akurat zalogowany.
  expect(url.searchParams.get('force_verify')).toBe('true')
  const ja = await account(ada)
  expect(ja).toMatchObject({ id, nick: 'ada', platform: 'Discord' })
  expect(ja.links).toEqual([
    { platform: 'Twitch', channel: 'bob_live', visible: false, at: expect.any(Number) },
  ])
  const phone = visitor()
  expect((await phone.enter('twitch')).back).toBe('/?logowanie=ok&przez=twitch#cfd-gra')
  expect(await account(phone)).toMatchObject({ id, nick: 'ada', platform: 'Discord' })
  expect(sql.all('SELECT id FROM players')).toHaveLength(1)
  // Zwykłe logowanie nie wymusza ponownej zgody, a podłączenie drugi raz niczego nie psuje.
  expect((await visitor().enter('twitch')).url.searchParams.has('force_verify')).toBe(false)
  expect((await link(ada, 'twitch')).back).toContain('polaczenie=polaczone')
  expect((await account(ada)).links).toHaveLength(1)
})

test('zajętego konta ani drugiego z tej samej platformy nie da się podłączyć', async () => {
  const { visitor, people, sql } = server(),
    [ada, bob] = [visitor(), visitor()]
  await play(ada, 'discord')
  await play(bob, 'twitch')
  expect((await link(ada, 'twitch')).back).toContain('polaczenie=zajete')
  expect((await link(ada, 'kick')).back).toContain('polaczenie=polaczone')
  expect((await link(bob, 'kick')).back).toContain('polaczenie=zajete')
  people['https://api.kick.com/public/v1/users'] = { data: [{ user_id: 78, name: 'dan' }] }
  expect((await link(ada, 'kick')).back).toContain('polaczenie=druga')
  expect((await link(ada, 'discord')).back).toContain('polaczenie=polaczone')
  expect(sql.all('SELECT player, platform FROM links')).toEqual([{ player: 1, platform: 'Kick' }])
})

test('konto, na którym nikt nie zagrał, ustępuje podłączeniu', async () => {
  const { visitor, sql } = server(),
    ada = visitor()
  await play(ada, 'discord')
  await visitor().enter('twitch')
  expect(sql.all('SELECT id FROM players')).toHaveLength(2)
  expect((await link(ada, 'twitch')).back).toContain('polaczenie=polaczone')
  expect(sql.all('SELECT id FROM players')).toHaveLength(1)
})

test('podłączyć platformę może tylko zalogowany gracz z naszej strony i tylko w tej samej sesji', async () => {
  const { visitor, sql } = server(),
    [ada, foe] = [visitor(), visitor()]
  expect((await foe.call('/api/konto/polacz', 'POST', { platforma: 'twitch' })).status).toBe(401)
  await play(ada, 'discord')
  const alien = { Origin: 'https://obca.test' }
  expect((await ada.call('/api/konto/polacz', 'POST', { platforma: 'twitch' }, alien)).status).toBe(403)
  expect((await ada.call('/api/konto/polacz', 'POST', { platforma: 'nic' })).status).toBe(404)
  // Cudza przeglądarka z cudzym powrotem nie dopina konta do gracza.
  await play(foe, 'kick')
  expect((await link(ada, 'twitch', foe)).back).toContain('logowanie=wygaslo')
  // W tej samej przeglądarce w międzyczasie zalogował się ktoś inny.
  const { adres } = await ada.json('/api/konto/polacz', 'POST', { platforma: 'twitch' })
  const trip = ada.jar.get('__Host-droga')!
  for (const [name, value] of foe.jar) ada.jar.set(name, value)
  ada.jar.set('__Host-droga', trip)
  const state = new URL(adres).searchParams.get('state')
  const late = await ada.call(`/api/powrot/twitch?code=kod&state=${state}`)
  expect(late.headers.get('Location')).toContain('polaczenie=wygaslo')
  expect(sql.all('SELECT * FROM links')).toEqual([])
  expect(HOME).toMatch(/^https/)
})

test('odłączona platforma nie wpuszcza, gasi inne urządzenia i nie zakłada konta do końca miesiąca', async () => {
  const { visitor, sql, market } = server(),
    [ada, phone, bob] = [visitor(), visitor(), visitor()]
  const { id } = await play(ada, 'discord')
  await link(ada, 'twitch')
  await phone.enter('twitch')
  const { ja } = await part(ada, 'Twitch')
  expect(ja).toMatchObject({ id, platform: 'Discord' })
  expect(ja.links).toBeUndefined()
  // Ta przeglądarka gra dalej, a telefon zalogowany przez Twitcha już nie.
  expect((await account(ada)).id).toBe(id)
  expect(await account(phone)).toBeNull()
  expect((await visitor().enter('twitch')).back).toBe('/?logowanie=odlaczone&przez=twitch#cfd-gra')
  await play(bob, 'kick')
  expect((await link(bob, 'twitch')).back).toContain('polaczenie=odlaczone')
  // Ten sam gracz może ją podłączyć z powrotem.
  expect((await link(ada, 'twitch')).back).toContain('polaczenie=polaczone')
  await part(ada, 'Twitch')
  market.now = Date.parse('2027-01-01T00:01:00+01:00')
  expect((await visitor().enter('twitch')).back).toContain('logowanie=ok')
  expect(sql.all('SELECT id FROM players')).toHaveLength(3)
})

test('adres z odłączonej platformy też nie otwiera nowego konta w tej rundzie', async () => {
  const { visitor, people } = server(),
    ada = visitor(),
    me = 'https://discord.com/api/users/@me'
  await play(ada, 'kick')
  await link(ada, 'twitch')
  await part(ada, 'Twitch')
  people[me] = { ...people[me], id: '5', username: 'nowa', email: 'b@x.test' }
  expect((await visitor().enter('discord')).back).toContain('logowanie=odlaczone')
})

test('główną platformę odłączysz dopiero, gdy inna jest podłączona od 7 dni', async () => {
  const { visitor, people, market, sql } = server(),
    ada = visitor()
  const { id } = await play(ada, 'discord')
  expect(await part(ada, 'Discord')).toEqual({ powod: 'ostatnia' })
  expect(await part(ada, 'Kick')).toEqual({ powod: 'brak' })
  await link(ada, 'twitch')
  await ada.json('/api/konto/profil', 'POST', { platforma: 'Twitch', visible: true })
  expect(await part(ada, 'Discord')).toEqual({ powod: 'za-wczesnie' })
  market.now += 7 * DAY + 1
  const { ja } = await part(ada, 'Discord')
  expect(ja).toMatchObject({
    id,
    nick: 'ada',
    platform: 'Twitch',
    profile: { visible: true, channel: 'bob_live' },
  })
  expect(ja.links).toBeUndefined()
  expect((await visitor().enter('discord')).back).toContain('logowanie=odlaczone')
  // Nick zostaje ten sam, także po zalogowaniu i zmianie nazwy na Twitchu.
  const users = 'https://api.twitch.tv/helix/users',
    [bob] = (people[users] as { data: object[] }).data
  people[users] = { data: [{ ...bob, display_name: 'NowyBob' }] }
  const phone = visitor()
  expect((await phone.enter('twitch')).back).toContain('logowanie=ok')
  expect(await account(phone)).toMatchObject({ id, nick: 'ada' })
  expect(sql.all("SELECT kind FROM seals WHERE player = ? AND kind LIKE 'mail%'", id)).toEqual([
    { kind: 'mail' },
  ])
})

test('usunięcie konta i ban obejmują wszystkie podłączone platformy', async () => {
  const { visitor, market, room, sql } = server(),
    ada = visitor()
  await play(ada, 'discord')
  await link(ada, 'twitch')
  await link(ada, 'kick')
  await ada.json('/api/konto/', 'DELETE')
  for (const door of ['discord', 'twitch', 'kick'])
    expect((await visitor().enter(door)).back).toContain('logowanie=usuniete')
  for (const name of ['links', 'parted', 'seals', 'profiles'])
    expect(sql.all('SELECT * FROM ' + name)).toEqual([])
  market.now = Date.parse('2027-01-01T00:01:00+01:00')
  const back = visitor()
  const { id } = await play(back, 'discord')
  await link(back, 'twitch')
  // Po banie odłączona platforma i usunięte konto nie wracają przez rok.
  room.act(undefined, 'ban', { id, nick: 'ada', platform: 'Discord' })
  expect(room.banned(id)).toBe(true)
  await part(back, 'Twitch')
  await back.json('/api/konto/', 'DELETE')
  market.now += 200 * DAY
  expect((await visitor().enter('twitch')).back).toMatch(/logowanie=(odlaczone|usuniete)/)
  expect((await visitor().enter('discord')).back).toContain('logowanie=usuniete')
})

test('gracz sam wybiera, które profile widać, a plik z danymi pokazuje wszystkie', async () => {
  const { visitor } = server(),
    [ada, guest] = [visitor(), visitor()]
  const { id } = await play(ada, 'discord')
  await link(ada, 'twitch')
  await link(ada, 'youtube')
  const view = () => guest.json('/api/cfd/profil/' + id),
    show = (platforma: string, visible: boolean, channel?: string) =>
      ada.json('/api/konto/profil', 'POST', { platforma, visible, channel })
  expect(await view()).toEqual([])
  await show('Twitch', true)
  expect(await view()).toEqual([{ platform: 'Twitch', channel: 'bob_live' }])
  expect(await show('YouTube', true, 'https://evil.test')).toEqual({ powod: 'bledne' })
  await show('YouTube', true, '@testfilm')
  await show('Discord', true)
  expect(await view()).toEqual([
    { platform: 'Discord', channel: '175928847299117063' },
    { platform: 'Twitch', channel: 'bob_live' },
    { platform: 'YouTube', channel: 'testfilm' },
  ])
  await show('Twitch', false)
  expect((await view()).map(({ platform }: { platform: string }) => platform)).toEqual(['Discord', 'YouTube'])
  expect((await show('Kick', true)).powod).toBe('bledne')
  const data = await ada.json('/api/konto/dane')
  expect(
    data.polaczone.map((one: { platforma: string; numer: string }) => [one.platforma, one.numer]),
  ).toEqual([
    ['Twitch', '44'],
    ['YouTube', '9001'],
  ])
  expect(JSON.stringify(data)).not.toMatch(/x\.test|Prawdziwe/)
})
