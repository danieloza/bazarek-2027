import { useRef, type CSSProperties } from 'react'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { demo } from './demo'
import { mascot } from './mascots'
import { crews } from './model'
import { profileLink } from './profile'
import { sample } from './stage'
import { tr } from './lang'

// Wycięte postacie. Team bez zdjęcia dostaje zagadkową sylwetkę ze znakiem zapytania.
// face: środek twarzy (ułamek szerokości i wysokości) oraz powiększenie na małej ikonce.
const photos: Record<string, { src: string; mini: string; face: [number, number, number]; ratio?: number }> =
  {
    'Mokry Suchar': {
      src: './team-mokry-suchar.webp',
      mini: './team-mokry-suchar-mini.webp',
      face: [0.45, 0.2, 2.2],
      ratio: 945 / 800,
    },
    Patiro: { src: './team-patiro.webp', mini: './team-patiro-mini.webp', face: [0.49, 0.36, 1.4] },
    Kubon: { src: './team-kubon.webp', mini: './team-kubon-mini.webp', face: [0.53, 0.45, 1.6] },
    Xntentacion: {
      src: './team-xntentacion.webp',
      mini: './team-xntentacion-mini.webp',
      face: [0.53, 0.38, 1.35],
    },
    Lewus: { src: './team-lewus.webp', mini: './team-lewus-mini.webp', face: [0.45, 0.35, 1.7] },
    Nitro: { src: './team-nitro.webp', mini: './team-nitro-mini.webp', face: [0.57, 0.45, 1.4] },
    Ortis: { src: './team-ortis.webp', mini: './team-ortis-mini.webp', face: [0.33, 0.23, 2.3] },
    Franio: { src: './team-franio.webp', mini: './team-franio-mini.webp', face: [0.53, 0.45, 1.3] },
    'Karol Kowalczyk': {
      src: './team-karol-kowalczyk.webp',
      mini: './team-karol-kowalczyk-mini.webp',
      face: [0.51, 0.32, 1.75],
    },
    Delord: { src: './team-delord.webp', mini: './team-delord-mini.webp', face: [0.57, 0.24, 2.3] },
  }
const first = [
  'Mokry Suchar',
  'Patiro',
  'Kubon',
  'Xntentacion',
  'Lewus',
  'Nitro',
  'Ortis',
  'Karol Kowalczyk',
  'Franio',
]
const billed = [
  ...first,
  ...crews.filter((c) => !first.includes(c) && c !== 'Delord'),
  'Delord', // karuzela się zapętla, więc Delord stoi tuż obok Mokrego Suchara
]
// Wymyślone ekipy z trybu gościa stoją po kolei.
const lineup = demo ? crews : billed
const tones = ['#d0ff63', '#ffa1d6', '#a8dcff', '#d3c8ff']
// Przy trzynastu teamach ostatni miałby kolor pierwszego, a w karuzeli stoją obok siebie.
const toneAt = (i: number) => tones[i && i === lineup.length - 1 && i % 4 === 0 ? 2 : i % tones.length]

if (demo) for (const [i, team] of lineup.entries()) photos[team] = mascot(team, toneAt(i))

// Postać, której jeszcze nie znamy. Znak zapytania ma kolor tła, czyli teamu.
export const mysteryPath =
  'M50 9c-15.500 0-25 11.500-25 27 0 9.500 3.600 17.500 9.600 22.400-.4 6.300-3.400 9.600-10.600 12.100C11.500 74.700 4 82 2.500 100h95C96 82 88.500 74.700 76 70.500c-7.200-2.500-10.200-5.800-10.600-12.100C71.400 53.500 75 45.500 75 36 75 20.500 65.500 9 50 9Z'
export function Mystery() {
  return (
    <svg className="mystery" viewBox="0 0 100 100" aria-hidden="true">
      <path d={mysteryPath} />
      <text x="50" y="51" textAnchor="middle">
        ?
      </text>
    </svg>
  )
}

