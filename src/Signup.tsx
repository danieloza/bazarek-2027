import { type CSSProperties } from 'react'
import { ArrowUpRight, Check } from 'lucide-react'
import { crews, type Entry } from './model'
import { StageSwitch } from './Stages'
import { close, start, useSecondsTo, useSignupOpen } from './stage'
import { TeamBust, teamTone } from './Teams'
import './signup.css'
import { tr } from './lang'

export const two = (n: number) => String(n).padStart(2, '0')
// Dni, godziny, minuty i sekundy razem z miejscem, w którym stoi świeca (od 0 do 1).
export function clockParts(left: number) {
  return [
    { value: Math.floor(left / 86400), unit: tr('dni'), level: Math.min(1, left / 86400 / 31) },
    { value: Math.floor(left / 3600) % 24, unit: tr('godz'), level: (left % 86400) / 86400 },
    { value: Math.floor(left / 60) % 60, unit: tr('min'), level: (left % 3600) / 3600 },
    { value: left % 60, unit: tr('sek'), level: (left % 60) / 59 },
  ]
}

// Dwanaście kart ze streamerami. Kliknięta prowadzi do kreatora z tą ekipą.
export function Crews({
  team,
  fixed,
  join,
  title,
}: {
  team: string
  // Zatwierdzony skład i konto streamera mają już swoją ekipę.
  fixed: boolean
  join: (team: string) => void
  title: string
}) {
  return (
    <div className="signup-teams">
      <h3>{title}</h3>
      <ul>
        {crews.map((crew, i) => {
          const mine = crew === team
          const face = (
            <>
              <TeamBust team={crew} />
              <b>{crew}</b>
              {mine && <Check size={16} aria-hidden="true" />}
            </>
          )
          return (
            <li
              key={crew}
              className={mine ? 'mine' : ''}
              style={{ '--tone': teamTone(crew), '--i': i } as CSSProperties}
            >
              {fixed ? (
                <span>{face}</span>
              ) : (
                <button type="button" aria-pressed={mine} onClick={() => join(crew)}>
                  {face}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// Grudzień w trybie pokazowym: ile zostało, jak wejść i dla kogo grać. Po starcie sezonu znika, a pierwszy jest
// ranking. Na stronie dla graczy stoi w tym miejscu Finale.tsx.
export function Signup({
  entry,
  team,
  fixed,
  play,
  join,
  label,
}: {
  entry: Entry | null
  team: string
  fixed: boolean
  play: () => void
  join: (team: string) => void
  label: string
}) {
  // Do końca zapisów licznik pokazuje czas na zmiany, potem czas do otwarcia giełd.
  const open = useSignupOpen()
  const left = useSecondsTo(open ? close : start)
  const started = !open && !left
  const parts = clockParts(left)
  return (
    <section id="zapisy" className="signup">
      <div className="wrap">
        <StageSwitch />
        <div className="signup-top">
          <div>
            <h2>{started ? tr('Gramy od 4 stycznia') : tr('Startujemy 4 stycznia')}</h2>
            <p>
              {started
                ? tr(
                    'Składy są zamknięte do końca roku. Każda spółka ruszyła od ceny otwarcia, takiej samej dla wszystkich.',
                  )
                : !open
                  ? tr(
                      'Składy są zamknięte. Gra rusza z otwarciem giełd, każda spółka od ceny otwarcia, takiej samej dla wszystkich.',
                    )
                  : entry
                    ? tr('Twój skład jest zatwierdzony. Do końca 30 grudnia możesz go jeszcze zmienić.')
                    : tr(
                        'Zapisy i zmiany do 30 grudnia. Kto wybierze tę samą spółkę, startuje od tej samej ceny otwarcia.',
                      )}
            </p>
            <button className="pill solid" onClick={play}>
              {label}
              <ArrowUpRight />
            </button>
          </div>
          {!started && (
            <div
              className="signup-clock"
              role="timer"
              aria-label={tr`${open ? tr('Do końca zapisów') : tr('Do startu gry')}: ${parts[0].value} dni i ${parts[1].value} godz.`}
            >
              {parts.map(({ value, unit, level }) => (
                <span key={unit} aria-hidden="true" style={{ '--level': level.toFixed(3) } as CSSProperties}>
                  <b>{two(value)}</b>
                  <small>{unit}</small>
                </span>
              ))}
            </div>
          )}
        </div>
        <Crews {...{ team, fixed, join }} title={team ? tr`Grasz dla: ${team}` : tr('Dla kogo grasz?')} />
      </div>
    </section>
  )
}
