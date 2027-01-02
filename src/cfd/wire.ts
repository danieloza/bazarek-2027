import type { Account, Closed, Entry, Event, Order, Position } from './ledger'
import { tr } from '../lang'

// Rośnie, gdy zmieniają się warunki gry. Kto przyjął starsze, czyta je jeszcze raz, a jego rachunek zostaje.
export const RULES = 8
// Pod taką nazwą gra ktoś bez konta. Jego rachunek jest tylko w przeglądarce i nie wchodzi do rankingu.
export const GUEST = 'Gość'
// Nick na ekranie. Gość bez konta nazywa się w języku strony, a reszta tak, jak się nazwała.
export const nameOf = (nick: string) => (nick === GUEST ? tr(GUEST) : nick)

// O czym strona rozmawia z serwerem gry. Przeglądarka wysyła same polecenia. Cenę, czas i wynik ustala serwer.
export type Change = { sl?: number | null; tp?: number | null; trail?: number | null }
export type Step =
  | { kind: 'open'; order: Order }
  | { kind: 'place'; order: Order; price: number }
  | { kind: 'close'; id: string; part?: number }
  // null wyłącza stop loss albo take profit.
  | { kind: 'guard'; id: string; change: Change }
  | { kind: 'shift'; id: string; price: number }
  | { kind: 'cancel'; id: string }
// Wszystko, co strona może wysłać. check prosi serwer, żeby od razu sprawdził cenę jednej pozycji albo zlecenia.
export type Command = Step | { kind: 'again' } | { kind: 'check'; id: string }
// Polecenia, które potrzebują ceny. Reszta zmienia tylko to, co już jest na rachunku.
export const isDeal = ({ kind }: Pick<Command, 'kind'>) => /^(open|close|place)$/.test(kind)
// Polecenie, które czeka na pierwszy kurs po kliknięciu. due to najwcześniejsza chwila gry, w której się wykona.
export type Waiting = { n: string; step: Step; asset: string; at: number; due: number }

// Dlaczego serwer nie wykonał polecenia.
export type Refusal =
  | 'warunki' // gracz nie przyjął obecnych warunków
  | 'srodki' // za mało wolnych środków
  | 'zamkniete' // giełda jest zamknięta
  | 'pozniej' // sesja właśnie się skończyła, a ostatnie kursy jeszcze nie dotarły
  | 'gielda' // źródło kursów nie odpowiada
  | 'stoi' // ostatnia transakcja jest daleko od obecnych ofert
  | 'brak' // nie ma już takiej pozycji ani zlecenia
  | 'limit' // za dużo pozycji, zleceń albo poleceń naraz
  | 'bledne' // tego polecenia serwer nie rozumie
  | 'usuniete' // konto usunięte w tej rundzie

// Zdarzenie na rachunku, o którym strona robi powiadomienie.
export type News =
  | Event
  | { kind: 'open'; trade: Position }
  | { kind: 'lost'; step: Step; asset: string; t: number; why: Refusal }

// Rachunek gracza. closed to tylko ruchy, których strona jeszcze nie zna, od najnowszego.
export type Mine = {
  version: number
  account: Account
  // Ile zamkniętych ruchów ma cała runda.
  closed: number
  wait: Waiting[]
  news: News[]
  // Wynik z poprzedniej rundy, jeśli gracz w niej grał. ranked: czy miał w niej miejsce w rankingu.
  past?: { round: string; value: number; trades: number; tries: number; out?: number; ranked: boolean }
}
// Konto z innej platformy, przez które gracz też wchodzi do gry. Główne, od którego jest znak przy nicku, opisują
// platform i profile w Me.
export type Link = { platform: string; channel?: string; visible: boolean; at: number }
// Tyle musi być podłączona inna platforma, zanim da się odłączyć główną. Kto przejmie czyjeś konto na jednej
// platformie, nie wyrzuci więc właściciela od razu, a właściciel ma czas odłączyć obcą.
export const SETTLE = 7 * 864e5
export type Me = {
  profile?: { visible: boolean; channel?: string }
  links?: Link[]
  id: number
  nick: string | null
  platform: string
  // Nick, którego nie dało się przyjąć: zajęty albo zastrzeżony.
  wanted?: string
  rules: number
  // Kiedy powstało konto w grze.
  joined: number
  // Nick schowany w rankingu przez organizatora.
  hidden?: boolean
}
// Odpowiedź na jedno pytanie strony. Bez zmian nie ma w niej ani rachunku, ani rankingu.
export type State = { ja: Me | null; mine?: Mine; table?: Table }

