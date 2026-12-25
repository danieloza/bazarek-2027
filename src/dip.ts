import { flushSync } from 'react-dom'
import { calm } from './glide'

// Skromne wejście na stronę CFD. Z klikniętego przycisku rozlewa się limonkowe koło, a zaraz za nim ciemne,
// w kolorze, od którego ta strona się zaczyna, więc jedno przechodzi w drugie bez mignięcia.
const TIME = 620
const GAP = 110
const colors = ['#d0ff63', '#101015']

let moving = false

// go zmienia widok pod kołem, a meanwhile robi w tym czasie coś pożytecznego.
// Bez przycisku koło rusza ze środka ekranu.
export async function dip(go: () => void, meanwhile: () => void, from?: Element) {
  if (calm()) return go()
  if (moving) return
  moving = true
  const box = from?.getBoundingClientRect() ?? new DOMRect(0, 0, innerWidth, innerHeight)
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  // Sięga do najdalszego rogu.
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 2
  const root = document.createElement('div')
  root.className = 'dip'
  root.setAttribute('aria-hidden', 'true')
  const drops = colors.map((color) => {
    const drop = document.createElement('i')
    drop.style.cssText = `left:${x - radius}px;top:${y - radius}px;width:${radius * 2}px;height:${radius * 2}px;background:${color}`
    return drop
  })
  root.append(...drops)
  root.addEventListener('wheel', (e) => e.preventDefault(), { passive: false })
  document.body.append(root)
  try {
    const moves = drops.map((drop, i) =>
      drop.animate(
        { transform: ['scale(0)', 'scale(1)'] },
        { duration: TIME, delay: i * GAP, easing: 'cubic-bezier(0.6, 0, 0.3, 1)', fill: 'both' },
      ),
    )
    // Kiedy koło już ruszy, prowadzi je sama przeglądarka, więc praca strony go nie szarpnie.
    void moves[0].ready.then(meanwhile)
    await Promise.all(moves.map((move) => move.finished))
    flushSync(go)
  } finally {
    root.remove()
    moving = false
  }
}
