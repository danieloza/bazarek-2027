import { lastUpTo } from './math'
import { words } from '../lang'

// Godziny handlu. Poza nimi cena stoi, a pozycji nie da się otworzyć ani zamknąć.
// Sesje i dni wolne są takie jak na prawdziwych giełdach. Surowce i waluty mają godziny uproszczone.
const HOUR = 36e5
const DAY = 24 * HOUR
export type Market =
  | 'gpw'
  | 'xetra'
  | 'paris'
  | 'amsterdam'
  | 'madrid'
  | 'milan'
  | 'london'
  | 'hongkong'
  | 'usa'
  | 'goods'
  | 'xyz'
  | 'money'
// O ile minut po giełdzie dociera do nas darmowy kurs. O tyle później niż na giełdzie zaczyna się i kończy handel
// w grze. Inaczej rano widać byłoby wczorajszą cenę, a po zamknięciu kurs jeszcze by się ruszał.
const late: Record<Market, number> = {
  ...{ gpw: 15, xetra: 15, paris: 15, amsterdam: 15, madrid: 15, milan: 20, london: 15, hongkong: 15 },
  ...{ goods: 10, xyz: 0, usa: 0, money: 0 },
}
// Krypto i kontrakty mają kurs z tej samej chwili, więc polecenie wykonuje się od ręki. Na opóźnionych giełdach czeka na
// pierwszą cenę po kliknięciu.
export const instant = ({ market }: { market?: Market }) => !market || market === 'xyz'
// Nowy Jork i waluty też mają kurs na żywo, ale szczyty i dołki znamy dopiero po końcu minuty. Polecenie wchodzi więc
// od ręki, a pozycje rozlicza się pełnymi minutami.
export const quick = ({ market }: { market?: Market }) => market === 'usa' || market === 'money'
export const lagOf = ({ market }: { market?: Market }) => (market ? late[market] * 60_000 : 0)
export const markets: Record<Market, { name: string; open: string; shut: string }> = words({
  gpw: {
    name: 'Giełda w Warszawie',
    open: 'Giełda w Warszawie jest otwarta',
    shut: 'Giełda w Warszawie jest zamknięta',
  },
  xetra: {
    name: 'Giełda we Frankfurcie',
    open: 'Giełda we Frankfurcie jest otwarta',
    shut: 'Giełda we Frankfurcie jest zamknięta',
  },
  paris: {
    name: 'Giełda w Paryżu',
    open: 'Giełda w Paryżu jest otwarta',
    shut: 'Giełda w Paryżu jest zamknięta',
  },
  amsterdam: {
    name: 'Giełda w Amsterdamie',
    open: 'Giełda w Amsterdamie jest otwarta',
    shut: 'Giełda w Amsterdamie jest zamknięta',
  },
  madrid: {
    name: 'Giełda w Madrycie',
    open: 'Giełda w Madrycie jest otwarta',
    shut: 'Giełda w Madrycie jest zamknięta',
  },
  milan: {
    name: 'Giełda w Mediolanie',
    open: 'Giełda w Mediolanie jest otwarta',
    shut: 'Giełda w Mediolanie jest zamknięta',
  },
  london: {
    name: 'Giełda w Londynie',
    open: 'Giełda w Londynie jest otwarta',
    shut: 'Giełda w Londynie jest zamknięta',
  },
  hongkong: {
    name: 'Giełda w Hongkongu',
    open: 'Giełda w Hongkongu jest otwarta',
    shut: 'Giełda w Hongkongu jest zamknięta',
  },
  usa: {
    name: 'Giełda w Nowym Jorku',
    open: 'Giełda w Nowym Jorku jest otwarta',
    shut: 'Giełda w Nowym Jorku jest zamknięta',
  },
  xyz: { name: 'Kontrakty całodobowe', open: 'Rynek jest otwarty', shut: 'Rynek jest zamknięty' },
  goods: {
    name: 'Rynek surowców',
    open: 'Rynek surowców jest otwarty',
    shut: 'Rynek surowców jest zamknięty',
  },
  money: { name: 'Rynek walut', open: 'Rynek walut jest otwarty', shut: 'Rynek walut jest zamknięty' },
})

