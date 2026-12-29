import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowUpRight, Play, X } from 'lucide-react'
import { crash, IMPACT } from './film-crash'
import './film.css'
import { tr } from './lang'

export type Spot = { x: number; y: number }
const id = 'yMjtz8bpIdQ'
const watch = 'https://www.youtube.com/watch?v=' + id
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
// Stały rozrzut liter po upadku, żeby napis za każdym razem wyglądał tak samo.
const letters = (word: string, name: string) => (
  <span className={name} aria-hidden="true">
    {[...word].map((letter, i) => (
      <i key={i} style={{ '--i': i, '--r': Math.sin(i * 5.3 + 1) } as CSSProperties}>
        {letter}
      </i>
    ))}
  </span>
)

export function Film({ from, close }: { from: Spot; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const screen = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [leaving, setLeaving] = useState(false)
  // YouTube nie odtwarza filmu na stronie otwartej z dysku ani bez sieci. Zostaje link.
  const blocked = location.protocol === 'file:' || !navigator.onLine

  useEffect(() => {
    const el = dialog.current!
    const calm = still()
    el.showModal()
    document.body.style.overflow = 'hidden'
    const quiet = calm ? undefined : crash(canvas.current!, () => screen.current!.getBoundingClientRect())
    // Ładowanie YouTube przycina klatki, dlatego ramka wchodzi dopiero, gdy okno już stoi.
    const timer = setTimeout(() => setPlaying(true), calm ? 0 : IMPACT + 480)
    return () => {
      clearTimeout(timer)
      quiet?.()
      document.body.style.overflow = ''
    }
  }, [])
  const leave = () => {
    if (leaving) return
    // Zamyka samo okno, bo tylko wtedy przeglądarka oddaje fokus przyciskowi, który je otworzył.
    if (still()) return dialog.current?.close()
    setPlaying(false)
    setLeaving(true)
    setTimeout(() => dialog.current?.close(), 520)
  }

  return (
    <dialog
      ref={dialog}
      className="film"
      aria-label={tr('Film: Spekulujesz – Bankrutujesz!')}
      data-leaving={leaving || undefined}
      style={{ '--x': from.x + 'px', '--y': from.y + 'px' } as CSSProperties}
      onCancel={(e) => {
        e.preventDefault()
        leave()
      }}
      onClose={close}
      onClick={(e) => !(e.target as Element).closest('.film-drop, .film-foot, .film-close') && leave()}
    >
      <div className="film-night" />
      <canvas ref={canvas} aria-hidden="true" />
      <button className="film-close" aria-label={tr('Zamknij film')} onClick={leave}>
        <X size={22} />
      </button>
      <div className="film-stage">
        <h2 aria-label={tr('Spekulujesz – Bankrutujesz!')}>
          {letters(tr('SPEKULUJESZ'), 'film-up')}
          {letters(tr('BANKRUTUJESZ'), 'film-down')}
        </h2>
        <div className="film-drop">
          <div className="film-screen" ref={screen}>
            {blocked ? (
              <div className="film-wait">
                <p>{tr('Film działa tylko na stronie w internecie.')}</p>
                <a className="pill lime" href={watch} target="_blank" rel="noreferrer">
                  {tr('Obejrzyj na YouTube')} <ArrowUpRight />
                </a>
              </div>
            ) : (
              <div className="film-wait" aria-hidden="true">
                <Play size={34} fill="currentColor" />
              </div>
            )}
            {playing && !blocked && (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&hl=pl`}
                title={tr('Spekulujesz – Bankrutujesz! Kanał Giełdowy')}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                data-loaded={loaded || undefined}
                onLoad={() => setLoaded(true)}
              />
            )}
          </div>
        </div>
        <div className="film-foot">
          <span>
            <b>{tr('Kanał Giełdowy')}</b> {tr('na YouTube')}
          </span>
          <a href={watch} target="_blank" rel="noreferrer">
            {tr('Otwórz w YouTube')} <ArrowUpRight size={16} />
          </a>
        </div>
      </div>
    </dialog>
  )
}
