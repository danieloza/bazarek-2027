import { sha256 } from './session'

// Logowanie przez cztery platformy. Z każdej bierzemy tylko stały numer konta, nick i, jeśli platforma ją podaje,
// datę założenia konta. Klucz dostępu służy do jednego odczytu i nigdzie nie zostaje.
export type Who = { channel?: string; subject: string; nick?: string; born?: number }
type Tokens = { access_token?: string; id_token?: string }
type Platform = {
  name: string
  login: string
  token: string
  scope: string
  // Dodatkowe zabezpieczenie kodu logowania. Twitch opisuje je tylko dla aplikacji bez serwera.
  pkce: boolean
  // Dodatkowe pola w adresie logowania.
  extra?: Record<string, string>
  who: (tokens: Tokens, id: string, ask: typeof fetch) => Promise<Who>
}
const json = async (answer: Response) => {
  if (!answer.ok) throw Error('Platforma odpowiedziała ' + answer.status)
  return (await answer.json()) as Record<string, unknown>
}
const plain = { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; GraCFD/1.0)' }
const bearer = ({ access_token }: Tokens) => ({ ...plain, Authorization: 'Bearer ' + access_token })

export const platforms: Record<string, Platform> = {
  discord: {
    name: 'Discord',
    login: 'https://discord.com/oauth2/authorize',
    token: 'https://discord.com/api/oauth2/token',
    scope: 'identify',
    pkce: true,
    async who(tokens, _, ask) {
      const me = await json(await ask('https://discord.com/api/users/@me', { headers: bearer(tokens) }))
      // W numerze konta Discorda jest zapisana chwila jego założenia.
      const born = Number(BigInt(String(me.id)) >> 22n) + 1_420_070_400_000
      return { subject: String(me.id), nick: String(me.username), born }
    },
  },
  twitch: {
    name: 'Twitch',
    login: 'https://id.twitch.tv/oauth2/authorize',
    token: 'https://id.twitch.tv/oauth2/token',
    scope: '',
    pkce: false,
    async who(tokens, id, ask) {
      const { data } = await json(
        await ask('https://api.twitch.tv/helix/users', { headers: { ...bearer(tokens), 'Client-Id': id } }),
      )
      const [me] = data as { id: string; login?: string; display_name: string; created_at: string }[]
      return {
        subject: me.id,
        channel: me.login,
        nick: me.display_name,
        born: Date.parse(me.created_at) || undefined,
      }
    },
  },
  kick: {
    name: 'Kick',
    login: 'https://id.kick.com/oauth/authorize',
    token: 'https://id.kick.com/oauth/token',
    scope: 'user:read',
    pkce: true,
    async who(tokens, _, ask) {
      const { data } = await json(
        await ask('https://api.kick.com/public/v1/users', { headers: bearer(tokens) }),
      )
      // Odpowiedź zawiera też e-mail. Nie czytamy go i nie zapisujemy.
      const [me] = data as { user_id: number; name: string }[]
      return { subject: String(me.user_id), channel: me.name, nick: me.name }
    },
  },
  youtube: {
    name: 'YouTube',
    login: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    // Bierzemy sam numer konta Google. Nazwa kanału wymagałaby zgody na odczyt YouTube, więc nick gracz wybiera sam.
    // Google każe prosić także o profil, ale imienia i zdjęcia nie czytamy.
    scope: 'openid profile',
    pkce: true,
    extra: { prompt: 'select_account' },
    async who({ id_token = '' }, id) {
      // Token przyszedł prosto od Google, po szyfrowanym połączeniu, więc podpisu nie trzeba sprawdzać osobno.
      const body = JSON.parse(atob(id_token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))) as {
        sub: string
        aud: string
        iss: string
      }
      if (body.aud !== id || !/^(https:\/\/)?accounts\.google\.com$/.test(body.iss)) throw Error('Obcy token')
      return { subject: body.sub }
    },
  },
}
export type Keys = Record<string, { id: string; secret: string }>
// Klucze platform z ustawień serwera. Platforma bez kluczy nie pokazuje się na stronie.
export const keysOf = (env: Record<string, unknown>): Keys =>
  Object.fromEntries(
    Object.keys(platforms).flatMap((key) => {
      const [id, secret] = ['ID', 'SECRET'].map((end) => env[`${key.toUpperCase()}_${end}`])
      return typeof id === 'string' && typeof secret === 'string' && id && secret
        ? [[key, { id, secret }]]
        : []
    }),
  )

export async function loginUrl(key: string, id: string, back: string, state: string, verifier: string) {
  const { login, scope, extra, pkce } = platforms[key]
  const query = new URLSearchParams({
    ...{ response_type: 'code', client_id: id, redirect_uri: back, scope, state },
    ...(pkce && { code_challenge: await sha256(verifier), code_challenge_method: 'S256' }),
    ...extra,
  })
  return `${login}?${query}`
}
export async function whoIs(
  key: string,
  { id, secret }: Keys[string],
  { code, back, verifier }: { code: string; back: string; verifier: string },
  ask: typeof fetch,
) {
  const answer = await ask(platforms[key].token, {
    method: 'POST',
    headers: { ...plain, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      ...{ grant_type: 'authorization_code', client_id: id, client_secret: secret },
      ...{ code, redirect_uri: back },
      ...(platforms[key].pkce && { code_verifier: verifier }),
    }),
    signal: AbortSignal.timeout(9000),
  })
  const who = await platforms[key].who((await json(answer)) as Tokens, id, ask)
  if (!who.subject || who.subject === 'undefined') throw Error('Platforma nie podała numeru konta')
  return who
}
