// Przejście między sekcjami po kliknięciu w menu. Kolorowe świece wyrastają z dołu i zakrywają stronę,
// nazwa sekcji wskakuje na środek, a potem zmniejsza się i siada dokładnie w nagłówku sekcji.
const leads = ['#ffa1d6', '#d3c8ff', '#a8dcff', '#d0ff63']
const RISE = 430
const FALL = 520
const SPREAD = 190
// Litery ruszają, gdy świece zakryją już środek ekranu.
const WORD = 290
const LETTER = 20
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

let moving = false

export type Route = {
  word: string
  tone: string
  // Kolejność, w której ruszają świece.
  from: 'left' | 'right' | 'center' | 'edges'
  // Wołane pod zasłoną. Zwraca nagłówek, w którym ma usiąść nazwa.
  go: () => HTMLElement | null | undefined
}

function box(node: Node) {
  const range = document.createRange()
  range.selectNodeContents(node)
  return { rect: range.getBoundingClientRect(), lines: range.getClientRects().length }
}

export async function curtain({ word, tone, from, go }: Route) {
  if (moving) return
  moving = true
  const root = document.createElement('div')
  root.className = 'curtain'
  root.setAttribute('aria-hidden', 'true')
  root.style.setProperty('--tone', tone)
  // Popover leży nad wszystkim, także nad oknem otwartym pod zasłoną.
  const lift = () => {
    if (!root.showPopover) return
    root.popover = 'manual'
    if (root.matches(':popover-open')) root.hidePopover()
    root.showPopover()
  }
  const count = innerWidth < 700 ? 5 : 9
  const lead = leads.filter((c) => c !== tone)
  const columns = Array.from({ length: count }, (_, i) => {
    const column = document.createElement('i')
    column.style.cssText = `left:${(i * 100) / count}%;width:calc(${100 / count}% + 1px);--lead:${lead[i % lead.length]}`
    return column
  })
  const title = document.createElement('b')
  const letters = [...word].map((char) => {
    const letter = document.createElement('span')
    letter.textContent = char === ' ' ? ' ' : char
    return letter
  })
  title.append(...letters)
  root.append(...columns, title)
  document.body.append(root)
  // Przewinięcie strony w trakcie zabrałoby nagłówek, do którego leci nazwa.
  root.addEventListener('wheel', (e) => e.preventDefault(), { passive: false })
  lift()

  const middle = (count - 1) / 2
  const delay = (i: number) => {
    const side = Math.abs(i - middle) / middle
    const order = { left: i / (count - 1), right: 1 - i / (count - 1), center: side, edges: 1 - side }
    return order[from] * SPREAD
  }
  let heading: HTMLElement | null | undefined
  try {
    const { width: W, height: H } = root.getBoundingClientRect()
    // Świeca jest wyższa od ekranu o kolorowe końce i knoty.
    const travel = H * 1.42
    for (const [i, column] of columns.entries())
      column.animate([{ transform: `translateY(${travel}px)` }, { transform: 'none' }], {
        duration: RISE,
        delay: delay(i),
        easing: 'cubic-bezier(0.5, 0, 0.1, 1)',
        fill: 'both',
      })
    title.style.fontSize = '100px'
    const size = box(title).rect.width / 100
    const font = Math.min((W * 0.88) / size, H * 0.46)
    title.style.fontSize = font + 'px'
    for (const [i, letter] of letters.entries())
      letter.animate(
        [
          { transform: 'translateY(112%) rotate(7deg)' },
          { transform: 'translateY(-5%) rotate(-1deg)', offset: 0.72 },
          { transform: 'none' },
        ],
        { duration: 380, delay: WORD + i * LETTER, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'both' },
      )
    await pause(RISE + SPREAD + 20)
    heading = go()
    // Okno otwarte pod zasłoną trafia nad nią, więc zasłona musi wrócić na wierzch.
    await pause(40)
    lift()
    await pause(Math.max(0, WORD + letters.length * LETTER + 300 - (RISE + SPREAD + 60)))
    for (const [i, column] of columns.entries())
      column.animate([{ transform: 'none' }, { transform: `translateY(${-travel}px)` }], {
        duration: FALL,
        delay: delay(i),
        easing: 'cubic-bezier(0.7, 0, 0.2, 1)',
        fill: 'both',
      })
    const target = heading && box(heading)
    if (heading && target && target.lines === 1 && target.rect.top < innerHeight) {
      title.classList.add('flying')
      const start = box(title).rect
      const { color, fontSize } = getComputedStyle(heading)
      const scale = parseFloat(fontSize) / font
      const origin = title.getBoundingClientRect()
      // Litery zmniejszają się do lewego górnego rogu, więc trzeba doliczyć ich odstęp w ramce.
      const x = target.rect.left - origin.left - (start.left - origin.left) * scale
      const y =
        target.rect.top +
        target.rect.height / 2 -
        origin.top -
        (start.top + start.height / 2 - origin.top) * scale
      heading.style.opacity = '0'
      await title.animate(
        [
          { transform: 'none', color: '#101015' },
          { color: '#101015', offset: 0.36 },
          { color, offset: 0.6 },
          { transform: `translate(${x}px, ${y}px) scale(${scale})`, color },
        ],
        { duration: FALL + SPREAD - 60, easing: 'cubic-bezier(0.65, 0, 0.12, 1)', fill: 'both' },
      ).finished
    } else {
      for (const [i, letter] of letters.entries())
        letter.animate([{ transform: 'none' }, { transform: 'translateY(-115%) rotate(-6deg)' }], {
          duration: 330,
          delay: i * 20,
          easing: 'cubic-bezier(0.7, 0, 0.8, 0.4)',
          fill: 'both',
        })
      await pause(FALL + SPREAD)
    }
  } finally {
    if (heading) heading.style.opacity = ''
    root.remove()
    moving = false
  }
}
