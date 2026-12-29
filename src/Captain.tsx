import { profileLink } from './profile'
import { useMemo, type CSSProperties, type PointerEvent } from 'react'
import { Trophy } from 'lucide-react'
import {
  YearButton,
  Climb,
  ClockHeader,
  CfdDoor,
  Nick,
  Ready,
  Steps,
  Squad,
  Badges,
  useSeasonClock,
  type Props,
} from './Panel'
import { PlayerCard } from './PlayerCard'
import { crews, percent } from './model'
import { growth, months, simulate, teams, type Player } from './simulation'
import { holdersOf, plural, seasonOf } from './season'
import { tone } from './components/ui/plot'
import { Mark } from './Mark'
import { ChartBackdrop } from './components/ui/ChartBackdrop'
import { Sample } from './Stages'
import { useSeason } from './stage'
import './captain.css'
import { inline, point, tr } from './lang'

function teamYear(players: Player[], team: string) {
  return players[0].series.slice(1).map((_, i) => {
    const table = teams(players, i + 1)
    const at = table.findIndex((t) => t.team === team)
    return { ...table[at], place: at + 1 }
  })
}
function TeamChart({
  year,
  month,
  seek,
}: {
  year: ReturnType<typeof teamYear>
  month: number
  seek: (n: number) => void
}) {
  const max = Math.max(0, ...year.map((t) => t.value)),
    min = Math.min(0, ...year.map((t) => t.value))
  const y = (n: number) => 14 + (80 * (max - n)) / (max - min || 1)
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    seek(Math.min(year.length, Math.max(1, 1 + Math.floor((12 * (e.clientX - box.left)) / box.width))))
  }
  const current = year[month - 1]
  return (
    <div
      className="me-candles captain-chart"
      onPointerDown={pick}
      onPointerMove={(e) => {
        if (e.buttons) pick(e)
      }}
    >
      <div className="me-plot" aria-hidden="true">
        <i className="me-zero" style={{ top: y(0) + '%' }}>
          <span>0%</span>
        </i>
        {year.map(({ place, value }, i) => {
          const top = y(Math.max(0, value)),
            size = Math.max(2, Math.abs(y(value) - y(0)))
          return (
            <span
              key={i}
              className={'me-candle' + (i === month - 1 ? ' on' : '') + (place === 1 ? ' captain-win' : '')}
              style={{ '--i': i, '--up': tone(value) } as CSSProperties}
            >
              <i style={{ top: top - 4 + '%', height: size + 8 + '%' }} />
              <i style={{ top: top + '%', height: size + '%' }} />
              {place === 1 && (
                <b>
                  <Trophy size={15} />
                </b>
              )}
            </span>
          )
        })}
      </div>
      <div className="me-months" aria-hidden="true">
        {months.map((name, i) => (
          <span key={name} className={month === i + 1 ? 'on' : year[i] ? '' : 'later'}>
            <b>{name.slice(0, 3)}</b>
            <small>{year[i] ? '#' + year[i].place : '–'}</small>
          </span>
        ))}
      </div>
      <input
        type="range"
        min="1"
        max="12"
        value={month}
        aria-label={tr('Miesiąc sezonu')}
        aria-valuetext={tr`${months[month - 1]}, ${percent(current.value)}, miejsce ${current.place}`}
        onChange={(e) => seek(Math.min(year.length, +e.target.value))}
      />
    </div>
  )
}

