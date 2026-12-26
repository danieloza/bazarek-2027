import { useSyncExternalStore } from 'react'

declare const __POKAZ__: boolean
// Tryb pokazowy (`npm run pokaz`) ma wymyślony sezon i podgląd etapów. Służy do oglądania i testowania widoków,
// które czekają na prawdziwe wyniki. Strona dla graczy startuje od zera, a budowanie wycina z niej cały ten kod.
export const sample = typeof __POKAZ__ === 'undefined' || __POKAZ__

// Etap sezonu wynika z daty: najpierw zapisy, potem dwanaście miesięcy gry i wynik końcowy.
// W trybie pokazowym każdy etap można podejrzeć adresem ?etap=przed, ?etap=trwa albo ?etap=final.
export type Stage = 'before' | 'during' | 'final'

// Północ pierwszego dnia miesiąca w Polsce. Od kwietnia do października obowiązuje czas letni.
export const midnight = (year: number, month: number) =>
  Date.parse(`${year}-${String(month).padStart(2, '0')}-01T00:00:00+0${month > 3 && month < 11 ? 2 : 1}:00`)
// Zapisy i zmiany składu trwają do końca 30 grudnia 2026 czasu polskiego.
export const close = Date.parse('2026-12-31T00:00:00+01:00')
// Gra rusza z pierwszą sesją 2027 roku. 1 stycznia to piątek i święto, więc giełdy otwierają się
// w poniedziałek 4 stycznia. Strona przełącza się z otwarciem GPW, a każda spółka startuje od ceny
// otwarcia na swojej giełdzie, tej samej dla wszystkich graczy.
const opening = Date.parse('2027-01-04T09:00:00+01:00')
const turns = [opening, ...Array.from({ length: 11 }, (_, i) => midnight(2027, i + 2)), midnight(2028, 1)]
export const start = turns[0]

// 0: przed startem, od 1 do 12: trwa ten miesiąc, 13: po sezonie.
const phaseAt = (time: number) => turns.filter((turn) => time >= turn).length
const stageOf = (phase: number): Stage => (!phase ? 'before' : phase > 12 ? 'final' : 'during')

const DAY = 864e5
export const previews: Record<Stage, { name: string; time: number }> = {
  before: { name: 'przed', time: start - 12 * DAY },
  during: { name: 'trwa', time: turns[5] + 14.5 * DAY },
  final: { name: 'final', time: turns[12] + 1.5 * DAY },
}
// Podejrzany etap przesuwa zegar, więc odliczanie dalej tyka. Etap zgodny z datą zostaje przy prawdziwym czasie.
let shift = 0
function preview(stage?: Stage) {
  const real = Date.now()
  shift = !stage || stage === stageOf(phaseAt(real)) ? 0 : previews[stage].time - real
}
if (sample && typeof location !== 'undefined') {
  const wanted = new URLSearchParams(location.search).get('etap')
  preview((Object.keys(previews) as Stage[]).find((stage) => previews[stage].name === wanted))
}
export const now = () => Date.now() + shift

const listeners = new Set<() => void>()
const tick = () => listeners.forEach((notify) => notify())
let timer: ReturnType<typeof setInterval>
// Wszystkie odliczania i widoki tykają razem, więc o północy przełączają się w tej samej chwili.
export function subscribe(notify: () => void) {
  if (!listeners.size) {
    timer = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('pageshow', tick)
  }
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
    if (listeners.size) return
    clearInterval(timer)
    document.removeEventListener('visibilitychange', tick)
    window.removeEventListener('pageshow', tick)
  }
}

export function show(stage: Stage) {
  preview(stage)
  try {
    history.replaceState(history.state, '', '?etap=' + previews[stage].name + location.hash)
  } catch {
    // Strona otwarta z dysku nie może zmienić adresu. Etap i tak się przełącza.
  }
  tick()
}

const phase = () => phaseAt(now())
// month: ostatni miesiąc, dla którego są wyniki. Przed startem pokazujemy cały przykładowy sezon.
// Prawdziwych wyników jeszcze nie ma, więc strona dla graczy stoi na starcie, a o dacie mówi samo phase.
export function useSeason(): { phase: number; stage: Stage; month: number } {
  const at = useSyncExternalStore(subscribe, phase)
  if (!sample) return { phase: at, stage: 'before', month: 0 }
  const stage = stageOf(at)
  return { phase: at, stage, month: stage === 'during' ? at : 12 }
}
// Ile sekund zostało do danej chwili: końca zapisów (close) albo startu gry (start).
export const useSecondsTo = (time: number) =>
  useSyncExternalStore(subscribe, () => Math.max(0, Math.ceil((time - now()) / 1000)))
// Czy można jeszcze zapisać albo zmienić skład. Przełącza się o północy bez odświeżania.
export const useSignupOpen = () => useSyncExternalStore(subscribe, () => now() < close)
