// Strona zapisana w jednym pliku działa bez internetu, więc o żadne kursy nie pyta.
export const offline = typeof document !== 'undefined' && !!document.getElementById('local-icons')
// wait: pierwszy kurs jeszcze nie przyszedł, off: źródło nie odpowiada.
export type Status = 'wait' | 'on' | 'off'

export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
// Nieudane zapytanie ponawiamy dwa razy, za każdym razem po dłuższej chwili.
export async function insist<T>(job: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await job()
    } catch (e) {
      if (i > 2 || offline) throw e
      await wait(1200 * i)
    }
  }
}

// Kursy otwarcia kolejnych godzin, w czasie gry. last to najnowsza z nich, a times wszystkie po kolei.
// Na nich liczą się ruchy wymyślonych graczy.
export type Hours = Map<string, { last: number; opens: Map<number, number>; times?: number[] }>
// Najniższa i najwyższa cena oraz zmiana w procentach: na krypto z doby, na innych rynkach z sesji.
export type Stats = { low?: number; high?: number; change: number }
