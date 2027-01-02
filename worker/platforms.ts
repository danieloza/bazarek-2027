import { sha256 } from './session'

// Logowanie przez pięć platform. Z każdej bierzemy tylko stały numer konta, nick i, jeśli platforma ją podaje,
// datę założenia konta. Klucz dostępu służy do jednego odczytu i nigdzie nie zostaje.
// Z adresu e-mail (mail) router robi z niego skrót, żeby jedna osoba miała jedno konto, a sam adres nigdzie nie zostaje.
export type Who = { channel?: string; subject: string; nick?: string; born?: number; mail?: string }
type Tokens = { access_token?: string; id_token?: string }
type Platform = {
  name: string
  login: string
  token: string
  scope: string
  // Dodatkowe zabezpieczenie kodu logowania. Twitch opisuje je tylko dla aplikacji bez serwera.
  pkce: boolean
  // Czy bez potwierdzonego adresu e-mail nie da się założyć konta. Kick nie mówi, czy adres jest potwierdzony, więc
  // jego adres nikomu nie zamyka drogi: inaczej ktoś mógłby wpisać tam cudzy.
  strict: boolean
  // Klucze aplikacji idą w nagłówku, a nie w treści zapytania.
  basic?: true
  // Dodatkowe pola w adresie logowania.
  extra?: Record<string, string>
  // To samo przy podłączaniu do konta w grze. Platforma ma wtedy zapytać, o które konto chodzi.
  linking?: Record<string, string>
  who: (tokens: Tokens, id: string, ask: typeof fetch) => Promise<Who>
}
const json = async (answer: Response) => {
  if (!answer.ok) throw Error('Platforma odpowiedziała ' + answer.status)
  return (await answer.json()) as Record<string, unknown>
}
const textOf = (value: unknown) => (typeof value === 'string' && value ? value : undefined)
// Jeden adres w kilku zapisach to dalej jedna skrzynka: wielkość liter, dopisek po plusie, a w Gmailu także kropki.
export function mailbox(mail?: string) {
  const [, name, host] = /^\s*([^@\s]+)@([^@\s]+)\s*$/.exec(mail?.toLowerCase() ?? '') ?? []
  if (!name) return
  const short = name.replace(/(?!^)\+.*$/, '')
  return /^(gmail|googlemail)\.com$/.test(host)
    ? short.replaceAll('.', '') + '@gmail.com'
    : short + '@' + host
}
// Łącze, z którego ktoś przychodzi. W IPv6 jedno łącze to cała pula, a jej początek to cztery pierwsze grupy.
export function netOf(ip: string | null) {
  if (!ip?.includes(':')) return ip || undefined
  const [head, tail] = ip.split('::').map((part) => part.split(':').filter(Boolean)),
    gap = tail ? Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0') : []
  return [...head, ...gap, ...(tail ?? [])]
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(':')
}
const plain = { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; GraCFD/1.0)' }
const bearer = ({ access_token }: Tokens) => ({ ...plain, Authorization: 'Bearer ' + access_token })

