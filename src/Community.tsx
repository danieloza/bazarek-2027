import { profileLink } from './profile'
import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Crown, Trophy, UsersRound } from 'lucide-react'
import { months, teams, type Player } from './simulation'
import { percent } from './model'
import { MonthPicker } from './MonthPicker'
import { Sample } from './Stages'
import { fold, FoldButton } from './Fold'
import { demo } from './demo'
import { sample, season, useSeason } from './stage'
import { Mystery, TeamBust, teamPhoto, teamTone } from './Teams'
import './community.css'
import { tr } from './lang'

type Group = ReturnType<typeof teams>[number]

// Giloszowa rozeta, jak na banknocie. Ten sam motyw jest na rewersie dzikiej karty.
const rosette = Array.from({ length: 11 }, (_, k) => {
  const dots = Array.from({ length: 121 }, (_, i) => {
    const a = (i / 60) * Math.PI
    const r = 26 + k * 7 + Math.sin(a * 9 + k * 0.5) * (4 + k * 0.7)
    return (100 + Math.cos(a) * r).toFixed(1) + ' ' + (100 + Math.sin(a) * r).toFixed(1)
  })
  return 'M' + dots.join('L')
}).join('')
const confetti = Array.from({ length: 22 }, (_, i) => ({
  '--x': ((i * 37 + 11) % 100) + '%',
  '--y': ((i * 53 + 7) % 72) + '%',
  '--turn': `${(i * 71) % 360}deg`,
  '--late': -((i * 0.83) % 7) + 's',
  '--c': ['#d0ff63', '#ffa1d6', '#d3c8ff', '#a8dcff', '#fff'][i % 5],
}))

// Zwycięzca miesiąca stoi za czekiem. Postać i czek ruszają się z różną prędkością, stąd głębia.
// Czek obiecuje pieniądze, więc ma go tylko tryb pokazowy.
function Prize({ best, month, open }: { best: Group; month: number; open: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const photo = teamPhoto(best.team)
  const tilt = (x: number, y: number) => {
    box.current?.style.setProperty('--px', x.toFixed(3))
    box.current?.style.setProperty('--py', y.toFixed(3))
  }
  const follow = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const b = e.currentTarget.getBoundingClientRect()
    tilt(((e.clientX - b.left) / b.width) * 2 - 1, ((e.clientY - b.top) / b.height) * 2 - 1)
  }
  return (
    <div
      className="charity"
      ref={box}
      style={{ '--tone': teamTone(best.team) } as CSSProperties}
      onPointerMove={follow}
      onPointerLeave={() => tilt(0, 0)}
    >
      <div className="prize-stage" aria-hidden="true">
        <span className="prize-rays" />
        <span className="prize-word">{best.team}</span>
        {confetti.map((style, i) => (
          <i key={i} style={style as CSSProperties} />
        ))}
      </div>
      <div className="prize-star" key={best.team + month} aria-hidden="true">
        {photo ? <img src={photo} alt="" draggable={false} loading="lazy" /> : <Mystery />}
      </div>
      <div className="cheque-shade">
        <div className="cheque">
          <svg className="cheque-print" viewBox="0 0 200 200" aria-hidden="true">
            <path d={rosette} />
          </svg>
          <div className="cheque-top">
            <span>
              <Trophy size={15} /> {tr('Czek na dobry cel')}
            </span>
            <span>{months[month - 1]} 2027</span>
          </div>
          <strong>{tr('1 000 zł')}</strong>
          <dl>
            <div>
              <dt>{open ? tr('Cel wybierze') : tr('Cel wybiera')}</dt>
              <dd>
                {tr('Team')}{' '}
                <a className="person-link" href={profileLink(best.team)}>
                  {best.team}
                </a>
              </dd>
            </div>
            <div>
              <dt>{tr('Paczka edukacyjna dla')}</dt>
              <dd>
                {best.leader ? (
                  <a className="person-link" href={profileLink(best.leader.nick)}>
                    {best.leader.nick}
                  </a>
                ) : (
                  tr('lidera tego teamu')
                )}
              </dd>
            </div>
          </dl>
          <small aria-hidden="true">{tr('Bazarek 2027 · wzór · ').repeat(9)}</small>
        </div>
      </div>
    </div>
  )
}

function Leader({
  group: { team, streamer, streamerPlace, streamerValue, personal },
  leader,
  select,
}: {
  group: Group
  leader: Player
  select: (p: Player) => void
}) {
  return (
    <div>
      <p>
        {tr('Lider miesiąca ·')}{' '}
        <b>
          <a className="person-link" href={profileLink(leader.nick)}>
            {leader.nick}
          </a>
        </b>{' '}
        ({percent(personal)})
      </p>
      {leader !== streamer && (
        <p>
          {tr`${team} też gra ·`} <b>{tr`${streamerPlace}. miejsce w teamie`}</b> ({percent(streamerValue)})
        </p>
      )}
      <a href="#ranking" onClick={() => select(leader)}>
        {tr('Roczny wykres lidera')} <ArrowUpRight size={15} />
      </a>
    </div>
  )
}

