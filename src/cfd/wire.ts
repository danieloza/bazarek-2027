import type { Account, Closed, Event, Order, Position } from './ledger'

// Rośnie, gdy zmieniają się warunki gry. Kto przyjął starsze, czyta je jeszcze raz, a jego rachunek zostaje.
export const RULES = 2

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
// Polecenie, które czeka na pierwszy kurs po kliknięciu. due to najwcześniejsza chwila gry, w której się wykona.
export type Waiting = { n: string; step: Step; asset: string; at: number; due: number }

// Dlaczego serwer nie wykonał polecenia.
export type Refusal =
  | 'warunki' // gracz nie przyjął obecnych warunków
  | 'srodki' // za mało wolnych środków
  | 'zamkniete' // giełda jest zamknięta
  | 'pozniej' // sesja właśnie się skończyła, a ostatnie kursy jeszcze nie dotarły
  | 'gielda' // źródło kursów nie odpowiada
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
  // Wynik z poprzedniej rundy, jeśli gracz w niej grał.
  past?: { round: string; value: number; trades: number; tries: number; out?: number }
}
export type Me = {
  id: number
  nick: string | null
  platform: string
  // Nick, którego nie dało się przyjąć: zajęty albo zastrzeżony.
  wanted?: string
  rules: number
}

// To, co o ruchu wiedzą inni. Bez stop lossa, take profitu i odstępu.
type Shown = 'id' | 'asset' | 'long' | 'stake' | 'lever' | 'entry' | 'at' | 'paid'
export type Seen = Pick<Position, Shown>
export type SeenClosed = Pick<Closed, Shown | 'exit' | 'end' | 'pnl' | 'why'>
export type Standing = {
  id: number
  nick: string
  platform: string
  value: number
  result: number
  tries: number
  out?: number
  trades: number
  busy: boolean
}
export type PublicMove = { id: number; who: number; nick: string; t: number } & (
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
  // Ilu graczy stawia na wzrost i spadek i ile ruchów było w ciągu doby.
  pulse: Record<string, [long: number, short: number, trades: number]>
  moves: PublicMove[]
}
export type Card = {
  id: number
  nick: string
  platform: string
  since: number
  cash: number
  again?: number[]
  out?: number
  open: Seen[]
  closed: SeenClosed[]
  trades: number
}