// To, co o ruchu wiedzą inni. Bez stop lossa, take profitu i odstępu.
type Shown = 'id' | 'asset' | 'long' | 'stake' | 'lever' | 'entry' | 'at' | 'paid'
export type Seen = Pick<Position, Shown>
export type SeenClosed = Pick<Closed, Shown | 'exit' | 'end' | 'pnl' | 'why'>
export type Standing = {
  id: number
  nick: string
  // Przez co gracz się loguje. Numer jego konta na tej platformie zna tylko serwer.
  platform: string
  value: number
  result: number
  tries: number
  out?: number
  trades: number
  busy: boolean
  // Ile gracz ma już z tego, co daje miejsce w rankingu.
  entry: Entry
}
export type PublicMove = { id: number; who: number; nick: string; platform: string; t: number } & (
  | { kind: 'open'; trade: Seen }
  | { kind: 'close'; trade: SeenClosed }
  | { kind: 'out' }
  | { kind: 'again'; count: number }
)
export type Table = {
  round: string
  // Chwila policzenia. Rośnie z każdą nową tabelą.
  at: number
  rows: Standing[]
  // Grają, ale nie mają jeszcze miejsca w rankingu. Pierwszy jest ten, komu brakuje najmniej.
  waiting: Standing[]
  // Ilu graczy stawia na wzrost i spadek i ile ruchów było w ciągu doby.
  pulse: Record<string, [long: number, short: number, trades: number]>
  moves: PublicMove[]
  // Dawne rundy, w których ktoś grał, od najnowszej.
  rounds: string[]
}
// Ile zamkniętych pozycji z rundy mieści karta w samych liczbach. Starszych nikt już nie ogląda.
export const PATH = 1000
export type Card = {
  id: number
  nick: string
  platform: string
  since: number
  cash: number
  again?: number[]
  out?: number
  open: Seen[]
  // Ostatnie zamknięte ruchy, a obok ile jest wszystkich i ile z nich dało zysk.
  closed: SeenClosed[]
  done: number
  wins: number
  // Chwila i wynik każdego zamknięcia w tej rundzie, od najstarszego. Z tego strona rysuje rachunek gracza.
  path: [end: number, pnl: number][]
}

// --- Czat ---

export type Post = {
  id: number
  who: number
  nick: string
  platform: string
  text: string
  t: number
  mod?: boolean
  // Właściciel czatu: może to co moderator, a do tego mianuje moderatorów.
  boss?: boolean
  // Wpis, na który to jest odpowiedź, z początkiem jego tekstu.
  re?: { id: number; who: number; nick: string; text: string }
}
// Co serwer mówi otwartym oknom czatu. start przychodzi raz, na wejściu.
export type ChatNews =
  | {
      k: 'start'
      posts: Post[]
      pin?: Post
      online?: number
      mod?: boolean
      boss?: boolean
      // Przerwa między wpisami jednego gracza, w milisekundach.
      pace?: number
      // Czy ten gracz może pisać.
      block?: Block
      // Nieprzeczytane prywatne wiadomości, zablokowane i wyciszone osoby i to, kto może pisać.
      unread?: number
      walls?: number[]
      mutes?: number[]
      kto?: Doorway
    }
  // Co zrobił moderator. Widzą to wszyscy, tak jak na Kicku.
  | { k: 'act'; act: ChatAct }
  // Prywatna wiadomość. Dostają ją tylko okna obu osób.
  | { k: 'letter'; letter: Letter }
  // Ten gracz przeczytał, wyciszył albo usunął rozmowę w innym oknie.
  | { k: 'read'; who: number }
  // Co się stało ze zgłoszeniem. Dostaje to tylko osoba, która zgłosiła.
  | { k: 'case'; kind: Reported; id: number; state: Ruling }
  // Ban albo wyciszenie tego gracza, razem z powodem. Bez block może już pisać.
  | { k: 'block'; block?: Block }
  | { k: 'post'; post: Post }
  | { k: 'gone'; ids: number[] }
  // Przypięty wpis. Bez niego nic nie jest przypięte.
  | { k: 'pin'; pin?: Post }
  | { k: 'online'; n: number }
