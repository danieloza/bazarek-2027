import type { Candle } from './market'

const DAY = 864e5
// Długie świece idą za kalendarzem. Średnia długość miesiąca i roku służy tylko do rozpoznania świecy
// i do mierzenia osi.
export const WEEK = 7 * DAY
export const YEAR = 365.25 * DAY
export const MONTH = YEAR / 12

// Początek świecy, w której jest chwila t. Jak na giełdach: tydzień od poniedziałku, a wszystko według czasu
// uniwersalnego.
export function startOf(t: number, step: number) {
  const day = new Date(t),
    year = day.getUTCFullYear()
  if (step === YEAR) return Date.UTC(year, 0)
  if (step === MONTH) return Date.UTC(year, day.getUTCMonth())
  if (step === WEEK) return (Math.floor(t / DAY) - ((day.getUTCDay() + 6) % 7)) * DAY
  return Math.floor(t / step) * step
}
// Składa krótsze świece w długie.
export function pack(list: Candle[], step: number) {
  const made: Candle[] = []
  for (const { t, o, h, l, c } of list) {
    const start = startOf(t, step),
      last = made[made.length - 1]
    // W starych danych otwarcie albo zamknięcie bywa poza najwyższą i najniższą ceną.
    const top = Math.max(o, h, c),
      low = Math.min(o, l, c)
    if (last?.t === start) Object.assign(last, { h: Math.max(last.h, top), l: Math.min(last.l, low), c })
    else made.push({ t: start, o, h: top, l: low, c })
  }
  return made
}
