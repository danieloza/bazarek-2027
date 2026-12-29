import { profileLink } from '../../profile'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  ArrowDownToLine,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  UsersRound,
} from 'lucide-react'
import {
  checkpoint,
  indices,
  last,
  listingId,
  type IndexName,
  type Player,
  type Ticker,
} from '../../simulation'
import { delta, fold, percent, type Entry } from '../../model'
import { demo } from '../../demo'
import { sample, useSeason, useSignupOpen } from '../../stage'
import { Sample, SeasonLine, StageSwitch } from '../../Stages'
import { fold as folded, FoldButton } from '../../Fold'
import { rankPlayers } from '../../rank'
import { EMAIL } from '../../streamers'
import { Mark } from '../../Mark'
import { WildMark } from '../../WildMark'
import { CrewLink, TeamFace } from '../../Teams'
import { Community } from '../../Community'
import { Comparisons, useComparison } from './Comparisons'
import { Holdings } from './Holdings'
import { players as playerCount } from './StockSearch'
import { LeaderboardCard } from './leaderboard-card'
import { Gauge } from './Gauge'
import { IndexPicker } from './IndexPicker'
import { QuickLink } from './QuickLink'
import { Plot, tone } from './plot'
import { useCountUp, useReducedMotion } from './motion'
import { later, marks, point, tr, words } from '../../lang'
import { wildLabel } from '../../wild'

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ')
}

const colors = [
  ['#cabaff', '#ababff'],
  ['#ff97d2', '#ffb89d'],
  ['#a8cdff', '#7ff7ea'],
  ['#d7ff70', '#86ee91'],
]
const zero = [0]
// Bez gracza, czyli gdy nikt nie zatwierdził składu, wykres stoi na starcie.
function Chart({ player }: { player?: Player }) {
  const series = player?.series ?? zero
  const [index, choose] = useState<IndexName>('S&P 500'),
    [cursor, setCursor] = useState(series.length - 1)
  const ref = indices[index]
  const value = useCountUp(last(series), !useReducedMotion(), 700)
  const gap = series[cursor] - ref[cursor]
  return (
    <section className="tile graph">
      <h3>
        <span className="crew">
          {player?.streamer && <TeamFace team={player.team} />}
          <span>
            {player?.nick ?? tr('Twój skład')}
            {player?.self ? tr(' · Ty') : ''}
          </span>
        </span>
        <IndexPicker label={tr('Indeks porównawczy')} value={index} choose={choose} />
      </h3>
      <div className="chart-stats">
        <strong style={{ color: tone(series[cursor]) }}>
          {percent(cursor === series.length - 1 ? value : series[cursor])}
        </strong>
        <span>
          {index} <b>{percent(ref[cursor])}</b>
          <small>
            {series.length > 1
              ? tr`${checkpoint(cursor)} 2027 · ${delta(gap)} względem indeksu`
              : tr('Obie linie stoją na starcie')}
          </small>
        </span>
      </div>
      <Plot
        key={player?.nick}
        label={tr('Miesiąc na wykresie')}
        cursor={cursor}
        seek={setCursor}
        lines={[
          { series, name: player?.nick ?? tr('Twój skład') },
          { series: ref, name: index, color: 'var(--lilac)', dashed: true },
        ]}
      />
    </section>
  )
}