export default function Captain({ entry, nick, provider, draft, logout, open, edit, cfd }: Props) {
  const clock = useSeasonClock()
  const { month, seek } = clock
  const { stage, month: now } = useSeason()
  const players = useMemo(() => simulate(entry, now), [entry, now])
  const year = useMemo(() => teamYear(players, nick), [players, nick])
  const current = year[month - 1]
  const change = month === 1 ? null : year[month - 2].place - current.place
  const members = useMemo(() => players.filter((p) => p.team === nick), [players, nick])
  const self = members.find((p) => p.self)
  const positions = useMemo(() => (self ? seasonOf(players, self) : []), [players, self])
  const top = useMemo(() => [...holdersOf(members)].sort((a, b) => b[1] - a[1]).slice(0, 6), [members])
  const roll = members.slice().sort((a, b) => b.series[month] - a.series[month])
  const score = (p: Player) => Number(p.series[month].toFixed(2))
  const chosen = entry ?? draft
  const waiting = stage === 'before'
  const closed = !entry && !waiting
  const line = (p: Player, i: number, extra = false) => {
    const gain = growth(p.series, month)
    return (
      <li key={p.nick} className={p.self ? 'self' : ''}>
        <span>{i + 1}</span>
        <b>
          <a className="person-link" href={profileLink(p.nick)}>
            {p.nick}
          </a>
          {p.self ? tr(' (Ty)') : ''}
        </b>
        {extra && (
          <small className="captain-gap">
            {point((growth(current.top[9].series, month) - gain).toFixed(2)) + tr(' p.p.')}
          </small>
        )}
        <strong className="captain-value" style={{ color: tone(gain) }}>
          {percent(gain)}
        </strong>
      </li>
    )
  }
  const card = (
    <PlayerCard
      {...{ nick, provider, logout }}
      account={null}
      team={nick}
      picks={closed ? [] : chosen.picks}
      wild={closed ? '' : chosen.wild}
      wildId={chosen.wildId}
      lockedAt={entry?.lockedAt}
      share={
        entry && self
          ? {
              entry,
              result: waiting
                ? undefined
                : { value: self.series[month], rank: positions[month - 1].rank, month },
            }
          : undefined
      }
      stands={closed}
    />
  )
  // Przed startem najpierw własny skład i odliczanie, a wyniki ekipy niżej, jako przykład.
  const heading = waiting ? (
    <h2 className="captain-sample">
      {tr('Twoja ekipa')} <Sample />
    </h2>
  ) : (
    <Nick nick={nick} logout={logout} />
  )
  return (
    <>
      {waiting && (
        <div className="me-top me-start">
          <ChartBackdrop seed={23} />
          <div className="me-lead">
            <Nick nick={nick} logout={logout} />
            {entry ? (
              <Ready edit={edit}>
                <CfdDoor {...{ nick, cfd }} />
              </Ready>
            ) : (
              <div className="captain-setup">
                <Steps fixed draft={{ ...draft, team: nick }} open={open}>
                  <CfdDoor {...{ nick, cfd }} />
                </Steps>
              </div>
            )}
          </div>
          {card}
        </div>
      )}
      <div className={'me-top captain' + (waiting ? ' me-block waiting' : '')}>
        <div className="me-lead">
          {heading}
          <div className="me-score captain-score">
            <strong data-score style={{ color: tone(current.value) }}>
              {percent(current.value)}
            </strong>
            <dl>
              <div>
                <dt>{tr`Ekipa · ${inline(months[month - 1])}`}</dt>
                <dd>
                  <span data-place>#{current.place}</span>
                  <small>{tr`z ${crews.length} ekip`}</small>
                </dd>
              </div>
              <div>
                <dt>{tr('Zmiana miejsca')}</dt>
                <dd>{change === null ? '—' : change === 0 ? tr('Bez zmian') : <Climb by={change} />}</dd>
              </div>
            </dl>
          </div>
          <div className="me-tell">
            <p className="me-story">
              <Trophy size={17} aria-hidden />
              {current.place === 1
                ? stage === 'during' && month === now
                  ? tr('Na razie prowadzicie. Jeśli to utrzymacie, wskażecie cel dla 1 000 zł.')
                  : tr('Wygrywacie! Wybieracie, komu przekazać 1 000 zł.')
                : tr('W wygranym miesiącu wskazujecie cel dla 1 000 zł.')}
            </p>
            {!waiting && <CfdDoor {...{ nick, cfd }} />}
          </div>
        </div>
        <div className="me-season">
          <ClockHeader {...clock} />
          <TeamChart {...{ year, month, seek }} />
          {entry && self && !waiting && month === 12 && (
            <YearButton {...{ entry, self }} moments={positions} />
          )}
        </div>
        {!waiting && card}
      </div>
      {closed && (
        <div className="captain-setup">
          <p>{tr('Zapisy na sezon 2027 są zamknięte. Kibicujesz swojej ekipie z trybun.')}</p>
        </div>
      )}
      <div className="captain-details me-block">
        <section>
          <div className="me-title">
            <h2>{tr('Dziesiątka, która się liczy')}</h2>
          </div>
          <p>{tr`${months[month - 1]} · Średnia tej dziesiątki to wynik ekipy.`}</p>
          <ol className="captain-top">{current.top.slice(0, 10).map((p, i) => line(p, i))}</ol>
          <h3>{tr('Tuż za dziesiątką')}</h3>
          <p>{tr('Do dziesiątego miejsca brakuje im')}</p>
          <ol className="captain-extra" start={11}>
            {current.top.slice(10).map((p, i) => line(p, i + 10, true))}
          </ol>
        </section>
        <div>
          <section className="captain-duel me-tile">
            <h3>{tr('Streamer kontra ekipa')}</h3>
            {self ? (
              <>
                <p>{tr('Twój wynik od stycznia')}</p>
                <strong style={{ color: tone(score(self)) }}>{percent(score(self))}</strong>
                <div>
                  <span>
                    <b data-better>{roll.filter((p) => score(p) > score(self)).length}</b> {tr('przed Tobą')}
                  </span>
                  <span>
                    <b data-worse>{roll.filter((p) => score(p) < score(self)).length}</b> {tr('za Tobą')}
                  </span>
                </div>
              </>
            ) : (
              <p>
                {closed
                  ? tr('W tym sezonie bez własnego wyniku.')
                  : tr('Porównanie pojawi się po zatwierdzeniu składu.')}
              </p>
            )}
            <p>
              {tr('Od początku roku prowadzi')} <b>{roll[0].nick}</b> ({percent(score(roll[0]))}).
            </p>
          </section>
          <section className="captain-holdings">
            <div className="me-title">
              <h2>{tr('Co trzyma ekipa')}</h2>
            </div>
            <ol>
              {top.map(([id, n]) => {
                const [country, name] = id.split(':')
                const held = self?.stocks.some((s) => s.t === name && s.country === country)
                return (
                  <li key={id} className={held ? 'held' : ''}>
                    <Mark {...{ country, name }} />
                    <b>{name}</b>
                    {held && <small>{tr('Masz też')}</small>}
                    <span>
                      {n} {plural(n, tr('osoba'), tr('osoby'), tr('osób'))}
                    </span>
                  </li>
                )
              })}
            </ol>
          </section>
        </div>
      </div>
      {entry && self && (
        <>
          <Squad {...{ entry, self, players, month }} />
          <Badges self={self} month={month} moments={positions} />
        </>
      )}
    </>
  )
}
