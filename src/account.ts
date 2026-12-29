import { demo, VISITOR } from './demo'
import { live } from './konto'
import { load, platforms, store, type Entry } from './model'
import { later } from './lang'

export const local = demo
  ? later(
      'Grasz jako gość, więc konto nie jest potrzebne, a wszystko zapisuje się tylko w tej karcie przeglądarki.',
    )
  : live
    ? later(
        'Logujesz się na stronie platformy, więc hasła nie widzimy. Skład zapisuje się tylko w tej przeglądarce, a rachunek z gry CFD na serwerze.',
      )
    : later(
        'Strona nie łączy się z platformami i nie prosi o hasło, a konto i skład zapisują się tylko w tej przeglądarce.',
      )

// Konto na Bazarku. Zakłada je pierwsze wejście przez platformę i zostaje z nią na stałe.
export type Account = { provider: string; since: string }

export function savedAccount(): Account | null {
  if (demo) return { provider: VISITOR, since: '' }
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
