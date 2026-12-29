import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { ArrowDown, ArrowUpRight, Pause, Play } from 'lucide-react'
import { centered, END, LAST, paint, STEP, WORDS } from './drift'
import { glide, topOf } from '../../glide'
import { useRevive } from '../../revive'
import type { Spot } from '../../Film'
import { demo } from '../../demo'
import { season } from '../../stage'
import { language, tr, words } from '../../lang'

const lines = words([
  'Cztery spółki. Jeden rok. Pobijesz S&P 500?',
  'Wybierz dwie spółki z warszawskiej giełdy.',
  'Dołóż dwie spółki z zagranicy.',
  'Każda spółka to 25% twojego wyniku.',
])
function Seal() {
  return (
    <div className="seal" aria-label={tr('Druga edycja, sezon 2027')}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <path id="circle" d="M60 60m-45 0a45 45 0 1 1 90 0a45 45 0 1 1 -90 0" />
        </defs>
        <circle r="59" cx="60" cy="60" fill="var(--acid)" />
        <text>
          <textPath href="#circle" textLength="281">
            {tr('EDYCJA DRUGA ✦ EDYCJA DRUGA ✦')}{' '}
          </textPath>
        </text>
      </svg>
      <strong>2027</strong>
    </div>
  )
}
export function Hero({
  play,
  film,
  label,
  cfd,
  covered,
  next,
}: {
  play: () => void
  film: (from: Spot) => void
  label: string
  // Drugie wejście: gra na CFD za pieniądze na niby. warm wczytuje jej stronę, zanim ktoś kliknie.
  cfd: { label: string; go: (e: MouseEvent<HTMLElement>) => void; warm: () => void }
  covered: boolean
  // Sekcja zaraz za intro.
  next: { id: string; name: string }
}) {
  const stage = useRef<HTMLDivElement>(null)
  const [paused, setPaused] = useState(false)
  const [pokes, poke] = useState(0)
  const [index, setIndex] = useState(0),
    [ending, setEnding] = useState(0)
  const [life, revive] = useRevive(),
    lang = language.view()
  const controls = useRef({ paused, covered })
  controls.current = { paused, covered }
  const measure = useRef(() => {})
  useEffect(() => {
    const track = stage.current!,
      cv = track.querySelector<HTMLCanvasElement>('.scene')!
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const hide = () => {
      cv.style.opacity = ''
      track.removeAttribute('data-gl')
    }
    const onLost = () => {
      hide()
      revive()
    }
    cv.addEventListener('webglcontextlost', onLost)
    const gl = cv.getContext('webgl2', { alpha: false, antialias: true, premultipliedAlpha: true })
    let scene: ReturnType<typeof paint> | undefined
    try {
      if (gl) scene = paint(cv, gl, calm)
    } catch {
      hide()
      if (gl?.isContextLost()) revive()
    }
    const settle = (measure.current = () => scene?.settle())
    let target = 0,
      current = 0,
      last = 0,
      clock = 0,
      frame = 0,
      x = 0,
      y = 0,
      mx = 0,
      my = 0,
      visible = false
    const read = () => {
      const r = track.getBoundingClientRect()
      target = calm ? 0 : END * Math.max(0, Math.min(1, -r.top / Math.max(1, r.height - cv.clientHeight)))
    }
    const resize = () => {
      scene?.resize()
      hide()
      read()
    }
    const hover = (e: PointerEvent) => {
      x = (e.clientX / innerWidth) * 2 - 1
      y = 1 - (e.clientY / innerHeight) * 2
    }
    const draw = (time: number) => {
      if (!visible) return
      frame = requestAnimationFrame(draw)
      const move = !calm && !controls.current.paused && !controls.current.covered && !document.hidden
      const dt = Math.min(time - last, 60)
      if (!move && current === target && cv.style.opacity === '1') return
      if (dt < 15) return
      last = time
      if (move) {
        clock += dt / 1000
        mx += (x - mx) * 0.055
        my += (y - my) * 0.055
      }
      current += (target - current) * (move ? 1 - Math.pow(0.9, dt / 16) : 1)
      if (Math.abs(target - current) < 0.00025) current = target
      const idx = Math.min(WORDS.length - 1, Math.round(current / STEP)),
        end = current > LAST + 0.328 ? 2 : current > LAST + 0.14 ? 1 : 0
      if (track.dataset.slide !== String(idx)) {
        setIndex(idx)
        track.dataset.slide = String(idx)
      }
      if (track.dataset.end !== String(end)) {
        setEnding(end)
        track.dataset.end = String(end)
      }
      track.style.setProperty('--pos', String(current / END))
      track.style.setProperty('--fade', String(Math.max(0, 1 - current * 10)))
      track.style.setProperty('--sink', String(Math.min(1, Math.max(0, (current - LAST - 0.018) / 0.08))))
      scene?.frame(current, clock, mx, my)
      // Zapas pod spodem rusza się tylko wtedy, gdy widać go zamiast sceny 3D.
      const gl3d = cv.style.opacity === '1'
      track.toggleAttribute('data-gl', gl3d)
      if (!gl3d) track.style.setProperty('--at', centered(current).toFixed(4))
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      cancelAnimationFrame(frame)
      if (visible) {
        read()
        current = target
        hide()
        frame = requestAnimationFrame(draw)
      }
    })
    observer.observe(track)
    track.addEventListener('animationend', settle)
    track.addEventListener('transitionend', settle)
    window.addEventListener('resize', resize)
    window.addEventListener('scroll', read, { passive: true })
    window.addEventListener('pointermove', hover)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      cv.removeEventListener('webglcontextlost', onLost)
      scene?.stop()
      track.removeEventListener('animationend', settle)
      track.removeEventListener('transitionend', settle)
      window.removeEventListener('resize', resize)
      window.removeEventListener('scroll', read)
      window.removeEventListener('pointermove', hover)
    }
  }, [life, lang])
  useEffect(() => measure.current(), [index, ending, label])
  function jump(i: number) {
    const t = stage.current!
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.getElementById(next.id)?.scrollIntoView()
      return
    }
    // Za hasłami są jeszcze dwa panele.
    const offset = (i === WORDS.length ? LAST + 0.245 : i > WORDS.length ? END : i * STEP) / END
    glide(() => t.offsetTop + (t.clientHeight - t.children[0].clientHeight) * offset)
  }
  return (
    <section className="track" ref={stage} aria-label={tr('Prezentacja edycji 2027')}>
      <div className={'stage end' + ending + (paused ? ' paused' : '')}>
        <div className="backdrop" aria-hidden="true">
          {WORDS.map((word, i) => (
            <div key={word} style={{ '--i': i } as CSSProperties}>
              {word}
            </div>
          ))}
          <img className="poster" src="./bull.webp" alt="" />
        </div>
        <canvas className="scene" key={life + lang} aria-hidden="true" />
        <h1 className="sr-only">{tr('Bazarek Finansowy 2027. Bezpłatna gra giełdowa.')}</h1>
        <div className="scene-steps" aria-label={tr('Przejdź do slajdu')}>
          {WORDS.map((word, i) => (
            <button
              key={word}
              aria-label={word}
              aria-current={i === index && !ending}
              onClick={() => jump(i)}
            >
              0{i + 1}
            </button>
          ))}
        </div>
        <div className="rail" />
        <Seal />
        <div className="hero-panel left-panel">
          <h2>{tr('Grasz też dla swojej ekipy.')}</h2>
          <p>
            {season
              ? tr('Co miesiąc zwycięska społeczność wybiera cel charytatywny, na który trafi 1 000 zł.')
              : demo
                ? tr('Dwanaście wymyślonych społeczności. Maskotka Twojej trafi na kartę gracza.')
                : tr('Dwunastu streamerów, dwanaście społeczności. Twarz Twojej trafi na kartę gracza.')}
          </p>
        </div>
        <div className="hero-panel right-panel">
          <h2>{tr('Masz własny typ?')}</h2>
          <p>{tr('Od złota po kartę kolekcjonerską. Dodaj go do składu jako dziką kartę.')}</p>
        </div>
        <div className="hero-caption">
          <p key={index}>
            {index === 0 ? (
              <>
                {tr('Cztery spółki. Jeden rok.')} <span>{tr('Pobijesz S&P 500?')}</span>
              </>
            ) : (
              lines[index]
            )}
          </p>
          <div className="hero-go">
            <button className="pill solid" onClick={play}>
              {label}
              <ArrowUpRight />
            </button>
            <button className="hero-cfd" onClick={cfd.go} onPointerEnter={cfd.warm} onFocus={cfd.warm}>
              {cfd.label}
              <svg viewBox="0 0 22 22" aria-hidden="true">
                <path d="M4 5v13M11 2v13M18 6v14" />
                <rect x="2" y="8" width="4" height="7" rx="1" />
                <rect x="9" y="4" width="4" height="8" rx="1" />
                <rect x="16" y="9" width="4" height="8" rx="1" />
              </svg>
            </button>
          </div>
        </div>
        <div className="hero-tools">
          <button
            onClick={(e) => {
              // WebKit po dotknięciu nie przenosi fokusu na przycisk otwierający dialog.
              e.currentTarget.focus({ preventScroll: true })
              const box = e.currentTarget.getBoundingClientRect()
              film({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
            }}
            aria-label={tr('Spekulujesz? Obejrzyj film')}
          >
            <span aria-hidden="true">
              {[6, 9, 13, 17, 12, 6, 3].map((h, i) => (
                <i key={i} style={{ height: h, '--i': i } as CSSProperties} />
              ))}
            </span>
            {tr('Spekulujesz?')}
          </button>
          <button
            aria-label={paused ? tr('Wznów animację') : tr('Wstrzymaj animację')}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>
        </div>
        <button
          className="scroll-next"
          onClick={() => {
            poke(pokes + 1)
            if (ending === 2) glide(() => topOf(document.getElementById(next.id)!))
            else jump(ending === 1 ? WORDS.length + 1 : index + 1)
          }}
        >
          {ending === 2 ? next.name : tr('Przewiń')}{' '}
          <span>
            {/* Po kliknięciu strzałka wypada dołem i wraca górą. */}
            <ArrowDown size={18} key={pokes} className={pokes ? 'dropped' : undefined} />
          </span>
        </button>
      </div>
    </section>
  )
}