// Dzień to północ czasu uniwersalnego, więc strefa przeglądarki niczego nie zmienia.
const dayOf = (year: number, month: number, date: number) => Date.UTC(year, month - 1, date)
const weekday = (day: number) => new Date(day).getUTCDay()
const yearOf = (day: number) => new Date(day).getUTCFullYear()
// Miesiąc i dzień, na przykład 12-25.
const dateOf = (day: number) => new Date(day).toISOString().slice(5, 10)
const sunday = (year: number, month: number, nth: number) => {
  const first = dayOf(year, month, 1)
  return first + (((7 - weekday(first)) % 7) + 7 * (nth - 1)) * DAY
}
const lastSunday = (year: number, month: number) => {
  const last = dayOf(year, month + 1, 0)
  return last - weekday(last) * DAY
}
// Europa i Stany zmieniają czas w różne niedziele, więc przez kilka tygodni w roku Nowy Jork otwiera się
// w Polsce o godzinę wcześniej.
const europe = (day: number) => {
  const year = yearOf(day)
  return day >= lastSunday(year, 3) && day < lastSunday(year, 10) ? 2 : 1
}
const america = (day: number) => {
  const year = yearOf(day)
  return day >= sunday(year, 3, 2) && day < sunday(year, 11, 1) ? -4 : -5
}
const at = (day: number, hour: number, zone: (day: number) => number) => day + (hour - zone(day)) * HOUR
// Ile razy między dwiema chwilami minęła 23:00 w Polsce. Wtedy gra nalicza koszt trzymania pozycji przez noc.
const nightsBy = (t: number) => {
  const day = Math.floor(t / DAY)
  return day + (t >= at(day * DAY, 23, europe) ? 1 : 0)
}
export const nights = (from: number, to: number) => Math.max(0, nightsBy(to) - nightsBy(from))

// Numer dnia w kalendarzu w Polsce.
export const dayIn = (t: number) => Math.floor((t + europe(Math.floor(t / DAY) * DAY) * HOUR) / DAY)

// Wielkanoc według wzoru Gaussa, dobrego do 2048 roku.
const easter = (year: number) => {
  const d = (19 * (year % 19) + 24) % 30
  return dayOf(year, 3, 22 + d + ((2 * (year % 4) + 4 * (year % 7) + 6 * d + 5) % 7))
}
const goodFriday = (day: number) => day === easter(yearOf(day)) - 2 * DAY
const easterMonday = (day: number) => day === easter(yearOf(day)) + DAY
const poland = (day: number) =>
  /^(01-01|01-06|05-01|05-03|08-15|11-01|11-11|12-24|12-25|12-26|12-31)$/.test(dateOf(day)) ||
  goodFriday(day) ||
  easterMonday(day) ||
  // Boże Ciało
  day === easter(yearOf(day)) + 60 * DAY
const germany = (day: number) =>
  /^(01-01|05-01|12-24|12-25|12-26|12-31)$/.test(dateOf(day)) || goodFriday(day) || easterMonday(day)
// Paryż, Amsterdam, Madryt i Mediolan.
const south = (day: number) =>
  /^(01-01|05-01|12-25|12-26)$/.test(dateOf(day)) || goodFriday(day) || easterMonday(day)
// Wigilia i Sylwester. W Mediolanie do 2026 roku były wolne, a od 2027 sesja jest krótsza, tak jak w Paryżu i Madrycie.
const eve = (day: number) => /^12-(24|31)$/.test(dateOf(day))
const southern = (day: number): Session | null =>
  south(day) ? null : { from: at(day, 9, europe), to: at(day, eve(day) ? 14 : 17.5, europe) }
