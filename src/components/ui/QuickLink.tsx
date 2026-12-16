import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { calm, glide, topOf } from '../../glide'
import './quick-link.css'

// Skrót do dalszej części strony. Po kliknięciu z przycisku strzelają cztery małe świece, strona dojeżdża
// płynnie, a miejsce docelowe na chwilę się podświetla. Przy ograniczonym ruchu to zwykły link.
export function QuickLink({
  to,
  land,
  focus,
  children,
}: {
  to: string
  // Element, który podświetla się na końcu.
  land: string
  focus?: boolean
  children: ReactNode
}) {
  const [fired, fire] = useState(false)
  useEffect(() => {
    if (!fired) return
    const timer = setTimeout(() => fire(false), 750)
    return () => clearTimeout(timer)
  }, [fired])
  const arrive = () => {
    const target = document.querySelector<HTMLElement>(land)
    if (focus) target?.querySelector('input')?.focus({ preventScroll: true })
    return target
  }
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    if (calm()) {
      requestAnimationFrame(arrive)
      return
    }
    const section = document.getElementById(to)
    if (!section) return
    e.preventDefault()
    if (fired) return
    fire(true)
    if (location.hash !== '#' + to) history.pushState(null, '', '#' + to)
    // Chwila na świece, zanim przycisk odjedzie z ekranu.
    setTimeout(
      () =>
        glide(
          () => topOf(section),
          () => {
            const target = arrive()
            if (!target) return
            target.classList.add('arrived')
            setTimeout(() => target.classList.remove('arrived'), 1100)
          },
        ),
      170,
    )
  }
  return (
    <a href={'#' + to} className={fired ? 'fired' : undefined} onClick={go}>
      {children}
      {fired && (
        <span className="quick-candles" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
    </a>
  )
}