export function TeamCarousel({
  value,
  at,
  go,
  choose,
}: {
  value: string
  at: number
  go: (index: number) => void
  choose: (team: string) => void
}) {
  const count = lineup.length
  const drag = useRef<{ x: number; moved: boolean } | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const pick = (i: number) => {
    go(i)
    choose(lineup[i])
  }
  const turn = (by: number) => go((at + by + count) % count)
  return (
    <div className="teams">
      <div
        className="team-stage"
        ref={stage}
        role="group"
        aria-roledescription={tr('karuzela')}
        aria-label={tr('Teamy streamerów')}
        onKeyDown={(e) => {
          const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
          if (!by) return
          e.preventDefault()
          turn(by)
          // Fokus idzie za kartą na środku, żeby Enter wybierał to, co widać.
          if ((e.target as HTMLElement).matches('.team-card'))
            requestAnimationFrame(() =>
              stage.current
                ?.querySelector<HTMLElement>('.team-card[tabindex="0"]')
                ?.focus({ preventScroll: true }),
            )
        }}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, moved: false }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !e.buttons || Math.abs(e.clientX - d.x) < 46) return
          turn(e.clientX < d.x ? 1 : -1)
          drag.current = { x: e.clientX, moved: true }
        }}
        onPointerLeave={() => (drag.current = null)}
        onClickCapture={(e) => {
          // Przeciągnięcie tylko obraca karuzelę, nie wybiera karty pod palcem.
          if (drag.current?.moved) e.stopPropagation()
          drag.current = null
        }}
      >
        {lineup.map((team, i) => {
          const offset = ((i - at + count + count / 2) % count) - count / 2
          const photo = photos[team]
          const far = Math.abs(offset) > 2
          return (
            <button
              key={team}
              className={'team-card' + (photo ? ' with-photo' : '')}
              style={
                {
                  '--o': offset,
                  '--d': Math.abs(offset),
                  '--tone': toneAt(i),
                  zIndex: 9 - Math.abs(Math.round(offset)),
                } as CSSProperties
              }
              data-far={far || undefined}
              tabIndex={offset === 0 ? 0 : -1}
              aria-hidden={far || undefined}
              aria-pressed={value === team}
              aria-label={tr`Karta: Team ${team}`}
              onClick={() => pick(i)}
            >
              <span className="team-back" data-team={team} />
              {photo ? <img src={photo.src} alt="" draggable={false} /> : <Mystery />}
              <span className="team-name">
                <small>{tr('Team')}</small>
                <b className={team.length > 14 ? 'long' : ''}>{team}</b>
              </span>
              <span className="team-state">
                {value === team ? (
                  <>
                    <Check size={15} /> {tr('Twój team')}
                  </>
                ) : (
                  tr('Wybierz')
                )}
              </span>
            </button>
          )
        })}
        <button className="team-turn prev" aria-label={tr('Poprzedni team')} onClick={() => turn(-1)}>
          <ChevronLeft />
        </button>
        <button className="team-turn next" aria-label={tr('Następny team')} onClick={() => turn(1)}>
          <ChevronRight />
        </button>
      </div>
      <p className="sr-only" aria-live="polite">{tr`Team ${lineup[at]}, ${at + 1} z ${count}`}</p>
      {/* Pasek twarzy: szybki skok do teamu. Obwódka to karta na środku, zielony znak to wybrany team. */}
      <div className="team-rail" role="group" aria-label={tr('Wszystkie teamy')}>
        {lineup.map((team, i) => (
          <button
            key={team}
            type="button"
            aria-label={team}
            title={team}
            aria-pressed={value === team}
            aria-current={i === at || undefined}
            style={{ '--tone': toneAt(i) } as CSSProperties}
            onClick={() => pick(i)}
          >
            <TeamFace team={team} />
            {value === team && <Check strokeWidth={4} />}
          </button>
        ))}
      </div>
    </div>
  )
}
export const teamTone = (team: string) => toneAt(teamIndex(team))
export const teamPhoto = (team: string) => photos[team]?.src
export const teamIndex = (team: string) => Math.max(0, lineup.indexOf(team))
// Miniatura ustawiona tak, żeby twarz wypadła na środku. at to wysokość twarzy w kaflu.
function Face({ team, zoom, at }: { team: string; zoom: number; at: number }) {
  const photo = photos[team]
  if (!photo) return <Mystery />
  const [x, y, size] = photo.face
  const height = size * zoom
  return (
    <img
      src={photo.mini}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      style={{
        height: height * 100 + '%',
        // Bez szerokości leniwy obraz ma 0 px i przeglądarka nigdy go nie pobiera.
        width: height * (photo.ratio ?? 1) * 100 + '%',
        top: (at - y * height) * 100 + '%',
        left: (0.5 - x * height * (photo.ratio ?? 1)) * 100 + '%',
      }}
    />
  )
}
const toned = (team: string) => ({ '--tone': teamTone(team) }) as CSSProperties
export const TeamFace = ({ team }: { team: string }) => (
  <span className="team-face" style={toned(team)}>
    <Face team={team} zoom={1} at={0.5} />
  </span>
)
// Streamer gra pod nazwą swojego teamu, więc nazwa teamu przy graczu prowadzi do jego profilu. Dopóki nie znamy
// składów streamerów, profile ma tylko tryb pokazowy.
export const CrewLink = ({ team }: { team: string }) => {
  const face = (
    <>
      <TeamFace team={team} />
      <span>{team}</span>
    </>
  )
  return sample ? (
    <a className="crew crew-link" href={profileLink(team)}>
      {face}
    </a>
  ) : (
    <span className="crew">{face}</span>
  )
}
// Większy kafel, w którym głowa wystaje ponad krawędź. Rozmiar nadaje CSS.
export const TeamBust = ({ team }: { team: string }) => (
  <span className="team-bust" style={toned(team)}>
    <Face team={team} zoom={0.86} at={0.42} />
  </span>
)