export const platforms: Record<string, Platform> = {
  discord: {
    name: 'Discord',
    login: 'https://discord.com/oauth2/authorize',
    token: 'https://discord.com/api/oauth2/token',
    scope: 'identify email',
    pkce: true,
    strict: true,
    async who(tokens, _, ask) {
      const me = await json(await ask('https://discord.com/api/users/@me', { headers: bearer(tokens) }))
      // W numerze konta Discorda jest zapisana chwila jego założenia.
      const born = Number(BigInt(String(me.id)) >> 22n) + 1_420_070_400_000
      const mail = me.verified === true ? textOf(me.email) : undefined
      return { subject: String(me.id), nick: String(me.username), born, mail }
    },
  },
  twitch: {
    name: 'Twitch',
    login: 'https://id.twitch.tv/oauth2/authorize',
    token: 'https://id.twitch.tv/oauth2/token',
    scope: 'user:read:email',
    pkce: false,
    strict: true,
    linking: { force_verify: 'true' },
    async who(tokens, id, ask) {
      const { data } = await json(
        await ask('https://api.twitch.tv/helix/users', { headers: { ...bearer(tokens), 'Client-Id': id } }),
      )
      const [me] = data as Record<'id' | 'login' | 'display_name' | 'created_at' | 'email', string>[]
      return {
        subject: me.id,
        channel: me.login,
        nick: me.display_name,
        born: Date.parse(me.created_at) || undefined,
        // Twitch podaje tylko potwierdzony adres.
        mail: textOf(me.email),
      }
    },
  },
  kick: {
    name: 'Kick',
    login: 'https://id.kick.com/oauth/authorize',
    token: 'https://id.kick.com/oauth/token',
    scope: 'user:read',
    pkce: true,
    strict: false,
    async who(tokens, _, ask) {
      const { data } = await json(
        await ask('https://api.kick.com/public/v1/users', { headers: bearer(tokens) }),
      )
      const [me] = data as { user_id: number; name: string; email?: string }[]
      return { subject: String(me.user_id), channel: me.name, nick: me.name, mail: textOf(me.email) }
    },
  },
  youtube: {
    name: 'YouTube',
    login: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    // Bierzemy sam numer konta Google. Nazwa kanału wymagałaby zgody na odczyt YouTube, więc nick gracz wybiera sam.
    // O imię i zdjęcie nie prosimy.
    scope: 'openid email',
    pkce: true,
    strict: true,
    extra: { prompt: 'select_account' },
    async who({ id_token = '' }, id) {
      // Token przyszedł prosto od Google, po szyfrowanym połączeniu, więc podpisu nie trzeba sprawdzać osobno.
      const body = JSON.parse(atob(id_token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))) as {
        sub: string
        aud: string
        iss: string
        email?: string
        email_verified?: boolean | string
      }
      if (body.aud !== id || !/^(https:\/\/)?accounts\.google\.com$/.test(body.iss)) throw Error('Obcy token')
      return {
        subject: body.sub,
        mail: String(body.email_verified) === 'true' ? textOf(body.email) : undefined,
      }
    },
  },
  // Dawny Twitter. Odczyt profilu jest płatny (docs/cfd-liga.md), więc pytamy raz na logowanie i o nic więcej.
  x: {
    name: 'X',
    login: 'https://x.com/i/oauth2/authorize',
    token: 'https://api.x.com/2/oauth2/token',
    // Bez zgody na czytanie wpisów X nie oddaje nawet samego profilu.
    scope: 'tweet.read users.read users.email',
    pkce: true,
    strict: true,
    basic: true,
    async who(tokens, _, ask) {
      const { data } = await json(
        await ask('https://api.x.com/2/users/me?user.fields=created_at,confirmed_email', {
          headers: bearer(tokens),
        }),
      )
      const me = data as Record<'id' | 'username' | 'created_at' | 'confirmed_email', string>
      // Nazwa wyświetlana to często imię i nazwisko, więc bierzemy tylko tę z małpą.
      return {
        subject: me.id,
        channel: me.username,
        nick: me.username,
        born: Date.parse(me.created_at) || undefined,
        mail: textOf(me.confirmed_email),
      }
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

export async function loginUrl(
  key: string,
  id: string,
  { back, state, verifier, link }: { back: string; state: string; verifier: string; link?: unknown },
) {
  const { login, scope, extra, linking, pkce } = platforms[key]
  const query = new URLSearchParams({
    ...{ response_type: 'code', client_id: id, redirect_uri: back, scope, state },
    ...(pkce && { code_challenge: await sha256(verifier), code_challenge_method: 'S256' }),
    ...extra,
    ...(link ? linking : undefined),
  })
  return `${login}?${query}`
}
export async function whoIs(
  key: string,
  { id, secret }: Keys[string],
  { code, back, verifier }: { code: string; back: string; verifier: string },
  ask: typeof fetch,
) {
  const { token, pkce, basic } = platforms[key]
  const answer = await ask(token, {
    method: 'POST',
    headers: {
      ...{ ...plain, 'Content-Type': 'application/x-www-form-urlencoded' },
      ...(basic && { Authorization: 'Basic ' + btoa([id, secret].map(encodeURIComponent).join(':')) }),
    },
    body: new URLSearchParams({
      ...{ grant_type: 'authorization_code', code, redirect_uri: back },
      ...(!basic && { client_id: id, client_secret: secret }),
      ...(pkce && { code_verifier: verifier }),
    }),
    signal: AbortSignal.timeout(9000),
  })
  const who = await platforms[key].who((await json(answer)) as Tokens, id, ask)
  if (!who.subject || who.subject === 'undefined') throw Error('Platforma nie podała numeru konta')
  return who
}
