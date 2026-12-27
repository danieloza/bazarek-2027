import type { Arena } from '../worker/arena'
import type { Game } from '../worker/router'
import type { world } from './serwer.base'

// Otoczenie serwera w testach: ustawienia, gra na bazie w pamięci i cztery podstawione platformy.
export const env = {
  ...{ SESJA: 'sekret', NADZOR: 'haslo', DANE: 'https://kursy.test/api/' },
  ...{ DISCORD_ID: 'd-id', DISCORD_SECRET: 'd-tajne', TWITCH_ID: 't-id', TWITCH_SECRET: 't-tajne' },
  ...{ KICK_ID: 'k-id', KICK_SECRET: 'k-tajne', YOUTUBE_ID: 'y-id', YOUTUBE_SECRET: 'y-tajne' },
}
const token = (body: object) => `x.${Buffer.from(JSON.stringify(body)).toString('base64url')}.y`

export function around(w: ReturnType<typeof world>) {
  const game = new Proxy({} as Game, {
      get:
        (_, name: keyof Arena) =>
        async (...values: unknown[]) =>
          (w.arena[name] as (...values: unknown[]) => unknown)(...values),
    }),
    asked: { url: string; body: Record<string, string>; headers: Headers }[] = [],
    people: Record<string, object> = {
      'https://discord.com/api/users/@me': { id: '175928847299117063', username: 'ada', email: 'a@x.test' },
      'https://api.twitch.tv/helix/users': {
        data: [{ id: '44', display_name: 'BobTV', created_at: '2013-06-03T19:12:02Z', email: 'b@x.test' }],
      },
      'https://api.kick.com/public/v1/users': { data: [{ user_id: 77, name: 'cyd', email: 'c@x.test' }] },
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
      }),
    })
  }) as typeof fetch
  return { game, ask, asked, people, breakIt: () => void (broken = true) }
}
