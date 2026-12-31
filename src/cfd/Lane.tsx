import { useEffect, useRef, useState, type RefObject } from 'react'
import { calm } from '../glide'
import { useLeave } from './Pop'
import './lane.css'

// Na telefonie pas zamyka też stuknięcie obok niego. goal to przycisk, który go otwiera i sam zamyka.
export function Outside({
  box,
  close,
  goal,
}: {
  box: RefObject<HTMLElement | null>
  close: () => void
  goal: string
}) {
  useLeave(
    box,
    close,
    (target) => !!target.closest(`[data-goal='${goal}'], [data-pop], dialog`),
    () =>
      document.querySelector<HTMLElement>(
        `.desk-floor [data-goal='${goal}'], .desk-top [data-goal='${goal}']`,
      ),
  )
  return null
}
// Chwila rozwijania pasa. Otwarty już po wczytaniu strony po prostu jest na miejscu.
export function useRoll(open: boolean, opened: () => void) {
  const [rolling, setRolling] = useState(false)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) return void (first.current = false)
    if (!open) return
    opened()
    if (calm()) return
    setRolling(true)
    const timer = setTimeout(() => setRolling(false), 1100)
    return () => {
      clearTimeout(timer)
      setRolling(false)
    }
  }, [open])
  return rolling
}