// Londyn. Święto z weekendu przechodzi na najbliższy dzień roboczy, a trzy dni wolne wypadają zawsze w poniedziałek.
const britain = (day: number) => {
  const year = yearOf(day),
    week = weekday(day),
    [month, date] = dateOf(day).split('-').map(Number),
    workday = (t: number): number => (weekday(t) % 6 ? t : workday(t + DAY)),
    christmas = workday(dayOf(year, 12, 25)),
    boxing = workday(dayOf(year, 12, 26))
  return (
    day === workday(dayOf(year, 1, 1)) ||
    day === christmas ||
    // Gdy oba święta przeszły na ten sam dzień, wolny jest też następny.
    day === (boxing === christmas ? boxing + DAY : boxing) ||
    goodFriday(day) ||
    easterMonday(day) ||
    (week === 1 && ((month === 5 && (date < 8 || date > 24)) || (month === 8 && date > 24)))
  )
}
// Święta ruchome i dni wolne za święto z niedzieli. Giełda ogłasza je co roku, a daty z kalendarza księżycowego
// wbudowanego w przeglądarki mylą się czasem o dzień. Następny rok trzeba tu dopisać z kalendarza HKEX.
const moon: Record<number, string> = {
  2026: '02-17 02-18 02-19 04-07 05-25 06-19 10-19',
  2027: '02-08 02-09 04-05 05-13 06-09 09-16 10-08 12-27',
}
// Dzień przed chińskim Nowym Rokiem. Wtedy, w Wigilię i w Sylwestra handel trwa tylko do południa.
const moonEve: Record<number, string> = { 2026: '02-16', 2027: '02-05' }
const hongkong = (day: number) =>
  /^(01-01|05-01|07-01|10-01|12-25|12-26)$/.test(dateOf(day)) ||
  goodFriday(day) ||
  easterMonday(day) ||
  !!moon[yearOf(day)]?.includes(dateOf(day))
const china = () => 8
const states = (day: number) => {
  const week = weekday(day),
    [month, date] = dateOf(day).split('-').map(Number)
  // Święto z soboty przechodzi na piątek, a z niedzieli na poniedziałek. Nowy Rok tylko na poniedziałek.
  const falls = (holiday: string) =>
    dateOf(day) === holiday ||
    (week === 5 && holiday !== '01-01' && dateOf(day + DAY) === holiday) ||
    (week === 1 && dateOf(day - DAY) === holiday)
  return (
    goodFriday(day) ||
    ['01-01', '06-19', '07-04', '12-25'].some(falls) ||
    (week === 1 && month < 3 && date > 14 && date < 22) ||
    (week === 1 && month === 5 && date > 24) ||
    (week === 1 && month === 9 && date < 8) ||
    // Święto Dziękczynienia
    (week === 4 && month === 11 && date > 21 && date < 29)
  )
}
// W te dni Nowy Jork kończy o 13:00 swojego czasu.
const half = (day: number) => {
  const week = weekday(day),
    [month, date] = dateOf(day).split('-').map(Number)
  return (
    (week === 5 && month === 11 && date > 22 && date < 30) ||
    (week < 5 && /^(12-24|07-03)$/.test(dateOf(day)))
  )
}
const newYear = (day: number) => /^(12-25|01-01)$/.test(dateOf(day))
type Session = { from: number; to: number }
const rules: Record<Market, (day: number) => Session | Session[] | null> = {
  gpw: (day) => (poland(day) ? null : { from: at(day, 9, europe), to: at(day, 17, europe) }),
  // Ostatnia sesja roku kończy się we Frankfurcie o 14:00.
  xetra: (day) =>
    germany(day)
      ? null
      : { from: at(day, 9, europe), to: at(day, dateOf(day) === '12-30' ? 14 : 17.5, europe) },
  paris: southern,
  amsterdam: southern,
  madrid: southern,
  milan: (day) => (eve(day) && yearOf(day) < 2027 ? null : southern(day)),
  // Godzina w Londynie jest zawsze o jedną wcześniejsza niż w Polsce, a w Wigilię i Sylwestra sesja trwa do 12:30.
  london: (day) =>
    britain(day) ? null : { from: at(day, 9, europe), to: at(day, eve(day) ? 13.5 : 17.5, europe) },
  // Z godziną przerwy na obiad.
  hongkong: (day) => {
    if (hongkong(day)) return null
    const morning = { from: at(day, 9.5, china), to: at(day, 12, china) }
    return eve(day) || moonEve[yearOf(day)] === dateOf(day)
      ? morning
      : [morning, { from: at(day, 13, china), to: at(day, 16, china) }]
  },
  usa: (day) =>
    states(day) ? null : { from: at(day, 9.5, america), to: at(day, half(day) ? 13 : 16, america) },
  // Prawie całą dobę, z godziną przerwy. Sesja zaczyna się wieczorem poprzedniego dnia.
  xyz: (day) => ({ from: day, to: day + DAY }),
  goods: (day) =>
    newYear(day) || goodFriday(day)
      ? null
      : { from: at(day - DAY, 18, america), to: at(day, dateOf(day) === '12-24' ? 13.75 : 17, america) },
  // Bez przerwy od niedzielnego do piątkowego wieczoru.
  money: (day) => (newYear(day) ? null : { from: at(day - DAY, 17, america), to: at(day, 17, america) }),
}
const sessionsOn = (market: Market, day: number): Session[] => {
  const lag = lagOf({ market })
  return [(market === 'xyz' || weekday(day) % 6 ? rules[market](day) : null) ?? []]
    .flat()
    .map(({ from, to }) => ({ from: from + lag, to: to + lag }))
}

