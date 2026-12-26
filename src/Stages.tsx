import { type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { calm } from './glide'
import { curtain, type Route } from './curtain'
import { percent } from './model'
import { profileLink } from './profile'
import type { Standing } from './rank'
import { months } from './simulation'
import { sample, show, useSeason, type Stage } from './stage'
import './stages.css'

const stages: Record<Stage, Omit<Route, 'go'>> = {
  before: { word: 'Przed startem', tone: '#d0ff63', from: 'left' },
  during: { word: 'W trakcie', tone: '#a8dcff', from: 'center' },
  final: { word: 'Finał', tone: '#ffa1d6', from: 'edges' },
}

// Przełącznik etapów istnieje tylko w trybie pokazowym. Prawdziwa strona zmienia się sama, według daty.
export const StageSwitch = () => sample && <Switch />
function Switch() {
  const { stage } = useSeason()
  const turn = (next: Stage) => {
    const go = () => {
      flushSync(() => show(next))
      // Przełącznik stoi na górze pierwszej sekcji i przechodzi do innej razem z etapem.
      const here = [...document.querySelectorAll('.stage-switch')].find((el) => el.getClientRects().length)
      here?.closest('section, main')?.scrollIntoView({ behavior: 'instant' })
      here?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
      return null
    }
    if (calm()) go()
    else curtain({ ...stages[next], go })
  }
  return (
    <div className="stage-switch" role="group" aria-label="Podgląd etapu sezonu">
      <span>Podgląd</span>
      <div className="stage-tabs">
        {(Object.keys(stages) as Stage[]).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === stage}
            style={{ '--tone': stages[s].tone } as CSSProperties}
            onClick={() => s !== stage && turn(s)}
          >
            {stages[s].word}
          </button>
        ))}
      </div>
    </div>
  )
}

// Przed startem wszystkie wyniki w trybie pokazowym są przykładem. Pieczątka stoi przy każdym nagłówku,
// który je pokazuje.
export function Sample() {
  const { stage } = useSeason()
  return sample && stage === 'before' ? <span className="sample">Przykładowy sezon</span> : null
}

// Dwanaście świec: zamknięte miesiące, bieżący i te, które dopiero przyjdą.
export function SeasonLine({ leader }: { leader: Standing }) {
  const { phase, stage, month } = useSeason()
  if (!sample)
    return (
      <p className="season-line">
        {phase
          ? 'Gra trwa od 4\u00a0stycznia. Pierwsze wyniki pojawią się tutaj, gdy je policzymy.'
          : 'Gra rusza 4\u00a0stycznia o 9:00, razem z giełdami. Na starcie wszyscy mają zero.'}
      </p>
    )
  if (stage === 'before')
    return (
      <p className="season-line">
        Tak będzie wyglądać ranking, gdy ruszy gra. Gracze i wyniki są wymyślone, prawdziwe zobaczysz od
        4&nbsp;stycznia.
      </p>
    )
  return (
    <div className="season-line">
      <span aria-hidden="true">
        {months.map((m, i) => (
          <i
            key={m}
            className={i + 1 < month || stage === 'final' ? 'past' : i + 1 === month ? 'now' : ''}
            style={{ '--tall': (i * 7) % 12 } as CSSProperties}
          />
        ))}
      </span>
      {stage === 'during' ? (
        <p>
          <b>{months[month - 1]} 2027</b> {month}. miesiąc gry z dwunastu
        </p>
      ) : (
        <p>
          <b>Koniec sezonu 2027</b> Wygrywa{' '}
          <a className="person-link" href={profileLink(leader.player.nick)}>
            {leader.player.nick}
          </a>{' '}
          z wynikiem {percent(leader.score)}
        </p>
      )}
    </div>
  )
}
