// Kwoty i kursy po polsku: spacja co trzy cyfry, przecinek, dolar na końcu.
export const amount = (n: number, digits = 0) => {
  const [whole, rest] = Math.abs(n).toFixed(digits).split('.')
  const zero = !Number(whole) && !Number(rest ?? 0)
  return (
    (n < 0 && !zero ? '-' : '') + whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + (rest ? ',' + rest : '')
  )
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
// Dzień w Polsce jako liczba, żeby dało się liczyć różnicę dni.
const plain = new Intl.DateTimeFormat('en-CA', { timeZone: zone })
const dayNumber = (t: number) => Date.parse(plain.format(t)) / 864e5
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
export function ago(ms: number) {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return 'teraz'
  if (minutes < 60) return `${minutes} min temu`
  return minutes < 1440 ? `${Math.floor(minutes / 60)} godz. temu` : `${Math.floor(minutes / 1440)} d. temu`
}
export const clock = (t: number) => hours.format(t)
export const day = (t: number) => days.format(t)
export const date = (t: number) => dates.format(t)
// Miesiąc w mianowniku, od wielkiej litery.
export const monthName = (t: number) => {
  const name = months.format(t)
  return name[0].toUpperCase() + name.slice(1)
}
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
