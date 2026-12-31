import { useEffect, type RefObject } from 'react'

// Klawiatura telefonu zasłania dół strony, więc okno z polem do pisania staje nad nią (--keys).
export function useKeys(box: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const view = window.visualViewport
    if (!on || !view) return
    const node = box.current!,
      put = () => {
        const keys = Math.max(0, innerHeight - view.height - view.offsetTop)
        node.style.setProperty('--keys', (keys > 80 ? keys : 0) + 'px')
      }
    view.addEventListener('resize', put)
    view.addEventListener('scroll', put)
    return () => {
      view.removeEventListener('resize', put)
      view.removeEventListener('scroll', put)
      node.style.removeProperty('--keys')
    }
  }, [on])
}
