import type { ChatNews } from '../src/cfd/wire'
import type { Arena } from '../worker/arena'
import { Room } from '../worker/room'
import type { Chat, Game } from '../worker/router'
import { memory, type world } from './serwer.base'

// Otoczenie serwera w testach: ustawienia, gra na bazie w pamięci i pięć podstawionych platform.
export const env = {
  ...{ SESJA: 'sekret', NADZOR: 'haslo', DANE: 'https://kursy.test/api/' },
  ...{ DISCORD_ID: 'd-id', DISCORD_SECRET: 'd-tajne', TWITCH_ID: 't-id', TWITCH_SECRET: 't-tajne' },
  ...{ KICK_ID: 'k-id', KICK_SECRET: 'k-tajne', YOUTUBE_ID: 'y-id', YOUTUBE_SECRET: 'y-tajne' },
  ...{ X_ID: 'x-id', X_SECRET: 'x/tajne' },
}
const token = (body: object) => `x.${Buffer.from(JSON.stringify(body)).toString('base64url')}.y`

export function around(w: ReturnType<typeof world>) {
  const game = new Proxy({} as Game, {
      get:
        (_, name: keyof Arena) =>
        async (...values: unknown[]) =>
          (w.arena[name] as (...values: unknown[]) => unknown)(...values),
    }),
    // Otwarte okna czatu i to, kto do nich wszedł.
    windows = new Set<(news: ChatNews) => void>(),
    room = new Room(
      memory(),
      // Prywatne idzie tylko do okien wymienionych graczy. Okno strony w testach należy do gracza 1.
      (news, to) =>
        windows.forEach((hear) => (!to || to.includes((hear as { who?: number }).who ?? 1)) && hear(news)),
      () => w.market.now,
    ),
    joined: (number | undefined)[] = [],
    chat = new Proxy({} as Chat, {
      get:
        (_, name: keyof Room | 'join') =>
        async (...values: unknown[]) => {
          if (name !== 'join') return (room[name] as (...values: unknown[]) => unknown)(...values)
          joined.push(values[0] as number | undefined)
          return new Response('lacze')
        },
    }),
    asked: { url: string; body: Record<string, string>; headers: Headers }[] = [],
    people: Record<string, object> = {
      'https://discord.com/api/users/@me': {
        ...{ id: '175928847299117063', username: 'ada', email: 'a@x.test', verified: true },
      },
      'https://api.twitch.tv/helix/users': {
        data: [
          {
            id: '44',
            login: 'bob_live',
            display_name: 'BobTV',
            created_at: '2013-06-03T19:12:02Z',
            email: 'b@x.test',
          },
        ],
      },
      'https://api.kick.com/public/v1/users': { data: [{ user_id: 77, name: 'cyd', email: 'c@x.test' }] },
      'https://api.x.com/2/users/me?user.fields=created_at,confirmed_email': {
        data: {
          ...{ id: '12', username: 'ela_gra', name: 'Prawdziwe Imię', confirmed_email: 'e@x.test' },
          created_at: '2013-12-14T04:35:55.000Z',
        },
      },
    }
  let broken = false
  const ask = (async (address: string, init: RequestInit = {}) => {
    const body = Object.fromEntries(new URLSearchParams(String(init.body ?? '')))
    asked.push({ url: String(address), body, headers: new Headers(init.headers) })
    if (broken) return new Response('{}', { status: 400 })
    if (people[address]) return Response.json(people[address])
    if (address.startsWith('https://kursy.test/')) return Response.json({ quotes: {} })
    return Response.json({
      access_token: 'klucz',
      id_token: token({
        sub: '9001',
        aud: 'y-id',
        iss: 'https://accounts.google.com',
        name: 'Prawdziwe Imię',
        email: 'd@x.test',
        email_verified: true,
      }),
    })
  }) as typeof fetch
  return { game, chat, room, windows, joined, ask, asked, people, breakIt: () => void (broken = true) }
}
