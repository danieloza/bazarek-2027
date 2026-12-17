import { useEffect, useRef, useState } from 'react'
import { calm } from '../../glide'

// Otwarcie sesji: linia wyciąga pasek spod krawędzi, punkt rysuje kurs, a za nim wyrastają świece. Drgają, aż
// TradingView narysuje notowania, i wtedy zmiata je skaner. Przy ograniczonym ruchu pasek jest od razu.
const ARRIVE = 1350
const DRAW = 860
const HEAD = 420
const GROW = 460
const ACID = '#d0ff63'
const PINK = '#ffa1d6'

// wait: ile poczekać ze startem, pace: mnożnik czasu, reveal: ile trwa odsłanianie.
type Plan = { still: boolean; pace: number; wait: number; reveal: number }
// Kolejne otwarcia są krótsze.
export const tapePlan = (again: boolean): Plan => ({
  still: calm(),
  pace: again ? 0.62 : 1,
  // Zasłona z menu odsłania paski po chwili, a świeżo otwarta strona musi najpierw się narysować.
  wait: document.querySelector('.curtain') ? 600 : performance.now() < 3000 ? 120 : 0,
  reveal: 720,
})
// Pojedynczy kurs nie ma linii ani etykiety, więc punkt rusza od razu.
export const quotePlan = (shown: boolean): Plan => ({
  still: !shown || calm(),
  pace: 0.6,
  wait: -HEAD * 0.6,
  reveal: 500,
})

export function useOpening(ready: boolean, setup: () => Plan) {
  const [plan] = useState(setup)
  const [phase, setPhase] = useState<'arrive' | 'reveal' | 'done'>(plan.still ? 'done' : 'arrive')
  const [arrived, setArrived] = useState(false)
  useEffect(() => {
    if (plan.still) return
    const id = setTimeout(() => setArrived(true), plan.wait + ARRIVE * plan.pace)
    return () => clearTimeout(id)
  }, [plan])
  useEffect(() => {
    if (phase === 'arrive' && arrived && ready) setPhase('reveal')
    if (phase !== 'reveal') return
    const id = setTimeout(() => setPhase('done'), plan.reveal)
    return () => clearTimeout(id)
  }, [phase, arrived, ready, plan])
  return { ...plan, phase }
}

// Zmyślony kurs od 0 do 1. Ten sam pasek ma zawsze ten sam.
function course(count: number, seed: number) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const walk = [0]
  for (let i = 0; i < count; i++) walk.push(walk[i] + random() - 0.44 + 0.3 * Math.sin(i * 0.55 + seed))
  const low = Math.min(...walk),
    high = Math.max(...walk)
  return walk.map((value) => (value - low) / (high - low))
}

const clamp = (value: number) => Math.min(1, Math.max(0, value))

