import { useCallback, useEffect, useRef, useState } from 'react'

// Przeglądarka może odebrać płótnu kartę graficzną: po uśpieniu telefonu, resecie sterownika
// albo przy wielu otwartych kartach. Takie płótno jest już martwe, więc stawiamy nowe.
// `life` idzie do key płótna i do zależności efektu, który na nim rysuje.
export function useRevive() {
  const [life, setLife] = useState(0)
  const timer = useRef(0)
  const revive = useCallback(() => {
    clearTimeout(timer.current)
    // Coraz rzadziej i najwyżej sześć razy, żeby nie męczyć sprzętu, który sobie nie radzi.
    timer.current = window.setTimeout(() => setLife((n) => Math.min(n + 1, 6)), 250 * 2 ** life)
  }, [life])
  useEffect(() => () => clearTimeout(timer.current), [])
  return [life, revive] as const
}
