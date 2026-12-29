import { type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { calm } from './glide'
import { curtain, type Route } from './curtain'
import { percent } from './model'
import { profileLink } from './profile'
import type { Standing } from './rank'
import { months } from './simulation'
import { sample, season, show, useSeason, type Stage } from './stage'
import './stages.css'
import { tr, words } from './lang'

const stages: Record<Stage, Omit<Route, 'go'>> = words({
  before: { word: 'Przed startem', tone: '#d0ff63', from: 'left' },
  during: { word: 'W trakcie', tone: '#a8dcff', from: 'center' },
  final: { word: 'Finał', tone: '#ffa1d6', from: 'edges' },
})

// Przełącznik etapów istnieje tylko w trybie pokazowym. Prawdziwa strona zmienia się sama, według daty.
export const StageSwitch = () => season && <Switch />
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
    <div className="stage-switch" role="group" aria-label={tr('Podgląd etapu sezonu')}>
      <span>{tr('Podgląd')}</span>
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
  return sample && stage === 'before' ? <span className="sample">{tr('Przykładowy sezon')}</span> : null
}

// Dwanaście świec: zamknięte miesiące, bieżący i te, które dopiero przyjdą.
export function SeasonLine({ leader }: { leader: Standing }) {
  const { stage, month } = useSeason()
  if (!season && sample)
    return (
      <p className="season-line">
        {tr(
          'Gracze, ekipy i wyniki są wymyślone, żeby pokazać, jak działa ranking. Kursy na stronie są prawdziwe.',
        )}
      </p>
    )
  if (!sample)
    return (
      <p className="season-line">
        {tr('Bez sezonu ranking zostaje na zerze. Zatwierdzony skład i tak znajdziesz niżej, na liście.')}
      </p>
    )
  if (stage === 'before')
    return (
      <p className="season-line">
        {tr(
          'Tak będzie wyglądać ranking, gdy ruszy gra. Gracze i wyniki są wymyślone, prawdziwe zobaczysz od 4 stycznia.',
        )}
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
          <b>{months[month - 1]} 2027</b> {tr`${month}. miesiąc gry z dwunastu`}
        </p>
      ) : (
        <p>
          <b>{tr('Koniec sezonu 2027')}</b> {tr('Wygrywa')}{' '}
          <a className="person-link" href={profileLink(leader.player.nick)}>
            {leader.player.nick}
          </a>{' '}
          {tr`z wynikiem ${percent(leader.score)}`}
        </p>
      )}
    </div>
  )
}
