import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { calm } from '../glide'
import { readLook } from './look'
import type { View } from './engine'
import { tr } from '../lang'

// Skąd nazwa gry leci do nagłówka: miejsce i wielkość napisu z ekranu wczytywania w chwili, gdy znikał.
let left: { x: number; y: number; font: number } | undefined

const place = (node: HTMLElement) => {
  const range = document.createRange()
  range.selectNodeContents(node)
  const { left: x, top, height } = range.getBoundingClientRect()
  return { x, y: top + height / 2, font: parseFloat(getComputedStyle(node).fontSize) }
}

// Czekanie na rachunek z serwera. Zwykle trwa ułamek sekundy, więc napis pokazuje się dopiero po chwili, a przy
// szybkim odświeżeniu nie miga wcale.
export function Loading({ server }: { server: View['server'] }) {
  const word = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    const node = word.current!
    left = undefined
    return () => {
      if (!calm() && Number(getComputedStyle(node).opacity) > 0.2) left = place(node)
    }
  }, [])
  return (
    <main id="cfd-gra" className="desk-load" style={{ '--back': readLook().back } as CSSProperties}>
      <h1 ref={word}>{tr('Gra CFD')}</h1>
      <p role="status">
        {server === 'off'
          ? tr('Serwer gry nie odpowiada. Rachunek jest bezpieczny, a strona sama spróbuje jeszcze raz.')
          : tr('Wczytuję Twój rachunek.')}
      </p>
    </main>
  )
}

const TIME = 1100
// Gra otwarta wprost z adresu albo po odświeżeniu wchodzi miękko. Pod zasłoną i pod kołem ma być gotowa od razu.
export function useArrival(skip: boolean) {
  const [arriving, setArriving] = useState(
    () =>
      !skip &&
      !calm() &&
      !document.documentElement.dataset.door &&
      !document.querySelector('.curtain, .dip') &&
      // Karta w tle nie rysuje klatek, więc gracz zobaczyłby puste miejsce.
      !document.hidden,
  )
  useLayoutEffect(() => {
    const from = left
    left = undefined
    if (!arriving) return
    const timer = setTimeout(() => setArriving(false), TIME)
    const heading = document.querySelector<HTMLElement>('.desk-top h1')
    if (from && heading) {
      // Lecący napis nie wyłania się razem z resztą paska.
      heading.dataset.flying = ''
      const to = place(heading),
        scale = from.font / to.font,
        box = heading.getBoundingClientRect(),
        // Napis skaluje się od swojego lewego brzegu i środka wysokości.
        origin = `${to.x - box.left}px ${to.y - box.top}px`
      heading.style.transformOrigin = origin
      heading
        .animate(
          [
            { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${scale})` },
            { transform: 'none' },
          ],
          { duration: 620, easing: 'cubic-bezier(0.65, 0, 0.12, 1)', fill: 'backwards' },
        )
        .finished.catch(() => {})
        .then(() => (heading.style.transformOrigin = ''))
      setTimeout(() => delete heading.dataset.flying, TIME)
    }
    return () => clearTimeout(timer)
  }, [])
  return arriving
}