const views = later(['Gracze', 'Streamerzy', 'Dzikie karty'] as const)
const nobody: Record<(typeof views)[number], string> = words({
  Gracze: 'Tu stanie Twój skład, gdy go zatwierdzisz.',
  Streamerzy: 'Bez sezonu nie ma składów streamerów.',
  'Dzikie karty': 'Tu stanie Twój skład, jeśli dobierzesz do niego dziką kartę.',
})
function Standings({
  comparison,
  players,
  select,
  focus,
  play,
  label,
  only,
  clearOnly,
}: {
  players: Player[]
  comparison: ReturnType<typeof useComparison>
  select: (p: Player) => void
  focus?: Player
  play: () => void
  label: string
  // Tylko gracze z tą spółką w składzie.
  only: Ticker | null
  clearOnly: () => void
}) {
  const signups = useSignupOpen()
  const [view, setView] = useState<(typeof views)[number]>('Gracze'),
    [search, setSearch] = useState(''),
    [page, setPage] = useState(0)
  const [expanded, expand] = useState<Player | null>(null)
  const [full, unfold] = useState(false)
  useEffect(() => {
    if (!only) return
    setView('Gracze')
    setPage(0)
    setSearch('')
    expand(null)
  }, [only])
  const bonus = view === 'Dzikie karty',
    streamers = view === 'Streamerzy'
  const ranking = bonus
    ? comparison.wildStandings
    : streamers
      ? rankPlayers(players.filter((p) => p.streamer))
      : comparison.standings
  const term = fold(search.trim())
  const rows = ranking.filter(
    ({ player: p }) =>
      (!only || p.stocks.some((s) => s.t === only.symbol && s.country === only.country)) &&
      fold(
        [p.nick, p.team, bonus ? wildLabel(p.wild) : p.stocks.map((x) => x.label).join(' ')].join(' '),
      ).includes(term),
  )
  if (term) rows.sort((a, b) => Number(fold(b.player.nick) === term) - Number(fold(a.player.nick) === term))
  const size = 10,
    end = Math.max(0, Math.ceil(rows.length / size) - 1),
    here = Math.min(end, page)
  const mine = ranking.find(({ player }) => player.self)
  // Streamer gra we własnym teamie, więc zamiast powtarzać jego nazwę pokazujemy, jak idzie jego ekipie.
  const crewsOf = useMemo(() => {
    const teams = new Map<string, { size: number; average: number }>()
    for (const { team } of players.filter((p) => p.streamer)) {
      const scores = players.filter((p) => p.team === team && !p.streamer).map((p) => last(p.series))
      teams.set(team, { size: scores.length, average: scores.reduce((a, b) => a + b, 0) / scores.length })
    }
    return teams
  }, [players])
  function showPlayer(p: Player) {
    setPage(Math.floor(ranking.findIndex(({ player }) => player === p) / size))
    setSearch('')
    clearOnly()
    expand(p)
    select(p)
  }
  function csv() {
    const enc = (s: string) => '"' + s.replace(/^([=+@-])/, "'$1").replaceAll('"', '""') + '"'
    // Arkusz z przecinkiem w liczbach rozdziela kolumny średnikiem, a z kropką przecinkiem.
    const comma = marks().point === ',' ? ';' : ','
    const values = rows.map(({ player: p, rank, score }) =>
      [
        rank,
        enc(p.nick),
        streamers ? point(crewsOf.get(p.team)!.average.toFixed(2)) : enc(p.team),
        enc(bonus ? wildLabel(p.wild) : p.stocks.map((s) => s.label).join(', ')),
        point(score.toFixed(2)),
      ].join(comma),
    )
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob(
        [
          '\ufeff' +
            [
              tr('Miejsce'),
              tr('Gracz'),
              streamers ? tr('Średnia ekipy (%)') : tr('Społeczność'),
              tr('Typ'),
              tr('Wynik (%)'),
            ].join(comma) +
            '\r\n',
          values.join('\r\n'),
        ],
        { type: 'text/csv;charset=utf-8' },
      ),
    )
    link.download = `bazarek-2027${bonus ? tr('-dzika-karta') : streamers ? tr('-streamerzy') : ''}.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1500)
  }
  return (
    <div className="standings" id="gracze">
      <div className="tools">
        <div className="tabs">
          {views.map((s) => (
            <button
              key={s}
              onClick={() => {
                setView(s)
                setPage(0)
                setSearch('')
                clearOnly()
                expand(null)
              }}
              aria-pressed={view === s}
            >
              {tr(s)}
            </button>
          ))}
        </div>
        {mine ? (
          <button
            className="jump"
            onClick={() => {
              showPlayer(mine.player)
              requestAnimationFrame(() =>
                document.querySelector('.my-row')?.scrollIntoView({ block: 'center' }),
              )
            }}
          >{tr`Moje miejsce · #${mine.rank}`}</button>
        ) : (
          <button className="jump" onClick={play}>
            {tr('Mój skład')} <ArrowUpRight size={16} />
          </button>
        )}
        <label className="lookup">
          <Search size={16} />
          <input
            aria-label={tr('Szukaj po nicku, ekipie lub symbolu')}
            id="nick-search"
            placeholder={tr('Szukaj po nicku')}
            type="search"
            value={search}
            onChange={(e) => {
              setPage(0)
              setSearch(e.target.value)
            }}
          />
        </label>
        {!!ranking.length && (
          <button className="csv" aria-label={tr('Pobierz ranking jako CSV')} onClick={csv}>
            <ArrowDownToLine size={17} /> {tr('CSV')}
          </button>
        )}
      </div>
      {!search.trim() && !only && (
        <LeaderboardCard
          key={view}
          title={
            bonus ? tr('Podium dzikich kart') : streamers ? tr('Podium streamerów') : tr('Podium graczy')
          }
          rankings={ranking}
          onPick={showPlayer}
        />
      )}
      {(search.trim() || only) && (
        <div className="search-stats" role="status">
          <span className="only-stock">
            {only && (
              <>
                <Mark name={only.symbol} country={only.country} /> {only.symbol}:{' '}
              </>
            )}
            {tr`${playerCount(rows.length)} z ${ranking.length}`}
          </span>
          <button
            onClick={() => {
              setSearch('')
              clearOnly()
            }}
          >
            {tr('Wyczyść filtr')}
          </button>
        </div>
      )}
      {!!ranking.length && (
        <div className="rank-row head">
          <span>#</span>
          <span>{tr('Gracz')}</span>
          <span>{streamers ? tr('Wynik ekipy') : tr('Społeczność')}</span>
          <span>{bonus ? tr('Dzika karta') : tr('Skład')}</span>
          <span>{tr('Wynik')}</span>
        </div>
      )}
      <div className={folded(full)}>
        {rows.slice(here * size, (here + 1) * size).map(({ player: p, rank, score, tied }) => (
          <div
            key={p.nick + String(p.self)}
            className={cx(
              'person',
              expanded === p && 'expanded',
              focus === p && 'focused',
              p.self && 'my-row',
            )}
          >
            <div
              className="rank-row"
              onClick={(e) => {
                // Nick prowadzi do profilu, reszta wiersza rozwija szczegóły.
                if ((e.target as Element).closest('a')) return
                expand(p === expanded ? null : p)
                select(p)
              }}
            >
              <span title={tied > 1 ? tr('Miejsce ex aequo') : undefined}>
                {String(rank).padStart(2, '0')}
              </span>
              <b>
                {p.streamer ? (
                  <TeamFace team={p.team} />
                ) : (
                  <i style={{ background: colors[rank % 4][0] }}>{p.nick[0].toUpperCase()}</i>
                )}
                <span className="row-nick">
                  <a className="person-link" href={profileLink(p.nick)}>
                    {p.nick}
                    {p.self && tr(' (Ty)')}
                  </a>
                </span>
                {p.streamer && !streamers && <em>{tr('Streamer')}</em>}
              </b>
              {streamers ? (
                <CrewScore {...crewsOf.get(p.team)!} />
              ) : (
                <span>
                  <CrewLink team={p.team} />
                </span>
              )}
              <span className="row-picks">
                {bonus ? (
                  <em>
                    <WildMark id={p.wildId} />
                    {wildLabel(p.wild)}
                  </em>
                ) : (
                  p.stocks.map((s, i) => (
                    <em key={i}>
                      <Mark name={s.t} country={s.country} />
                      {s.label}
                    </em>
                  ))
                )}
              </span>
              <strong className={score < 0 ? 'loss' : ''}>{percent(score)}</strong>
              <ChevronDown size={16} />
              <button
                className="row-open"
                aria-label={tr`Szczegóły gracza ${p.nick}`}
                aria-expanded={expanded === p}
              />
            </div>
            {expanded === p && (
              <div className="detail">
                {p.streamer ? (
                  <CrewScore {...crewsOf.get(p.team)!} shown={streamers} />
                ) : (
                  <CrewLink team={p.team} />
                )}
                {tied > 1 && <span>{tr`${rank}. miejsce ex aequo · ${tied} graczy`}</span>}
                {bonus ? (
                  <b>
                    <WildMark id={p.wildId} />
                    {wildLabel(p.wild)}
                  </b>
                ) : (
                  p.stocks.map((s, i) => (
                    <b key={s.t + i}>
                      <Mark name={s.t} country={s.country} />
                      {s.label} <span>{percent(last(s.series))}</span>
                    </b>
                  ))
                )}
                <a href={profileLink(p.nick)}>
                  {tr('Profil')} <ArrowUpRight size={15} />
                </a>
                {!bonus && comparison.canAdd(p) && (
                  <a href="#porownania" onClick={() => comparison.add(p)}>
                    {tr('Porównaj')} <ArrowUpRight size={15} />
                  </a>
                )}
                {!bonus && (
                  <a href="#wykresy">
                    {tr('Spółki')} <ArrowUpRight size={15} />
                  </a>
                )}
                <a href="#ranking">
                  {tr('Wykres składu')} <ArrowUpRight size={15} />
                </a>
              </div>
            )}
          </div>
        ))}
      </div>
      {Math.min(size, rows.length - here * size) > 5 && (
        <FoldButton open={full} toggle={unfold}>
          {tr('Pokaż całą dziesiątkę')}
        </FoldButton>
      )}
      {!ranking.length ? (
        <div className="rank-empty">
          <p>{nobody[view]}</p>
          {signups && (
            <button className="pill lime" onClick={play}>
              {label} <ArrowUpRight />
            </button>
          )}
        </div>
      ) : (
        <>
          {!rows.length && <p className="py-8">{tr('Brak wyników dla tej frazy.')}</p>}
          <div className="paging">
            <span>
              {streamers ? tr`${rows.length} streamerów` : playerCount(rows.length)}
              {sample && tr(' · symulacja')}
            </span>
            <div>
              <button aria-label={tr('Poprzednia strona')} onClick={() => setPage(here - 1)} disabled={!here}>
                <ChevronLeft size={17} />
              </button>
              {here + 1} / {end + 1}
              <button
                aria-label={tr('Następna strona')}
                disabled={here === end}
                onClick={() => setPage(here + 1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const CrewScore = ({ size, average, shown }: { size: number; average: number; shown?: boolean }) => (
  <span
    className={cx('crew crew-score', shown && 'shown')}
    title={tr`Średni wynik ${size} graczy z ekipy streamera`}
  >
    <UsersRound size={18} aria-hidden="true" />
    <span>
      <b className={average < 0 ? 'loss' : ''}>{percent(average)}</b>
      <small>{tr`średnio · ${playerCount(size)}`}</small>
    </span>
  </span>
)

export function Dashboard({
  players,
  comparison,
  play,
  label,
  provider,
  nick,
  mine,
  join,
}: {
  players: Player[]
  comparison: ReturnType<typeof useComparison>
  play: () => void
  label: string
  provider: string
  nick: string
  mine?: () => void
  // Otwiera kreator z wybranym teamem. Brakuje jej, gdy team jest już ustalony.
  join?: (team: string) => void
}) {
  const [picked, setPicked] = useState<Player | null>(null)
  const self = players.find((p) => p.self)
  const focus: Player | undefined = picked && players.includes(picked) ? picked : self || players[0]
  const [only, filter] = useState<Ticker | null>(null)
  const popular = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of players)
      for (const s of p.stocks) {
        if (!s.t) continue
        const id = listingId({ symbol: s.t, country: s.country })
        counts.set(id, 1 + (counts.get(id) ?? 0))
      }
    return counts
  }, [players])
  const select = (player: Player | null) => setPicked(player)
  const { stage } = useSeason()
  const signups = useSignupOpen()
  const reduced = useReducedMotion()
  const goTo = (id: string) =>
    requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth' }),
    )
  return (
    <>
      <section className="ranking" id="ranking">
        <div className="wrap">
          {stage !== 'before' && <StageSwitch />}
          <div className="section-title">
            <div>
              <h2>{tr('Ranking')}</h2>
              <Sample />
              {sample && stage !== 'before' && (
                <p className="rank-data-note">{tr('Wyniki symulacji sezonu 2027')}</p>
              )}
            </div>
            <div className="rank-quick">
              <QuickLink to="gracze" land=".tools .lookup" focus>
                <Search size={16} /> {tr('Znajdź gracza')}
              </QuickLink>
              <QuickLink to="porownania" land="#porownania h2">
                {tr('Porównania')} <ArrowUpRight size={16} />
              </QuickLink>
            </div>
          </div>
          <SeasonLine leader={comparison.standings[0]} />
          {provider && (
            <div className="member-line">
              <div>
                <small>{demo ? tr('Tryb gościa') : provider === EMAIL ? tr('Streamer') : provider}</small>
                <strong>{nick}</strong>
              </div>
              {self ? (
                <>
                  {stage === 'before' ? (
                    <div>
                      <small>{tr('Skład')}</small>
                      <strong>{tr('Zatwierdzony')}</strong>
                    </div>
                  ) : (
                    <>
                      <div>
                        <small>{tr('Pozycja')}</small>
                        <strong>
                          #{comparison.standings.find((row) => row.player === self)?.rank} / {players.length}
                        </strong>
                      </div>
                      <div>
                        <small>{tr('Wynik')}</small>
                        <strong>{percent(last(self.series))}</strong>
                      </div>
                    </>
                  )}
                  {mine && (
                    <button onClick={mine}>
                      {tr('Mój kokpit')} <ArrowUpRight size={16} />
                    </button>
                  )}
                </>
              ) : (
                <button onClick={play}>
                  {label} <ArrowUpRight size={16} />
                </button>
              )}
            </div>
          )}
          <div className="bento">
            <Chart player={focus} />
            <Gauge players={players} />
          </div>
          <Holdings
            players={players}
            popular={popular}
            showHolders={(stock) => {
              filter(stock)
              goTo(tr('gracze'))
            }}
          />
          <Standings
            comparison={comparison}
            players={players}
            select={select}
            focus={focus}
            play={play}
            label={label}
            only={only}
            clearOnly={() => filter(null)}
          />
        </div>
      </section>
      <Comparisons players={players} comparison={comparison} />
      <Community
        players={players}
        select={select}
        play={play}
        join={join}
        label={self || !signups ? label : tr('Zagraj dla ekipy')}
      />
    </>
  )
}
