import { load, platforms, store, type Entry } from './model'

// Do usunięcia, gdy serwer zacznie logować przez platformy i zapisywać składy.
export const local =
  'Logowanie przez platformy włączymy przed startem. Do tego czasu konto i skład zapisują się tylko w tej przeglądarce.'

// Konto na Bazarku. Zakłada je pierwsze wejście przez platformę i zostaje z nią na stałe.
export type Account = { provider: string; since: string }

export function savedAccount(): Account | null {
  const saved = load<Account | null>('account', null)
  if (saved && platforms.includes(saved.provider)) return saved
  // Starsze wersje pamiętały tylko ostatnie logowanie i właściciela składu.
  const entry = load<Entry | null>('entry', null)
  const provider = entry?.provider ?? load('provider', '')
  return platforms.includes(provider) ? { provider, since: entry?.lockedAt ?? '' } : null
}
// Drugie konto nie powstanie, nawet gdy pierwsze założyła przed chwilą inna karta.
export function register(provider: string): Account {
  const account = savedAccount() ?? { provider, since: new Date().toISOString() }
  store('account', account)
  return account
}