// Bez until to ban, który trwa, dopóki moderator go nie cofnie. rule i text są przy banie od agenta AI: złamana zasada
// i wiadomość, o którą poszło. asked: gracz poprosił już, żeby sprawdził to człowiek.
export type Block = { until?: number; rule?: Reason; text?: string; asked?: boolean }
// Zgłosić można prywatną wiadomość albo wpis na czacie, z jednym z tych powodów.
export type Reported = 'list' | 'wpis'
export const reasons = ['nekanie', 'nienawisc', 'oszustwo', 'spam', 'seks', 'dane', 'inne'] as const
export type Reason = (typeof reasons)[number]
// Zgłoszenie czeka na agenta AI, kończy się banem albo bez bana, albo decyduje o nim człowiek.
export type Ruling = 'czeka' | 'ban' | 'czysto' | 'czlowiek'
export const chatActs = ['ban', 'odban', 'cisza', 'glos', 'mod', 'odmod', 'czysc', 'wolno'] as const
export type ChatActName = (typeof chatActs)[number]
export type ChatAct = {
  what: ChatActName
  t: number
  // Nick moderatora. Bez niego zrobił to organizator albo, przy ai, agent AI po zgłoszeniu.
  by?: string
  ai?: boolean
  who?: number
  nick?: string
  // Do kiedy trwa wyciszenie.
  until?: number
  // Nowa przerwa między wpisami, w milisekundach.
  pace?: number
}
// Zablokowany na liście dla moderatora.
export type Blocked = Face & { until?: number; by?: string; ai?: boolean; asked?: boolean; t: number }
export type Face = { id: number; nick: string; platform: string }
// report: co się dzieje z wiadomością, którą ten gracz zgłosił.
export type Letter = { id: number; from: Face; to: Face; text: string; t: number; report?: Ruling }
// Rozmowa na liście: z kim, ostatnia wiadomość i ile czeka na przeczytanie.
export type Thread = { who: Face; last: Letter; unread: number; mute?: boolean }
// Kto może zacząć pisać: każdy, tylko osoby, do których gracz sam pisał, albo nikt.
export const doorways = ['wszyscy', 'znajomi', 'nikt'] as const
export type Doorway = (typeof doorways)[number]
export type Threads = { rozmowy: Thread[]; kto: Doorway; mury: Face[]; wyciszone: Face[] }
export const threadOrders = ['wycisz', 'glos', 'usun'] as const
export type ThreadOrder = (typeof threadOrders)[number]

// Co można kazać zrobić z wpisem. Swój usunie każdy, reszta jest dla moderatora.
export const chatOrders = ['ukryj', 'cisza', 'przypnij', 'odepnij'] as const
export type ChatOrder = (typeof chatOrders)[number]
export type ChatRefusal =
  | 'zaloguj'
  | 'warunki'
  | 'cisza' // gracz jest wyciszony
  | 'ban'
  | 'nie-ma' // nie ma gracza z tym nickiem
  | 'sam' // gracz pisze do siebie albo chce zablokować siebie
  | 'mur' // ta osoba nie przyjmuje wiadomości od tego gracza
  | 'twoj-mur' // gracz sam zablokował tę osobę
  | 'nowe-osoby' // za dużo rozmów z nowymi osobami w jeden dzień
  | 'nie-wolno'
  | 'bez-zmian' // tego gracza nic nie blokuje
  | 'pusto'
  | 'dlugie'
  | 'linki'
  | 'slowa'
  | 'wolniej' // pisze szybciej, niż pozwala pokój
  | 'powtorka'
  | 'pelny' // pokój przyjął już dzisiaj tyle, ile może
