// Godziny handlu. Poza nimi kurs wymyślony stoi, a pozycji nie da się otworzyć ani zamknąć.
// Sesje i dni wolne są takie jak na prawdziwych giełdach. Surowce i waluty mają godziny uproszczone.
const HOUR = 36e5
const DAY = 24 * HOUR
export type Market = 'gpw' | 'xetra' | 'usa' | 'goods' | 'money'
export const markets: Record<Market, { name: string; open: string; shut: string }> = {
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
  usa: {
    name: 'Giełda w Nowym Jorku',
    open: 'Giełda w Nowym Jorku jest otwarta',
    shut: 'Giełda w Nowym Jorku jest zamknięta',
  },
  goods: {
    name: 'Rynek surowców',
    open: 'Rynek surowców jest otwarty',
    shut: 'Rynek surowców jest zamknięty',
  },
  money: { name: 'Rynek walut', open: 'Rynek walut jest otwarty', shut: 'Rynek walut jest zamknięty' },
}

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
const rules: Record<Market, (day: number) => Session | null> = {
  gpw: (day) => (poland(day) ? null : { from: at(day, 9, europe), to: at(day, 17, europe) }),
  // Ostatnia sesja roku kończy się we Frankfurcie o 14:00.
  xetra: (day) =>
    germany(day)
      ? null
      : { from: at(day, 9, europe), to: at(day, dateOf(day) === '12-30' ? 14 : 17.5, europe) },
  usa: (day) =>
    states(day) ? null : { from: at(day, 9.5, america), to: at(day, half(day) ? 13 : 16, america) },
  // Prawie całą dobę, z godziną przerwy. Sesja zaczyna się wieczorem poprzedniego dnia.
  goods: (day) =>
    newYear(day) || goodFriday(day)
      ? null
      : { from: at(day - DAY, 18, america), to: at(day, dateOf(day) === '12-24' ? 13.75 : 17, america) },
  // Bez przerwy od niedzielnego do piątkowego wieczoru.
  money: (day) => (newYear(day) ? null : { from: at(day - DAY, 17, america), to: at(day, 17, america) }),
}
const sessionOn = (market: Market, day: number) => (weekday(day) % 6 ? rules[market](day) : null)

// Kurs wymyślony wynika z zegara, który w czasie sesji idzie szybciej, a poza nią prawie stoi. Zwykły dzień
// ma na nim zawsze dobę, więc typowa zmiana dzienna się zgadza, a po nocy cena otwiera się z luką.
const SLEEP = 0.08
type List = {
  from: number[]
  to: number[]
  // Początek i koniec nieprzerwanego handlu. Na walutach kolejne sesje stykają się ze sobą.
  start: number[]
  end: number[]
  clock: number[]
  pace: number
  near: number
}
const lists = new Map<Market, List>()
function listOf(market: Market) {
  const made = lists.get(market)
  if (made) return made
  const list: List = { from: [], to: [], start: [], end: [], clock: [], pace: 1, near: 0 }
  const { from, to, start, end, clock } = list
  let longest = 0
  // Początek jest stały, bo od niego zależy każdy kurs.
  for (let day = dayOf(2023, 1, 2); day < dayOf(yearOf(Date.now()) + 3, 1, 1); day += DAY) {
    const session = sessionOn(market, day)
    if (!session) continue
    from.push(session.from)
    to.push(session.to)
    longest = Math.max(longest, session.to - session.from)
  }
  list.pace = DAY / (longest + (DAY - longest) * SLEEP)
  from.forEach((time, i) => {
    const gap = i ? time - to[i - 1] : 0
    start.push(i && !gap ? start[i - 1] : time)
    clock.push(
      i ? clock[i - 1] + (to[i - 1] - from[i - 1] + Math.min(gap, DAY) * SLEEP) * list.pace : from[0],
    )
  })
  for (let i = to.length - 1; i >= 0; i--) end[i] = from[i + 1] === to[i] ? end[i + 1] : to[i]
  lists.set(market, list)
  return list
}
// Numer ostatniej sesji, która zaczęła się przed chwilą t. Kolejne pytania dotyczą zwykle tej samej.
function find(list: List, t: number) {
  const { from, near } = list
  if (from[near] <= t && !(from[near + 1] <= t)) return near
  let a = 0,
    b = from.length
  while (a < b) {
    const middle = (a + b) >> 1
    if (from[middle] <= t) a = middle + 1
    else b = middle
  }
  return (list.near = Math.max(0, a - 1))
}

export const tradeTime = (market: Market, t: number) => {
  const list = listOf(market),
    i = find(list, t)
  return list.clock[i] + Math.max(0, Math.min(t, list.to[i]) - list.from[i]) * list.pace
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
export const sessionAt = (market: Market, t: number): Session => {
  const list = listOf(market),
    i = find(list, t)
  return { from: list.from[i], to: list.to[i] }
}
// Kiedy skończyła się sesja przed tą, która trwa albo była ostatnia.
export const lastClose = (market: Market, t: number) => {
  const list = listOf(market)
  return list.to[Math.max(0, find(list, t) - 1)]
}
export const nextOpen = (market: Market, t: number) => {
  const list = listOf(market)
  return list.from[find(list, t) + 1]
}
export function* sessionsBack(market: Market, t: number): Generator<Session> {
  const list = listOf(market)
  for (let i = find(list, t); i >= 0; i--) yield { from: list.from[i], to: list.to[i] }
}
// Dni robocze bez sesji, od dnia, w którym jest chwila t.
export function freeDays(market: Market, t: number, until: number) {
  const days: number[] = []
  for (let day = Math.floor(t / DAY) * DAY; day < until; day += DAY)
    if (weekday(day) % 6 && !sessionOn(market, day)) days.push(day)
  return days
}
