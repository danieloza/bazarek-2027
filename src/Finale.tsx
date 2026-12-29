import type { CSSProperties, MouseEvent } from 'react'
import { ArrowUpRight } from 'lucide-react'
import type { Entry } from './model'
import { Crews } from './Signup'
import './finale.css'
import { demo } from './demo'
import { tr } from './lang'

// Słupki w kropce: wykres, który idzie dalej, gdy Bazarek już stoi.
const bars = [
  [30, 26],
  [38, 34],
  [27, 30],
  [44, 38],
  [40, 46],
  [58, 44],
  [66, 58],
]

// Koniec projektu. Sezon 2027 na tej stronie się nie odbędzie, więc w miejscu odliczania stoi kropka,
// a z niej wychodzi się do gry CFD, która rozwija się dalej.
export function Finale({
  entry,
  team,
  play,
  join,
  label,
  cfd,
}: {
  entry: Entry | null
  team: string
  play: () => void
  join: (team: string) => void
  label: string
  cfd: { label: string; go: (e: MouseEvent<HTMLElement>) => void; warm: () => void }
}) {
  return (
    <section id="kropka" className="signup finale">
      <div className="wrap">
        <div className="signup-top">
          <div>
            <h2>{demo ? tr('Wypróbuj wszystko') : tr('Stawiamy kropkę')}</h2>
            <p>
              {demo
                ? tr(
                    'Jesteś gościem, więc konto nie jest potrzebne. Gracze, ekipy i wyniki w rankingu są wymyślone, a kursy prawdziwe. Ułóż skład i weź kartę gracza albo od razu wejdź do gry CFD.',
                  )
                : tr`Sezon 2027 na tej stronie się nie odbędzie: nie ma terminów, wyników ani nagród. ${
                    entry
                      ? tr(
                          'Twój skład i karta zostają w panelu, a gra CFD na prawdziwych kursach rozwija się dalej.',
                        )
                      : tr(
                          'Zostają skład i karta gracza dla zabawy, a gra CFD na prawdziwych kursach rozwija się dalej.',
                        )
                  }`}
            </p>
            <button className="pill solid" onClick={play}>
              {label}
              <ArrowUpRight />
            </button>
          </div>
          <button
            className="finale-dot"
            onClick={cfd.go}
            onPointerEnter={cfd.warm}
            onFocus={cfd.warm}
            aria-label={cfd.label}
          >
            <svg viewBox="0 0 140 100" aria-hidden="true">
              {bars.map(([top, height], i) => (
                <g key={i} style={{ '--i': i } as CSSProperties}>
                  <path d={`M${20 + i * 17} ${100 - top - 14}v${height + 6}`} />
                  <rect x={14 + i * 17} y={100 - top} width="12" height={height * 0.62} rx="3" />
                </g>
              ))}
            </svg>
            <b>{cfd.label}</b>
          </button>
        </div>
        <Crews
          team={team}
          fixed={!!entry}
          join={join}
          title={team ? tr`Twoja ekipa: ${team}` : tr('Wybierz ekipę')}
        />
      </div>
    </section>
  )
}