export function TapeOpening({
  seed,
  back,
  phase,
  pace,
  wait,
  step,
}: {
  seed: number
  // Dolny pasek rysuje się od prawej do lewej.
  back?: boolean
  phase: 'arrive' | 'reveal'
  pace: number
  wait: number
  // Odstęp świec w pikselach. Bez niego ich liczba zależy od szerokości okna.
  step?: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  // Jedno płótno na pasek. Kilkadziesiąt osobno animowanych świec dusiło słabsze telefony.
  useEffect(() => {
    const node = canvas.current!
    const g = node.getContext('2d')!
    const count = Math.round(
      Math.min(44, Math.max(step ? 8 : 15, step ? node.clientWidth / step : innerWidth / 21)),
    )
    const prices = course(count, seed)
    if (back) prices.reverse()
    // Miejsce na pasku od 0 do 1, licząc od strony, z której rusza punkt.
    const candles = prices.slice(1).map((close, i) => {
      const open = prices[i]
      const along = (i + 0.5) / count
      return {
        along,
        middle: 0.72 - ((open + close) / 2) * 0.44,
        // Na tak niskim pasku prawdziwe korpusy byłyby kreskami.
        size: Math.min(0.44, 0.15 + Math.abs(close - open) * 1.3),
        color: close > open ? ACID : PINK,
        // Punkt zwalnia pod koniec drogi, więc świece rosną dokładnie wtedy, gdy je mija.
        at: wait + (HEAD + (1 - Math.sqrt(1 - along)) * DRAW) * pace,
        beat: 420 + ((i * 137) % 380),
      }
    })
    let W = 0,
      H = 0
    const fit = () => {
      const ratio = Math.min(2, devicePixelRatio)
      W = node.clientWidth
      H = node.clientHeight
      node.width = W * ratio
      node.height = H * ratio
      g.scale(ratio, ratio)
    }
    const x = (along: number) => (back ? 1 - along : along) * W
    const draw = (t: number) => {
      g.clearRect(0, 0, W, H)
      const wide = Math.min(12, Math.max(6, innerWidth * 0.008))
      for (const { along, middle, size, color, at, beat } of candles) {
        const p = clamp((t - at) / (GROW * pace))
        if (!p) continue
        // Świeca lekko przeskakuje swój rozmiar, a potem drga jak kurs na żywo.
        const grown = 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2
        const live = p < 1 ? 0 : (1 - Math.cos(((t - at - GROW * pace) / beat) * Math.PI)) / 2
        const high = size * H * grown * (1 - 0.32 * live)
        const y = middle * H + 26 * (1 - grown) - 3 * live
        g.globalAlpha = Math.min(1, p / 0.3)
        g.fillStyle = color
        g.fillRect(x(along) - wide / 2, y - high / 2, wide, high)
        g.fillRect(x(along) - 0.75, y - high / 2 - 6 * grown, 1.5, high + 12 * grown)
      }
      // Punkt kursu jedzie po świecach, a potem pulsuje na ostatniej.
      const run = (t - wait - HEAD * pace) / (DRAW * pace)
      const place = (1 - (1 - clamp(run)) ** 2) * count - 0.5
      const i = Math.min(count - 1, Math.max(0, Math.floor(place)))
      const next = Math.min(count - 1, i + 1)
      const y = candles[i].middle + (candles[next].middle - candles[i].middle) * clamp(place - i)
      const cx = x((Math.min(count - 1, Math.max(0, place)) + 0.5) / count)
      const pulse = run < 1 ? 1 : 0.8 + 0.2 * Math.cos((run - 1) * 4)
      g.globalAlpha = clamp(run * 6 + 0.1)
      const glow = g.createRadialGradient(cx, y * H, 0, cx, y * H, 24 * pulse)
      glow.addColorStop(0, '#d0ff63b3')
      glow.addColorStop(1, '#d0ff6300')
      g.fillStyle = glow
      g.fillRect(cx - 24, y * H - 24, 48, 48)
      for (const [radius, color] of [
        [7, '#d0ff6366'],
        [4, '#fff'],
      ] as const) {
        g.fillStyle = color
        g.beginPath()
        g.arc(cx, y * H, radius * pulse, 0, 7)
        g.fill()
      }
      g.globalAlpha = 1
    }
    let start = 0
    let frame = requestAnimationFrame(function tick(now) {
      start ||= now
      draw(now - start)
      frame = requestAnimationFrame(tick)
    })
    fit()
    window.addEventListener('resize', fit)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', fit)
    }
  }, [seed, back, pace, wait, step])
  return (
    <div className={'tape-opening ' + phase} aria-hidden="true">
      <div className="tape-cover">
        <canvas className="tape-session" ref={canvas} />
      </div>
      <span className="tape-scan" />
    </div>
  )
}

// Ta sama sesja nad pojedynczym kursem. Każdy symbol ma swój układ świec.
export function QuoteOpening({ id, opening }: { id: string; opening: ReturnType<typeof useOpening> }) {
  const { phase, pace, wait } = opening
  if (phase === 'done') return null
  const seed = [...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 2147483647, 7)
  return (
    <div className="quote-session">
      <TapeOpening seed={seed} phase={phase} pace={pace} wait={wait} step={15} />
    </div>
  )
}
