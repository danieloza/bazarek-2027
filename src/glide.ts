export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// Płynne przewinięcie z miękkim startem i lądowaniem. Wbudowane w przeglądarkę trwa tak krótko,
// że scena 3D przeskakuje między hasłami.
let stop = () => {}

// „done” woła się tylko po dojechaniu na miejsce, a nie wtedy, gdy gracz przerwie ruch.
export function glide(target: () => number, done?: () => void) {
  stop()
  if (calm()) {
    scrollTo({ top: target(), behavior: 'instant' })
    done?.()
    return
  }
  const from = scrollY
  const distance = Math.abs(target() - from)
  const time = Math.max(900, Math.min(2100, 620 + distance * 0.85))
  const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
  let frame = 0
  let start = 0
  // Gracz, który sam rusza stronę, ma pierwszeństwo.
  stop = () => {
    cancelAnimationFrame(frame)
    for (const name of events) removeEventListener(name, stop)
  }
  const step = (now: number) => {
    start ||= now
    const p = Math.min(1, (now - start) / time)
    const eased = p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2
    scrollTo({ top: from + (target() - from) * eased, behavior: 'instant' })
    if (p < 1) frame = requestAnimationFrame(step)
    else {
      stop()
      done?.()
    }
  }
  for (const name of events) addEventListener(name, stop, { passive: true })
  frame = requestAnimationFrame(step)
}
// Góra sekcji z odstępem na nagłówek i pasek notowań, tak jak liczy go przeglądarka przy zwykłym linku.
export const topOf = (el: Element) =>
  el.getBoundingClientRect().top +
  scrollY -
  (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) -
  (parseFloat(getComputedStyle(el).scrollMarginTop) || 0)
