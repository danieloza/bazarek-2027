import { expect } from '@playwright/test'
import type { ChatNews } from '../src/cfd/wire'
import type { Arena } from '../worker/arena'
import { minds, sift } from '../worker/judge'
import { Room } from '../worker/room'
import { handle, type Chat, type Game } from '../worker/router'
import { memory, world } from './serwer.base'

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
    // Podstawiony agent AI: co powie każdy z dwóch modeli, o co je zapytano i na co mają poczekać.
    mind = {
      ...{ says: ['nie-wiem', 'nie-wiem'], rule: 'nekanie', gate: Promise.resolve() as Promise<unknown> },
      asked: [] as { model: string; input: object }[],
      think: async (model: string, input: object): Promise<unknown> => {
        mind.asked.push({ model, input })
        await mind.gate
        return { response: { rule: mind.rule, decision: mind.says[minds.indexOf(model)] } }
      },
    },
    chat = new Proxy({} as Chat, {
      get:
        (_, name: keyof Room | 'join') =>
        async (...values: unknown[]) => {
          if (name === 'join') {
            joined.push(values[0] as number | undefined)
            return new Response('lacze')
          }
          const answer = (room[name] as (...values: unknown[]) => unknown)(...values)
          // Na serwerze robi to budzik (worker/index.ts), więc odpowiedź nie czeka na agenta.
          if (name === 'complain' || name === 'report') void sift(room, mind.think)
          return answer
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
  return { game, chat, room, mind, windows, joined, ask, asked, people, breakIt: () => void (broken = true) }
}

// Prawdziwy router i prawdziwa gra na bazie w pamięci. Podstawione są tylko platformy.
export const HOME = 'https://gra.test'
export function server({ settings = env as Record<string, string> } = {}) {
  const w = world(),
    { game, chat, room, mind, ask, asked, people, breakIt } = around(w)
  // Przeglądarka z ciasteczkami.
  function visitor() {
    const jar = new Map<string, string>()
    const call = async (
      path: string,
      method = 'GET',
      body?: unknown,
      headers: Record<string, string> = {},
    ) => {
      const request = new Request(HOME + path, {
        method,
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        headers: {
          ...(method !== 'GET' && { Origin: HOME }),
          Cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; '),
          ...headers,
        },
      })
      const answer = await handle(request, settings as typeof env, game, chat, ask, w.market.now)
      for (const line of answer.headers.getSetCookie()) {
        const [, name, value] = /^([^=]+)=([^;]*)/.exec(line)!
        expect(line).toMatch(/HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/)
        if (value) jar.set(name, value)
        else jar.delete(name)
      }
      return answer
    }
    const json = async (...args: Parameters<typeof call>) => (await call(...args)).json()
    const enter = async (platform: string, place = '#cfd-gra') => {
      const out = await call(`/api/wejscie/${platform}?dalej=${encodeURIComponent(place)}`),
        url = new URL(out.headers.get('Location')!)
      const back = await call(`/api/powrot/${platform}?code=kod&state=${url.searchParams.get('state')}`)
      return { url, back: back.headers.get('Location') }
    }
    return { jar, call, json, enter }
  }
  return { ...w, room, mind, asked, people, visitor, breakIt }
}