export function Community({
  players,
  select,
  play,
  join,
  label,
}: {
  players: Player[]
  select: (p: Player) => void
  play: () => void
  join?: (team: string) => void
  label: string
}) {
  const { stage, month: now } = useSeason()
  // W trakcie sezonu od razu widać bieżący miesiąc, po nim grudzień.
  const [month, change] = useState(stage === 'before' ? 1 : now)
  // Bez wyników wszystkie teamy mają zero i stoją w swojej stałej kolejności.
  const groups = useMemo(() => teams(players, now && month), [players, now, month])
  const [full, unfold] = useState(false)
  const own = players.find((p) => p.self)?.team
  const [top, bottom] = [groups[0].value, groups[groups.length - 1].value]
  // Pasek pokazuje miejsce między najsłabszym a najlepszym teamem miesiąca.
  const fill = (g: Group) => (now ? 0.12 + (0.88 * (g.value - bottom)) / (top - bottom || 1) : 0)
  return (
    <section id="spolecznosci" className="communities">
      <div className="wrap">
        <div className="community-header">
          <small className="kicker">
            <UsersRound size={17} />{' '}
            {demo ? tr`${groups.length} wymyślonych ekip` : tr`${groups.length} teamów streamerów`}
          </small>
          <h2>{tr('Społeczności')}</h2>
          <Sample />
          <p>
            {season
              ? tr(
                  'Liczy się średni wynik dziesięciu najlepszych osób z każdego teamu. Wybierz miesiąc i sprawdź, kto decyduje o celu charytatywnym.',
                )
              : sample
                ? tr(
                    'Liczy się średni wynik dziesięciu najlepszych osób z każdego teamu. Wybierz miesiąc i sprawdź, kto był najlepszy.',
                  )
                : tr(
                    'Dwunastu streamerów i ich ekipy. Wybierz swoją, a twarz streamera trafi na Twoją kartę.',
                  )}
          </p>
          {season && <Prize best={groups[0]} month={month} open={stage === 'during' && month === now} />}
          <button className="pill solid" onClick={play}>
            {label} <ArrowUpRight />
          </button>
        </div>
        <div className={'groups ' + fold(full)}>
          {sample && (
            <div className="switch-month">
              <button
                onClick={() => change(month === 1 ? now : month - 1)}
                aria-label={tr('Poprzedni miesiąc')}
              >
                <ChevronLeft />
              </button>
              <MonthPicker players={players} month={month} change={change} />
              <button
                onClick={() => change(month === now ? 1 : month + 1)}
                aria-label={tr('Następny miesiąc')}
              >
                <ChevronRight />
              </button>
            </div>
          )}
          {groups.map((g, i) => (
            <details
              key={g.team + month}
              className={
                (!now ? '' : i ? (i < 3 ? 'medal' : '') : 'winner') +
                (i > 4 ? ' rest' : '') +
                (g.team === own ? ' own' : '')
              }
              style={{ '--tone': teamTone(g.team), '--fill': fill(g), '--i': i } as CSSProperties}
            >
              <summary>
                <span className="group-no">{String(i + 1).padStart(2, '0')}</span>
                <TeamBust team={g.team} />
                <span className="group-name">
                  <small>
                    {!!now && i === 0 && <Crown size={13} />}
                    {!!now && i === 0 ? tr('Prowadzi team') : tr('Team')}
                  </small>
                  <b>
                    {g.streamer ? (
                      <a className="person-link" href={profileLink(g.streamer.nick)}>
                        {g.team}
                      </a>
                    ) : (
                      g.team
                    )}
                  </b>
                  {sample && <i aria-hidden="true" />}
                </span>
                {sample && <strong>{percent(g.value)}</strong>}
                <ChevronDown size={17} />
              </summary>
              {now && g.leader ? (
                <Leader group={g} leader={g.leader} select={select} />
              ) : (
                <div>
                  <p>{g.team === own ? tr('To Twoja ekipa.') : tr('Weź ten team do swojego składu.')}</p>
                  {join && (
                    <button type="button" onClick={() => join(g.team)}>
                      {tr('Zagraj w tym teamie')} <ArrowUpRight size={15} />
                    </button>
                  )}
                </div>
              )}
            </details>
          ))}
          <FoldButton open={full} toggle={unfold}>
            {tr`Pokaż wszystkie teamy (${groups.length})`}
          </FoldButton>
          {sample && <p className="groups-note">{tr('Wyniki teamów to symulacja sezonu 2027.')}</p>}
        </div>
      </div>
    </section>
  )
}
