// Tryb gościa z linku (?demo=true): cała strona i gra CFD od razu, bez konta. Parametr niczego nie odblokowuje,
// tylko zabiera. W tym trybie strona nie pyta serwera gry o konto, ranking ani czat (konto.ts), a skład i rachunek
// trzyma w pamięci tej jednej karty przeglądarki (model.ts). Każda karta to więc osobny gość, a konto osoby
// zalogowanej w tej samej przeglądarce zostaje nietknięte.
export const demo =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('demo') === 'true'
// Nick i „platforma” gościa. Jedno słowo w każdym języku, bo pod nickiem zapisuje się rachunek.
export const VISITOR = 'Demo'
// Byk na stronie głównej. Gość z portfolio widzi autora strony.
export const BULL = demo ? './bull-demo.webp' : './bull.webp'
export const DEMO_STORE = 'bazarek.demo.'

const SINCE = DEMO_STORE + 'od'
const DAY = 864e5
// Po resecie i wyjściu strona zapisałaby jeszcze stan sprzed chwili, gdy się zamyka.
let over = false
export const closing = () => over
function forget() {
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith(DEMO_STORE)) sessionStorage.removeItem(key)
  } catch {
    // Bez pamięci karty nie ma czego kasować.
  }
}
// Zamknięta karta zapomina wszystko sama, a zostawiona otwarta po dobie.
if (demo)
  try {
    const since = Number(sessionStorage.getItem(SINCE))
    if (!(Date.now() - since < DAY)) {
      forget()
      sessionStorage.setItem(SINCE, String(Date.now()))
    }
  } catch {
    // Gra działa i bez zapisu, tylko odświeżenie zaczyna ją od nowa.
  }

// Link z portfolio (?demo=true#cfd) ma prowadzić prosto do gry.
export function direct() {
  if (demo && location.hash === '#cfd') history.replaceState(history.state, '', '#cfd-gra')
  return location.hash
}
export function resetDemo() {
  over = true
  forget()
  location.reload()
}
// Ta sama strona bez trybu gościa. Kto był zalogowany, wraca na swoje konto.
export function leaveDemo(place = '') {
  over = true
  forget()
  const url = new URL(location.href)
  url.searchParams.delete('demo')
  url.hash = place
  location.assign(url)
}
