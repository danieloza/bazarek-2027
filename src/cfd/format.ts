const spaced = (whole: string) => whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
// Kwoty i kursy po polsku: spacja co trzy cyfry, przecinek, dolar na końcu.
export const amount = (n: number, digits = 0) => {
  const [whole, rest] = Math.abs(n).toFixed(digits).split('.')
  const zero = !Number(whole) && !Number(rest ?? 0)
  return (n < 0 && !zero ? '-' : '') + spaced(whole) + (rest ? ',' + rest : '')
}
// Kwota wpisana z klawiatury: jej tekst ze spacją co trzy cyfry i wartość, o ile są w nim jakieś cyfry. Grosze
// stoją po przecinku albo po kropce, a kropka i trzy cyfry to zwykłe tysiące, jak w „10.000”.
export function readAmount(raw: string): { text: string; value?: number } {
  const plain = raw.replace(/[^\d.,]/g, '').replace(/\.(?=\d{3}(?!\d))/g, '')
  const [, digits, mark = '', rest = ''] = plain.match(/^(\d*)(?:([.,])(\d{0,2}))?/)!
  const whole = digits.replace(/^0+(?=\d)/, '').slice(0, 12)
  return { text: spaced(whole) + mark + rest, value: whole || rest ? Number(`${whole}.${rest}0`) : undefined }
}
export const dollars = (n: number, digits = 0) => amount(n, digits) + '\u00a0$'
// Wynik ze znakiem, także dodatnim.
export const gain = (n: number, digits = 0) => (Number(n.toFixed(digits)) > 0 ? '+' : '') + dollars(n, digits)
export const lever = (n: number) => '×' + n
export const quote = (n: number, { digits, unit }: { digits: number; unit: string }) =>
  amount(n, digits) + '\u00a0' + unit
export const share = (n: number, digits = 2) => amount(n, digits) + '%'

const zone = 'Europe/Warsaw'
const hours = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: zone })
const days = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', timeZone: zone })
const dates = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', timeZone: zone })
const months = new Intl.DateTimeFormat('pl-PL', { month: 'long', timeZone: zone })
const briefs = new Intl.DateTimeFormat('pl-PL', { month: 'short', timeZone: zone })
// Dzień w Polsce jako liczba, żeby dało się liczyć różnicę dni.
const plain = new Intl.DateTimeFormat('en-CA', { timeZone: zone })
export const dayNumber = (t: number) => Date.parse(plain.format(t)) / 864e5
const weekdays = [
  'w niedzielę',
  'w poniedziałek',
  'we wtorek',
  'w środę',
  'w czwartek',
  'w piątek',
  'w sobotę',
]
// Najbliższa chwila zdaniem: „dziś o 9:00”, „w poniedziałek o 9:00” albo „4 stycznia o 9:00”.
export function when(t: number, now: number) {
  const far = dayNumber(t) - dayNumber(now)
  const day = !far
    ? 'dziś'
    : far === 1
      ? 'jutro'
      : far < 7
        ? weekdays[(dayNumber(t) + 4) % 7]
        : dates.format(t)
  return `${day} o ${clock(t).replace(/^0/, '')}`
}
const short = new Intl.DateTimeFormat('pl-PL', { weekday: 'short', timeZone: zone })
// To samo najkrócej: „15:30”, gdy to jeszcze dziś, a w inny dzień „pon. 9:15”.
export const soon = (t: number, now: number) =>
  (dayNumber(t) === dayNumber(now) ? '' : short.format(t) + ' ') + clock(t).replace(/^0/, '')
export function ago(ms: number) {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return 'teraz'
  if (minutes < 60) return `${minutes} min temu`
  return minutes < 1440 ? `${Math.floor(minutes / 60)} godz. temu` : `${Math.floor(minutes / 1440)} d. temu`
}
// To samo na liście, gdzie dzień jest już w nagłówku. Bez nagłówka stoi przy godzinie, jeśli to nie dziś.
export function lately(t: number, now: number, bare: boolean) {
  const minutes = Math.floor((now - t) / 60_000)
  return minutes < 1
    ? 'teraz'
    : minutes < 60
      ? `${minutes} min`
      : bare
        ? soon(t, now)
        : clock(t).replace(/^0/, '')
}
export function dayName(t: number, now: number) {
  const far = dayNumber(now) - dayNumber(t)
  return far < 1 ? 'Dzisiaj' : far === 1 ? 'Wczoraj' : dates.format(t)
}
export const clock = (t: number) => hours.format(t)
export const day = (t: number) => days.format(t)
export const date = (t: number) => dates.format(t)
export const month = (t: number) => months.format(t)
export const shortMonth = (t: number) => briefs.format(t)
// Miesiąc w mianowniku, od wielkiej litery.
export const monthName = (t: number) => {
  const name = month(t)
  return name[0].toUpperCase() + name.slice(1)
}
const years = new Intl.DateTimeFormat('pl-PL', { year: 'numeric', timeZone: zone })
// „Grudzień 2026”.
export const monthYear = (t: number) => `${monthName(t)} ${years.format(t)}`
// Miesiąc w dopełniaczu: „listopada”.
export const monthOf = (t: number) => dates.format(t).split(/\s/)[1]
// Czas do końca rundy w dwóch największych jednostkach.
export function remaining(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60_000)),
    d = Math.floor(minutes / 1440),
    h = Math.floor((minutes % 1440) / 60),
    m = minutes % 60
  if (d) return `${d} ${d === 1 ? 'dzień' : 'dni'} ${h} godz.`
  return h ? `${h} godz. ${m} min` : `${m} min`
}
