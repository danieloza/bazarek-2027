import type { Account, Closed, Entry, Event, Order, Position } from './ledger'

// Rośnie, gdy zmieniają się warunki gry. Kto przyjął starsze, czyta je jeszcze raz, a jego rachunek zostaje.
export const RULES = 5
// Pod taką nazwą gra ktoś bez konta. Jego rachunek jest tylko w przeglądarce i nie wchodzi do rankingu.
export const GUEST = 'Gość'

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
export type Me = {
  profile?: { visible: boolean; channel?: string }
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
export type Card = {
  id: number
  nick: string
  since: number
  cash: number
  again?: number[]
  out?: number
  open: Seen[]
  // Ostatnie zamknięte ruchy, a obok ile jest wszystkich i ile z nich dało zysk.
  closed: SeenClosed[]
  done: number
  wins: number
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
  // Wpis, na który to jest odpowiedź, z początkiem jego tekstu.
  re?: { id: number; who: number; nick: string; text: string }
}
// Co serwer mówi otwartym oknom czatu. start przychodzi raz, na wejściu.
export type ChatNews =
  | { k: 'start'; posts: Post[]; pin?: Post; online?: number; mod?: boolean }
  | { k: 'post'; post: Post }
  | { k: 'gone'; ids: number[] }
  // Przypięty wpis. Bez niego nic nie jest przypięte.
  | { k: 'pin'; pin?: Post }
  | { k: 'online'; n: number }
// Co można kazać zrobić z wpisem. Swój usunie każdy, reszta jest dla moderatora.
export const chatOrders = ['ukryj', 'cisza', 'przypnij', 'odepnij'] as const
export type ChatOrder = (typeof chatOrders)[number]
export type ChatRefusal =
  | 'zaloguj'
  | 'warunki'
  | 'cisza' // gracz jest wyciszony
  | 'pusto'
  | 'dlugie'
  | 'linki'
  | 'slowa'
  | 'wolniej' // pisze szybciej, niż pozwala pokój
  | 'powtorka'
  | 'pelny' // pokój przyjął już dzisiaj tyle, ile może
