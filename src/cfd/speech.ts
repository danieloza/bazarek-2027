import type { ChatAct, ChatRefusal } from './wire'
import { tr, words } from '../lang'

export const LONG = 300
// Kolory nicków na ciemnym tle. Każdy gracz ma zawsze ten sam.
const inks = [
  ...['#ff8fa3', '#ffb35c', '#ffd84d', '#c9f25a', '#6fe39a', '#4fe0cf', '#6cc8ff'],
  ...['#9db4ff', '#c7a3ff', '#f49bff', '#ff9ad5', '#ffa98a', '#b9e07c', '#8ad8e8'],
]
export const inkOf = (id: number) => inks[(id * 5) % inks.length]
export const spell = (ms: number) =>
  ms < 90_000
    ? `${Math.ceil(ms / 1000)} s`
    : ms < 90 * 60_000
      ? `${Math.ceil(ms / 60_000)} min`
      : ms < 48 * 36e5
        ? tr`${Math.ceil(ms / 36e5)} godz.`
        : tr`${Math.ceil(ms / 864e5)} dni`
// Odliczanie do końca wyciszenia: 9:58, a przy dłuższym godziny albo dni.
export const countdown = (ms: number) => {
  const left = Math.max(0, Math.round(ms / 1000))
  return left < 3600 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : spell(ms)
}
// Dlaczego serwer odmówił. Zdania pasują do wpisu, prywatnej wiadomości i polecenia moderatora.
const reasons: Partial<Record<ChatRefusal | 'cisza-serwera', string>> = words({
  zaloguj: 'Sesja wygasła. Zaloguj się jeszcze raz.',
  warunki: 'Najpierw przyjmij warunki gry.',
  cisza: 'To konto nie może pisać na czacie.',
  ban: 'To konto ma bana na czacie.',
  pusto: 'Najpierw coś napisz.',
  get dlugie() {
    return tr`Zmieści się najwyżej ${LONG} znaków.`
  },
  linki: 'Linków tu nie wysyłamy.',
  slowa: 'Tych słów czat nie przepuści.',
  powtorka: 'Ten wpis już jest na czacie.',
  pelny: 'Na dzisiaj to już wszystko. Jutro można pisać dalej.',
  'nie-ma': 'Nie ma gracza z takim nickiem.',
  sam: 'To Twój własny nick.',
  mur: 'Ta osoba nie przyjmuje od Ciebie wiadomości.',
  'twoj-mur': 'Ta osoba jest u Ciebie zablokowana. Odblokuj ją, żeby napisać.',
  'nowe-osoby': 'Dzisiaj to już za dużo nowych rozmów. Można pisać do osób, które odpisały.',
  'nie-wolno': 'Tego gracza nie możesz ruszyć.',
  'bez-zmian': 'Nic się nie zmienia, już tak jest.',
  'cisza-serwera': 'Serwer nie odpowiada. Tekst czeka w polu.',
})
export const why = (powod: ChatRefusal | 'cisza-serwera', za?: number) =>
  powod === 'cisza' && za
    ? tr`To konto jest wyciszone jeszcze przez ${spell(za)}.`
    : powod === 'wolniej'
      ? tr`Za szybko. Spróbuj za ${spell(za ?? 1000)}.`
      : (reasons[powod] ?? tr('Nie udało się. Spróbuj jeszcze raz.'))
// Co zrobił moderator, bez form męskich i żeńskich. Nick gracza stoi na początku osobno.
export function deed({ what, t, until, pace = 0 }: ChatAct) {
  switch (what) {
    case 'ban':
      return tr('dostaje bana')
    case 'cisza':
      return tr`milczy przez ${spell((until ?? t) - t)}`
    case 'odban':
    case 'glos':
      return tr('znowu może pisać')
    case 'mod':
      return tr('jest teraz moderatorem czatu')
    case 'odmod':
      return tr('nie jest już moderatorem czatu')
    case 'czysc':
      return tr('Czat jest wyczyszczony')
    case 'wolno':
      return pace > 3000 ? tr`Tryb wolny: jeden wpis co ${spell(pace)}` : tr('Tryb wolny jest wyłączony')
  }
}
