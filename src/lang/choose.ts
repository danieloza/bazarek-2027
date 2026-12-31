import { flushSync } from 'react-dom'
import { calm } from '../glide'
import { known, language, tr, turn, type Lang } from '.'

const KEY = 'bazarek.jezyk'
// Wybór z tej karty idzie przed zapisanym, więc link po angielsku trzyma język także po powrocie z logowania.
function kept() {
  try {
    return sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY)
  } catch {
    return null
  }
}
// Kolejność: adres (?lang=en), wybór z tej przeglądarki, język przeglądarki. Kto nie ma u siebie polskiego, widzi
// angielski.
export function wanted(asked: string | null, saved: string | null, own: readonly string[]): Lang {
  if (known(asked)) return asked
  if (known(saved)) return saved
  const first = own.map((tag) => tag.slice(0, 2).toLowerCase()).find(known)
  return first ?? 'en'
}
// Strona /en to ta sama strona z angielskim opisem dla podglądów linków, więc też prosi o swój język.
const born = typeof document === 'undefined' ? 'pl' : document.documentElement.lang
const asked = () => new URLSearchParams(location.search).get('lang') ?? (born === 'pl' ? null : born)

// Karta przeglądarki, opis strony i czytniki ekranu też mówią w wybranym języku.
function dress() {
  document.documentElement.lang = language.view()
  document.title = tr('Bazarek 2.0 i gra CFD')
  const say = (name: string, text: string) =>
    document.querySelector(`meta[name='${name}'], meta[property='${name}']`)?.setAttribute('content', text)
  const story = tr(
    'Zagraj w CFD na prawdziwych kursach za fake money albo ułóż skład z czterech spółek i zrób swoją kartę gracza.',
  )
  say('description', story)
  say('og:description', story)
  say('og:title', document.title)
  say('og:locale', tr('pl_PL'))
}

// Przed pierwszym rysowaniem strony. Gdy słownik się nie wczyta, na przykład po nowym wdrożeniu, strona działa po
// polsku.
export async function listenIn() {
  const first = wanted(asked(), kept(), navigator.languages)
  if (known(asked()))
    try {
      sessionStorage.setItem(KEY, first)
    } catch {
      // Bez pamięci karty język wynika z adresu.
    }
  if (first === language.view()) return
  try {
    await turn(first)
    dress()
  } catch (error) {
    console.warn('Język:', error)
  }
}
// Stare napisy przechodzą w nowe, a zaznaczenie przesuwa się na wybrany przycisk. Przeglądarka robi to na dwóch
// obrazach strony, więc nic nie skacze, choć zmienia się każdy tekst.
let last: ViewTransition | undefined
function ease(change: () => void, buttons: HTMLElement[]) {
  if (!document.startViewTransition || document.hidden || calm()) return change()
  const mark = () =>
    buttons.forEach(({ style, ariaPressed }) =>
      style.setProperty('view-transition-name', ariaPressed === 'true' ? 'langs-mark' : 'none'),
    )
  mark()
  const move = (last = document.startViewTransition(() => {
    flushSync(change)
    mark()
  }))
  // Karta schowana w trakcie przerywa sam ruch, a język i tak jest już zmieniony.
  move.ready.catch(() => {})
  void move.finished.finally(() => {
    if (last === move) buttons.forEach(({ style }) => style.removeProperty('view-transition-name'))
  })
}
// Zmiana języka bez przeładowania. Adres z językiem idzie za wyborem, żeby odświeżenie go nie cofnęło.
export async function speak(next: Lang, buttons: HTMLElement[] = []) {
  if (next === language.view()) return
  await turn(next, (change) =>
    ease(() => {
      change()
      dress()
    }, buttons),
  )
  try {
    localStorage.setItem(KEY, next)
    sessionStorage.setItem(KEY, next)
  } catch {
    // Bez zapisu wybór działa do zamknięcia karty.
  }
  if (asked()) {
    const url = new URL(location.href)
    url.searchParams.set('lang', next)
    history.replaceState(history.state, '', url)
  }
}
