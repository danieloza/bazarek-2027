// Podpisane ciasteczka. Serwer nie zapisuje sesji: ciasteczko niesie numer gracza i numer sesji, a podpis pilnuje,
// żeby nikt ich nie zmienił.
const text = new TextEncoder()
export const code = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
const decode = (value: string) =>
  Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
export const random = (size = 32) => code(crypto.getRandomValues(new Uint8Array(size)))
export const sha256 = async (value: string) =>
  code(new Uint8Array(await crypto.subtle.digest('SHA-256', text.encode(value))))

const keyOf = (secret: string) =>
  crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])
export const stamp = async (secret: string, value: string) =>
  code(new Uint8Array(await crypto.subtle.sign('HMAC', await keyOf(secret), text.encode(value))))

// what oddziela ciasteczka: podpisu z jednego nie da się użyć w drugim.
export async function seal(secret: string, what: string, value: unknown, until: number) {
  const body = code(text.encode(JSON.stringify([value, until])))
  return body + '.' + (await stamp(secret, what + '.' + body))
}
export async function unseal<T>(secret: string, what: string, sealed: string | undefined, now: number) {
  const [body, mark, rest] = (sealed ?? '').split('.')
  if (!body || !mark || rest !== undefined) return
  try {
    const good = await crypto.subtle.verify(
      'HMAC',
      await keyOf(secret),
      decode(mark),
      text.encode(what + '.' + body),
    )
    if (!good) return
    const [value, until] = JSON.parse(new TextDecoder().decode(decode(body))) as [T, number]
    return until > now ? value : undefined
  } catch {
    return
  }
}

export const cookieOf = (request: Request, name: string) =>
  (request.headers.get('Cookie') ?? '')
    .split(/;\s*/)
    .find((part) => part.startsWith(name + '='))
    ?.slice(name.length + 1)
// Na zwykłym http działa tylko próbny serwer na komputerze.
export const cookie = (name: string, value: string, seconds: number, safe: boolean) =>
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${safe ? '; Secure' : ''}`
