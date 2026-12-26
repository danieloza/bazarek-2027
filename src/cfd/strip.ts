import { useEffect, useRef } from 'react'
import { calm } from '../glide'

// Pasek z zakładkami, który nie zmieścił się w całości, przewija się w bok. Wybrana zakładka zawsze jest wtedy
// w kadrze, a krawędź blaknie z tej strony, z której czekają następne (styl [data-more]).
export function useStrip(chosen: string) {
  const strip = useRef<HTMLDivElement>(null)
  const aim = useRef((_: ScrollBehavior) => {})
  const settled = useRef(false)
  useEffect(() => {
    const node = strip.current!
    const mark = () => {
      const left = node.scrollLeft > 1,
        right = node.scrollLeft + node.clientWidth < node.scrollWidth - 1
      node.dataset.more = left && right ? 'both' : left ? 'left' : right ? 'right' : ''
    }
    aim.current = (behavior) => {
      const chip = node.querySelector('[aria-pressed="true"]')?.getBoundingClientRect(),
        own = node.getBoundingClientRect()
      if (chip) node.scrollBy({ left: chip.left + chip.width / 2 - own.left - own.width / 2, behavior })
    }
    // Zmiana szerokości, na przykład obrót telefonu, też nie może schować wybranej zakładki.
    const watcher = new ResizeObserver(() => {
      aim.current('instant')
      mark()
    })
    watcher.observe(node)
    node.addEventListener('scroll', mark, { passive: true })
    return () => {
      watcher.disconnect()
      node.removeEventListener('scroll', mark)
    }
  }, [])
  useEffect(() => {
    aim.current(settled.current && !calm() ? 'smooth' : 'instant')
    settled.current = true
  }, [chosen])
  return strip
}