type List = {
  from: number[]
  to: number[]
  // Początek i koniec nieprzerwanego handlu. Na walutach kolejne sesje stykają się ze sobą.
  start: number[]
  end: number[]
  near: number
}
const lists = new Map<Market, List>()
function listOf(market: Market) {
  const made = lists.get(market)
  if (made) return made
  const list: List = { from: [], to: [], start: [], end: [], near: 0 }
  const { from, to, start, end } = list
  const year = yearOf(Date.now())
  for (let day = dayOf(year - 1, 1, 1); day < dayOf(year + 3, 1, 1); day += DAY) {
    for (const session of sessionsOn(market, day)) {
      from.push(session.from)
      to.push(session.to)
    }
  }
  from.forEach((time, i) => start.push(i && time === to[i - 1] ? start[i - 1] : time))
  for (let i = to.length - 1; i >= 0; i--) end[i] = from[i + 1] === to[i] ? end[i + 1] : to[i]
  lists.set(market, list)
  return list
}
// Numer ostatniej sesji, która zaczęła się przed chwilą t. Kolejne pytania dotyczą zwykle tej samej.
function find(list: List, t: number) {
  const { from, near } = list
  if (from[near] <= t && !(from[near + 1] <= t)) return near
  return (list.near = Math.max(0, lastUpTo(from, t)))
}

// Bez rynku, czyli na krypto, handel trwa zawsze.
export const isOpen = ({ market }: { market?: Market }, t: number) => {
  if (!market) return true
  const list = listOf(market)
  return t < list.to[find(list, t)]
}
// Nieprzerwany handel, który trwa w chwili t albo skończył się jako ostatni.
export const stretch = (market: Market, t: number): Session => {
  const list = listOf(market),
    i = find(list, t)
  return { from: list.start[i], to: list.end[i] }
}
export const nextOpen = (market: Market, t: number) => {
  const list = listOf(market)
  return list.from[find(list, t) + 1]
}
// Dni robocze bez sesji, od dnia, w którym jest chwila t.
export function freeDays(market: Market, t: number, until: number) {
  const days: number[] = []
  for (let day = Math.floor(t / DAY) * DAY; day < until; day += DAY)
    if (weekday(day) % 6 && !sessionsOn(market, day).length) days.push(day)
  return days
}
