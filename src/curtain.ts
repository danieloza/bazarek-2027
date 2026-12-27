// Przejście między sekcjami po kliknięciu w menu. Kolorowe świece wyrastają z dołu i zakrywają stronę,
// nazwa sekcji wskakuje na środek, a potem zmniejsza się i siada dokładnie w nagłówku sekcji.
// Ta sama zasłona prowadzi na stronę platformy i z powrotem.
const leads = ['#ffa1d6', '#d3c8ff', '#a8dcff', '#d0ff63']
const RISE = 430
const FALL = 520
const SPREAD = 190
// Litery ruszają, gdy świece zakryją już środek ekranu.
const WORD = 290
const LETTER = 20
// Tyle strona czeka na platformę, na serwer gry i na widok pod zasłoną, zanim i tak się odsłoni.
const AWAY = 15_000
const HOME = 6000
const VIEW = 3000
// Tyle dłużej stoi nick gracza, który właśnie się zalogował.
const GREET = 200
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

let moving = false

type Heading = HTMLElement | null | undefined
type Look = {
  word: string
  tone: string
  // Kolejność, w której ruszają świece.
  from: 'left' | 'right' | 'center' | 'edges'
}
export type Route = Look & {
  // Wołane pod zasłoną. Zwraca nagłówek, w którym ma usiąść nazwa.
  go: () => Heading
}

function box(node: Node) {
  const range = document.createRange()
  range.selectNodeContents(node)
  return { rect: range.getBoundingClientRect(), lines: range.getClientRects().length }
}

// Wiesza zasłonę nad stroną. Bez rise() świece od razu zakrywają cały ekran.
function hang({ word, tone, from }: Look) {
  const root = document.createElement('div')
  root.className = 'curtain'
  root.setAttribute('aria-hidden', 'true')
  root.style.setProperty('--tone', tone)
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
    letter.textContent = char === ' ' ? '\u00a0' : char
    return letter
  })
  title.append(...letters)
  root.append(...columns, title)
  document.body.append(root)
  // Przewinięcie strony w trakcie zabrałoby nagłówek, do którego leci nazwa.
  root.addEventListener('wheel', (e) => e.preventDefault(), { passive: false })
  // Popover leży nad wszystkim, także nad oknem otwartym pod zasłoną.
  const lift = () => {
    if (!root.showPopover || !root.isConnected) return
    root.popover = 'manual'
    if (root.matches(':popover-open')) root.hidePopover()
    root.showPopover()
  }
  lift()

  const middle = (count - 1) / 2
  const delay = (i: number) => {
    const side = Math.abs(i - middle) / middle
    const order = { left: i / (count - 1), right: 1 - i / (count - 1), center: side, edges: 1 - side }
    return order[from] * SPREAD
  }
  const { width: W, height: H } = root.getBoundingClientRect()
  // Świeca jest wyższa od ekranu o kolorowe końce i knoty.
  const travel = H * 1.42
  title.style.fontSize = '100px'
  const size = box(title).rect.width / 100
  const font = Math.min((W * 0.88) / Math.max(size, 1), H * 0.46)
  title.style.fontSize = font + 'px'
  let heading: Heading

  return {
    lift,
    rise() {
      for (const [i, column] of columns.entries())
        column.animate([{ transform: `translateY(${travel}px)` }, { transform: 'none' }], {
          duration: RISE,
          delay: delay(i),
          easing: 'cubic-bezier(0.5, 0, 0.1, 1)',
          fill: 'both',
        })
    },
    // Zwraca chwilę, w której nazwa stoi już cała i da się ją przeczytać.
    speak(wait: number) {
      for (const [i, letter] of letters.entries())
        letter.animate(
          [
            { transform: 'translateY(112%) rotate(7deg)' },
            { transform: 'translateY(-5%) rotate(-1deg)', offset: 0.72 },
            { transform: 'none' },
          ],
          { duration: 380, delay: wait + i * LETTER, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'both' },
        )
      return letters.length ? wait + letters.length * LETTER + 300 : 0
    },
    async fall(to: Heading) {
      heading = to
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
    },
    drop() {
      if (heading) heading.style.opacity = ''
      root.remove()
    },
  }
}

// Zwraca false, gdy inna zasłona jest już w drodze. Wtedy go się nie wykona.
export async function curtain({ go, ...look }: Route) {
  if (moving) return false
  moving = true
  const sheet = hang(look)
  try {
    sheet.rise()
    const read = sheet.speak(WORD)
    await pause(RISE + SPREAD + 20)
    const heading = go()
    // Okno otwarte pod zasłoną trafia nad nią, więc zasłona musi wrócić na wierzch.
    await pause(40)
    sheet.lift()
    await pause(Math.max(0, read - (RISE + SPREAD + 60)))
    await sheet.fall(heading)
  } finally {
    sheet.drop()
    moving = false
  }
  return true
}

// Wyjście na stronę platformy. Świece zakrywają stronę i zostają, aż przeglądarka pokaże tamtą.
export async function depart(look: Look, href: string) {
  if (moving) return
  moving = true
  const sheet = hang(look)
  let over = false
  const end = () => {
    if (over) return
    over = true
    removeEventListener('pageshow', back)
    sheet.drop()
    moving = false
  }
  // Po „wstecz” przeglądarka oddaje stronę z pamięci taką, jaka była, czyli zakrytą.
  const back = (e: PageTransitionEvent) => e.persisted && end()
  addEventListener('pageshow', back)
  sheet.rise()
  sheet.speak(WORD)
  await pause(RISE + SPREAD)
  if (over) return
  location.assign(href)
  // Platforma nie odpowiada albo gracz zatrzymał wczytywanie.
  await pause(AWAY)
  if (!over) await sheet.fall(null)
  end()
}

// Powrót z platformy. Pierwszą klatkę zakrywa już sam index.html (data-door), a tu przejmuje ją zasłona.
// view czeka na serwer gry i mówi, co napisać, jak pokazać widok i czy jest już gotowy.
export async function arrive(
  view: Promise<unknown>,
  scene: () => Omit<Route, 'tone' | 'from'>,
  ready: () => boolean,
) {
  const page = document.documentElement
  moving = true
  await Promise.race([view, pause(HOME)])
  const { word, go } = scene()
  const sheet = hang({ word, tone: getComputedStyle(page).getPropertyValue('--tone').trim(), from: 'center' })
  delete page.dataset.door
  try {
    const read = pause(word ? sheet.speak(0) + GREET : 0)
    // Litery muszą ruszyć, zanim nowy widok zajmie przeglądarkę.
    await pause(60)
    const heading = go()
    sheet.lift()
    for (const end = performance.now() + VIEW; !ready() && performance.now() < end;) await pause(50)
    await read
    sheet.lift()
    await sheet.fall(word ? heading : null)
  } finally {
    sheet.drop()
    moving = false
  }
}
