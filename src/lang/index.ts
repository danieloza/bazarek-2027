// Język strony. Kluczem tłumaczenia jest polski tekst z kodu, więc polska wersja nie potrzebuje słownika, a tekst
// bez tłumaczenia zostaje po polsku, zamiast zniknąć. Nowy język to plik obok en.ts i jeden wpis w `books`.
export type Book = Record<string, string>
const books = {
  pl: undefined,
  en: () => import('./en'),
} satisfies Record<string, (() => Promise<{ default: Book }>) | undefined>
export type Lang = keyof typeof books
export const langs = Object.keys(books) as Lang[]
// Każdy język przedstawia się po swojemu.
export const names: Record<Lang, string> = { pl: 'Polski', en: 'English' }
export const known = (value?: string | null): value is Lang => !!value && Object.hasOwn(books, value)

let lang: Lang = 'pl',
  book: Book = {}
const listeners = new Set<() => void>()
// Wczytuje słownik i zmienia język. Sama zmiana nie czeka na sieć, więc `show` może ją pokazać płynnie.
// Wybór języka i jego pamięć są w choose.ts, bo serwer gry ich nie ma.
export async function turn(next: Lang, show = (change: () => void) => change()) {
  const read: Book = (await books[next]?.())?.default ?? {}
  show(() => {
    book = read
    lang = next
    listeners.forEach((notify) => notify())
  })
}
export const language = {
  view: () => lang,
  subscribe(notify: () => void) {
    listeners.add(notify)
    return () => void listeners.delete(notify)
  },
}
// Zapis liczb, dat i nazw krajów w języku strony.
const locales: Record<Lang, string> = { pl: 'pl-PL', en: 'en-US' }
export const locale = () => locales[lang]
// Kopia narzędzia z Intl dla każdego języka. Tworzenie ich przy każdej liczbie byłoby za wolne.
export function local<T>(make: (locale: string) => T) {
  const kept = new Map<Lang, T>()
  return () => {
    if (!kept.has(lang)) kept.set(lang, make(locale()))
    return kept.get(lang)!
  }
}

// Nazwa miesiąca w środku zdania: po polsku mała litera, po angielsku zawsze wielka.
export const inline = (name: string) => (lang === 'pl' ? name.toLowerCase() : name)
// Miejsce w rankingu: polskie „7.” i angielskie „#7”.
export const ordinal = (n: number) => (lang === 'pl' ? `${n}.` : `#${n}`)
// Serwis TradingView w języku strony.
export const tradingView = () => `https://${lang === 'pl' ? 'pl' : 'www'}.tradingview.com`

// Tekst, który jest też identyfikatorem. Zostaje po polsku, a tłumaczy go dopiero tr() w miejscu, w którym go widać.
export const later = <T>(value: T) => value

// Znaki liczb w języku strony: polskie „10 000,50” i angielskie „10,000.50”.
export const marks = local((locale) => {
  const of = Object.fromEntries(
    new Intl.NumberFormat(locale, { useGrouping: true })
      .formatToParts(12345.6)
      .map(({ type, value }) => [type, value]),
  )
  return { group: of.group, point: of.decimal }
})
// Ułamek z kodu, na przykład „2.5”, zapisany po ludzku.
export const point = (n: number | string) => String(n).replace('.', marks().point)

const fill = (text: string, values: unknown[]) =>
  values.length ? text.replace(/\{(\d+)\}/g, (_, i: string) => String(values[Number(i)])) : text
export const keyOf = (parts: readonly string[]) => parts.reduce((text, part, i) => `${text}{${i - 1}}${part}`)
// Tekst w języku strony: tr('Zamknij') albo tr`Zostało ${n} pozycji`, czyli klucz „Zostało {0} pozycji”.
export function tr(text: string): string
export function tr(parts: TemplateStringsArray, ...values: unknown[]): string
export function tr(text: string | TemplateStringsArray, ...values: unknown[]) {
  const key = typeof text === 'string' ? text : keyOf(text)
  return fill(book[key] ?? key, values)
}
// Tabela tekstów z początku pliku. Powstaje raz, a każde czytanie daje tekst w obecnym języku. Zdanie z liczbą
// w środku ma w tabeli własne `get`.
export function words<T>(table: T, ...only: string[]): T {
  if (!table || typeof table !== 'object' || '$$typeof' in table) return table
  for (const [key, { value }] of Object.entries(Object.getOwnPropertyDescriptors(table)))
    if (typeof value === 'string') {
      if (only.length && !only.includes(key)) continue
      Object.defineProperty(table, key, { enumerable: true, configurable: true, get: () => tr(value) })
    } else words(value, ...only)
  return table
}
