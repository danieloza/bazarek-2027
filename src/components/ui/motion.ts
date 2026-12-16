import { useEffect, useState } from 'react'

export function useReducedMotion() {
  const [reduced, set] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => set(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

// Liczba dojeżdża do celu od miejsca, w którym akurat jest.
export function useCountUp(target: number, enabled: boolean, duration = 1300) {
  const [value, set] = useState(enabled ? 0 : target)
  useEffect(() => {
    if (!enabled) return set(target)
    let raf = 0
    let from: number
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      set((current) => {
        from ??= current
        return p === 1 ? target : from + (target - from) * (1 - (1 - p) ** 4)
      })
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, enabled, duration])
  return value
}
