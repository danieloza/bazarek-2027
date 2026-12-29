import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, Pause, Play, X } from 'lucide-react'
import { useReducedMotion } from './components/ui/motion'
import { delta, percent } from './model'
import type { YearProps } from './Panel'
import { months } from './simulation'
import { yearOf } from './season'
import { sample } from './stage'
import { ShareBody } from './Share'
import './year.css'
import { tr } from './lang'

const duration = 6500
export default function Year({ entry, self, moments, close }: YearProps & { close: () => void }) {
  const { final, best, stock, peak, cash } = yearOf(self, moments)
  const [step, jump] = useState(0)
  const [paused, pause] = useState(false)
  const reduce = useReducedMotion()
  const box = useRef<HTMLDialogElement>(null)
  const time = useRef({ step: 0, ms: duration })
  const last = step === 4
  const auto = !reduce && !paused && !last
  const move = (n: number) => {
    if (n >= 0 && n <= 4 && n !== step) {
      jump(n)
      box.current?.scrollTo(0, 0)
    }
  }
  useEffect(() => {
    const el = box.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    if (time.current.step !== step) time.current = { step, ms: duration }
    if (!auto) return
    const start = performance.now()
    const id = setTimeout(() => jump(step + 1), time.current.ms)
    return () => {
      clearTimeout(id)
      time.current.ms = Math.max(0, time.current.ms - (performance.now() - start))
    }
  }, [step, auto])

  const cards = [
    [
      entry.nick,
      percent(final.value),
      cash
        ? tr('Cztery puste pola przez cały rok. Wynik został na zerze.')
        : final.value < 0
          ? tr('Rok na minusie. Zobacz, jak zmieniał się wynik.')
          : final.value > 0
            ? tr('Tyle zyskał Twój skład w 2027 roku.')
            : tr('Rok zamknięty na zero.'),
    ],
    [
      cash ? tr('Dwanaście miesięcy') : best.move < 0 ? tr('Najmniejsza strata') : tr('Najlepszy miesiąc'),
      cash ? '0,00%' : months[best.month - 1],
      cash ? tr('Od stycznia do grudnia bez żadnej zmiany.') : tr`${percent(best.move)} w jednym miesiącu.`,
    ],
    [
      cash
        ? tr('Wszystkie cztery miejsca')
        : stock.points < 0
          ? tr('Najmniejszy spadek')
          : tr('Największy wkład'),
      cash ? tr('Puste') : stock.label,
      cash ? tr('Żadna spółka nie wpłynęła na wynik.') : tr`${delta(stock.points)} w wyniku za cały rok.`,
    ],
    [tr('Najwyższe miejsce'), '#' + peak.rank, tr`${months[peak.month - 1]} 2027 · Ranking graczy`],
  ]
  const card = cards[step]
  return (
    <dialog
      className="year"
      aria-label={tr('Twój rok')}
      ref={box}
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault()
          move(step + (e.key === 'ArrowRight' ? 1 : -1))
        }
      }}
    >
      <div className="year-in" style={{ '--duration': duration + 'ms' } as CSSProperties}>
        <div
          className="year-progress"
          role="progressbar"
          aria-label={tr('Plansza')}
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={step + 1}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <i
              key={i}
              className={i < step || (i === step && (last || reduce)) ? 'done' : i === step ? 'shown' : ''}
            >
              <b style={{ animationPlayState: auto ? 'running' : 'paused' }} />
            </i>
          ))}
        </div>
        <header>
          <strong>
            {tr('Bazarek')} <span>2027</span>
          </strong>
          {!reduce && !last && (
            <button aria-label={paused ? tr('Wznów') : tr('Pauza')} onClick={() => pause(!paused)}>
              {paused ? <Play /> : <Pause />}
            </button>
          )}
          <button aria-label={tr('Zamknij')} onClick={close}>
            <X />
          </button>
        </header>
        {last ? (
          <div className="year-final">
            <ShareBody final data={{ entry, result: final }} />
          </div>
        ) : (
          <div className="year-slide" key={step} onClick={() => move(step + 1)} aria-live="polite">
            <div className="year-candles" aria-hidden>
              {[62, 42, 24, 36, 55, 33, 49, 26, 38, 78, 56, 89].map((n, i) => (
                <i key={i} style={{ '--i': i, height: ((n + step * 13) % 70) + 14 + '%' } as CSSProperties} />
              ))}
            </div>
            <div className="year-text">
              <p>{card[0]}</p>
              <h2 style={{ '--len': Math.max(6, card[1].length) } as CSSProperties}>{card[1]}</h2>
              <p>{card[2]}</p>
            </div>
          </div>
        )}
        <div className="year-nav">
          <button aria-label={tr('Poprzednia plansza')} disabled={!step} onClick={() => move(step - 1)}>
            <ArrowLeft />
          </button>
          <span>{step === 0 || last ? (sample ? tr('Symulacja') : tr('Sezon 2027')) : entry.team}</span>
          {last ? (
            <button onClick={close}>{tr('Koniec')}</button>
          ) : (
            <button aria-label={tr('Następna plansza')} onClick={() => move(step + 1)}>
              <ArrowRight />
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}
