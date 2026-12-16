// Dzienne zmiany do dymka przy logo. Symulacja: ta sama spółka tego samego dnia ma zawsze ten sam wynik.
const DAY = 864e5
const warsaw = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' })
const today = (now: number) => Date.parse(warsaw.format(now))

function change(id: string, day: number) {
  let seed = 2166136261
  for (const char of id + '@' + day / DAY) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
  const random = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 1831565813
    return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296
  }
  // Suma trzech losowań: zwykle mały ruch, czasem duży.
  const move = (random() + random() + random() - 1.47) * 3.1
  return Number((move * (id.startsWith('crypto:') ? 1.9 : 1)).toFixed(2))
}

export type Session = { day: number; change: number }
// Ostatnie sesje od najstarszej. Giełdy nie pracują w weekend, krypto tak.
export function sessions(id: string, count = 7, now = Date.now()) {
  const out: Session[] = []
  for (let day = today(now); out.length < count; day -= DAY) {
    const weekday = new Date(day).getUTCDay()
    if (id.startsWith('crypto:') || (weekday && weekday !== 6)) out.unshift({ day, change: change(id, day) })
  }
  return { list: out, live: out[out.length - 1].day === today(now) }
}
