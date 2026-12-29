import { profileLink } from './profile'
import {
  useRef,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Play,
  Clapperboard,
  Search,
  Square,
  Trophy,
  Users,
  X,
  type LucideIcon,
  ChartNoAxesCombined,
  Crown,
  Flame,
  Medal,
  LogOut,
  MoveUpRight,
  Rocket,
  Spade,
  Swords,
} from 'lucide-react'
import { EMAIL } from './streamers'
import type { Account } from './account'
import { joined } from './cfd/pass'
import { konto, live } from './konto'
import { AccountData } from './Login'
import { AssetChart, companyAsset } from './components/ui/Holdings'
import { ChartBackdrop } from './components/ui/ChartBackdrop'
import { IndexPicker } from './components/ui/IndexPicker'
import { useCountUp, useReducedMotion } from './components/ui/motion'
import { curve, Spark, tone } from './components/ui/plot'
import { countryName, Flag } from './countries'
import { homeIndex, indices, type IndexName } from './indices'
import { Mark, useCatalog } from './Mark'
import { crews, delta, isCash, percent, type Entry, type Stock } from './model'
import { PlayerCard } from './PlayerCard'
import { rankPlayers } from './rank'
import { Countdown, seal } from './Rules'
import { Sample, StageSwitch } from './Stages'
import { demo } from './demo'
import { sample, season, start, useSeason, useSignupOpen } from './stage'
import { badgeIds, badgesOf, holdersOf, plural, seasonOf, type BadgeId, type Moment } from './season'
import { growth, last, listingId, listingPath, months, simulate, type Player } from './simulation'
import { Mystery, TeamBust, TeamFace, teamPhoto, teamTone } from './Teams'
import { marketOf } from './tradingview'
import { WildMark } from './WildMark'
import './components/ui/portfolio.css'
import './panel.css'
import { inline, language, point, tr, words } from './lang'
import { wildLabel } from './wild'

const points = (n: number) => point(Math.abs(n).toFixed(2)) + tr(' p.p.')
const toned = (team: string) => ({ '--tone': team ? teamTone(team) : '#d0ff63' }) as CSSProperties

const Captain = lazy(() => import('./Captain'))
const CfdLine = lazy(() => import('./cfd/Line').catch(() => ({ default: () => null })))
export type Props = {
  entry: Entry | null
  draft: Entry
  provider: string
  nick: string
  account: Account | null
  // Otwiera kreator na wybranym kroku.
  open: (step: number) => void
  // Otwiera kreator na zatwierdzonym składzie. Jest tylko do końca zapisów.
  edit?: () => void
  logout: () => void
  // Wraca do gry CFD, a kto jeszcze nie grał, trafia na stronę o niej.
  cfd: (e: MouseEvent) => void
}

// Droga do gry CFD, z rachunkiem na żywo.
export function CfdDoor({ nick, cfd }: Pick<Props, 'nick' | 'cfd'>) {
  const back = live ? !!konto.view().me?.rules : joined(nick)
  return (
    <button type="button" className="me-cfd" onClick={cfd}>
      <svg viewBox="0 0 44 40" aria-hidden="true">
        {[
          [5, 21, 12],
          [14, 14, 14],
          [23, 18, 9],
          [32, 8, 15],
        ].map(([x, y, h], i) => (
          <g key={x} className={i === 2 ? 'down' : undefined}>
            <path d={`M${x + 3.5} ${y - 5}v${h + 10}`} />
            <rect x={x} y={y} width="7" height={h} rx="2" />
          </g>
        ))}
      </svg>
      <span>
        <b>{back ? tr('Wróć do gry CFD') : tr('Poznaj grę CFD')}</b>
        <small>
          {back ? (
            <Suspense fallback={'\u00a0'}>
              <CfdLine nick={nick} />
            </Suspense>
          ) : (
            tr('10 000 $ na niby i prawdziwe kursy')
          )}
        </small>
      </span>
      <ArrowRight size={19} />
    </button>
  )
}

// Zatwierdzony skład bez wyników. W trybie pokazowym do końca zapisów można go zmienić, a potem czeka na otwarcie
// giełd. Na stronie dla graczy zmienia się go zawsze i nic go nie odlicza.
export function Ready({ edit, children }: { edit?: () => void; children?: ReactNode }) {
  const open = useSignupOpen()
  return (
    <>
      <p className="me-story">
        {!season
          ? tr('Skład zatwierdzony. Zmienisz go, kiedy chcesz.')
          : open
            ? tr('Skład zatwierdzony. Do końca 30 grudnia możesz go jeszcze zmienić.')
            : tr('Skład zamknięty na cały rok. Liczymy go od ceny otwarcia giełd 4 stycznia.')}
      </p>
      <div className="me-go">
        {open && edit && (
          <button className="pill lime" onClick={edit}>
            {tr('Zmień skład')} <ArrowRight />
          </button>
        )}
        {season &&
          (open ? (
            <Countdown title={tr('Na zmiany zostało')} />
          ) : (
            <Countdown title={tr('Do startu gry')} to={start} />
          ))}
        {children}
      </div>
    </>
  )
}

// Przestrzeń zwykłego gracza. Przed zatwierdzeniem prowadzi do gotowego składu, potem opowiada jego sezon.
export function Panel({ entry, ...rest }: Props) {
  const captain = season && rest.provider === EMAIL
  const { stage } = useSeason()
  return (
    <main className="me" id="panel" style={toned(captain ? rest.nick : (entry ?? rest.draft).team)}>
      <div className="wrap">
        <StageSwitch />
        {captain ? (
          <Suspense fallback={<p role="status">{tr('Ładowanie ekipy…')}</p>}>
            <Captain {...rest} entry={entry} />
          </Suspense>
        ) : entry ? (
          stage === 'before' ? (
            <Waiting entry={entry} {...rest} />
          ) : (
            <Season entry={entry} {...rest} />
          )
        ) : stage === 'before' ? (
          <Start {...rest} />
        ) : (
          <Stands {...rest} />
        )}
        {live && <AccountData />}
      </div>
    </main>
  )
}

// Długi nick zmniejsza się tak, żeby został w jednej linii.
export const Nick = ({ nick, logout }: { nick: string; logout: () => void }) => (
  <div className="me-identity">
    <div className="me-nick" style={{ '--len': Math.max(6, nick.length) } as CSSProperties}>
      <h1>{nick}</h1>
    </div>
    <button className="me-exit" onClick={logout}>
      <LogOut size={16} /> {demo ? tr('Wyjdź z demo') : tr('Wyloguj się')}
    </button>
  </div>
)

function Season({ entry, nick, provider, account, logout, cfd }: Omit<Props, 'entry'> & { entry: Entry }) {
  const { month } = useSeason()
  const players = useMemo(() => simulate(entry, month), [entry, month, language.view()])
  const self = players.find((p) => p.self)!
  return <Results players={players} self={self} owner={{ nick, provider, account, logout, cfd, entry }} />
}

// Skład zatwierdzony, gra jeszcze nie ruszyła. Wyników nie ma, jest karta do pokazania. Tryb pokazowy dokłada
// podgląd sezonu.
function Waiting({ entry, ...rest }: Omit<Props, 'entry'> & { entry: Entry }) {
  const [peeking, peek] = useState(false)
  const { nick, provider, account, logout, cfd } = rest
  const turn = (on: boolean) => {
    peek(on)
    scrollTo({ top: 0, behavior: 'instant' })
  }
  if (sample && peeking)
    return (
      <>
        <div className="me-sample">
          <button type="button" className="pill lime" onClick={() => turn(false)}>
            <ArrowLeft /> {tr('Wróć do panelu')}
          </button>
          <p>
            {season
              ? tr('Wyniki są wymyślone. Prawdziwe liczymy od 4 stycznia.')
              : tr('Gracze, ekipy i wyniki są wymyślone, żeby pokazać, jak wygląda cały sezon.')}
          </p>
        </div>
        <Season entry={entry} {...rest} />
      </>
    )
  return (
    <>
      <div className="me-top me-start">
        <ChartBackdrop seed={5} />
        <div className="me-lead">
          <Nick nick={nick} logout={logout} />
          <Ready edit={rest.edit}>
            <CfdDoor {...{ nick, cfd }} />
          </Ready>
          {sample && (
            <button type="button" className="me-peek" onClick={() => turn(true)}>
              <ChartNoAxesCombined size={22} />
              <span>
                <b>{tr('Zobacz przykładowy sezon')}</b>
                <small>
                  {season
                    ? tr('Tak będzie wyglądał Twój panel w trakcie gry')
                    : tr('Twój skład na tle wymyślonych graczy')}
                </small>
              </span>
              <ArrowRight size={19} />
            </button>
          )}
        </div>
        <PlayerCard
          {...{ nick, provider, account, logout }}
          team={entry.team}
          picks={entry.picks}
          wild={entry.wild}
          wildId={entry.wildId}
          lockedAt={entry.lockedAt}
          share={{ entry }}
        />
      </div>
      <Popular />
    </>
  )
}

type ResultsProps = { players: Player[]; self: Player; compare?: () => void }
export function Profile(props: ResultsProps) {
  return (
    <main className="me profile" id="profile" style={toned(props.self.team)}>
      <div className="wrap">
        <Results {...props} />
      </div>
    </main>
  )
}
function Results({
  players,
  self,
  compare,
  owner,
}: ResultsProps & {
  owner?: Pick<Props, 'nick' | 'provider' | 'account' | 'logout' | 'cfd'> & { entry: Entry }
}) {
  const { nick } = self
  const entry = owner?.entry
  const boss = players.find((p) => p.team === self.team && p.streamer)
  const moments = useMemo(() => seasonOf(players, self), [players, self])
  const clock = useSeasonClock()
  const { month, seek } = clock
  const { stage } = useSeason()
  const [index, chooseIndex] = useState<IndexName>('S&P 500')
  const now = moments[month - 1]
  const value = self.series[month]
  const shown = useCountUp(value, !useReducedMotion(), clock.playing ? 420 : 900)
  const own = now.table[now.row].score
  const worse = now.table.filter((r) => r.score < own).length
  const gap = value - indices[index][month]
  return (
    <>
      <div className="me-top">
        <div className="me-lead">
          {owner ? (
            <Nick nick={nick} logout={owner.logout} />
          ) : (
            <div className="me-nick" style={{ '--len': Math.max(6, nick.length) } as CSSProperties}>
              <h1>{nick}</h1>
            </div>
          )}
          <Sample />
          <div className="me-score">
            <strong style={{ color: tone(value) }}>{percent(shown)}</strong>
            <dl>
              <div>
                <dt>{tr('Miejsce')}</dt>
                <dd>
                  #{now.rank}
                  <small>/ {players.length}</small>
                  <Climb by={now.climb} />
                </dd>
              </div>
              <div>
                <dt>{tr('Lepiej niż')}</dt>
                <dd>
                  {Math.floor((100 * worse) / (players.length - 1))}%<small>{tr('graczy')}</small>
                </dd>
              </div>
              <div>
                <dt>
                  <IndexPicker label={tr('Porównaj z indeksem')} value={index} choose={chooseIndex} />
                </dt>
                <dd style={{ color: tone(gap) }}>{delta(gap)}</dd>
              </div>
            </dl>
          </div>
          <div className="me-tell">
            <Story self={self} now={now} />
            {owner && <CfdDoor nick={nick} cfd={owner.cfd} />}
          </div>
        </div>
        {owner && entry ? (
          <PlayerCard
            {...owner}
            team={entry.team}
            picks={entry.picks}
            wild={entry.wild}
            wildId={entry.wildId}
            lockedAt={entry.lockedAt}
            share={{ entry, result: stage === 'before' ? undefined : { value, rank: now.rank, month } }}
          />
        ) : (
          <PublicPortrait key={self.nick} team={self.team} streamer={self.streamer} compare={compare} />
        )}
        <div className="me-season">
          <ClockHeader {...clock} />
          <Candles {...{ self, moments, month, seek, index }} />
          {entry && stage !== 'before' && month === 12 && <YearButton {...{ entry, self, moments }} />}
        </div>
      </div>
      <Squad {...{ entry, self, players, month }} />
      <section className="me-block">
        <div className="me-title">
          <h2>{tr('Rywale')}</h2>
          <a href="#gracze">
            {tr('Znajdź gracza')} <Search size={16} />
          </a>
        </div>
        <div className="me-rivals">
          <Ladder now={now} />
          {boss && boss !== self && <Duel {...{ self, boss, month }} />}
          <Team now={now} team={self.team} />
        </div>
      </section>
      <Badges {...{ self, boss, moments, month }} />
    </>
  )
}

function PublicPortrait({
  team,
  streamer,
  compare,
}: Pick<Player, 'team' | 'streamer'> & { compare?: () => void }) {
  const photo = teamPhoto(team)
  const card = useRef<HTMLElement>(null)
  const reduced = useReducedMotion()
  const [revealed, setRevealed] = useState(false)
  useEffect(() => {
    const node = card.current
    if (!node || reduced || revealed) return
    let timer = 0
    const show = () => setRevealed(true)
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        // Karta czeka na portret, żeby nie wskoczył w trakcie ruchu. Przy wolnym łączu rusza bez niego.
        timer = window.setTimeout(show, 700)
        const image = node.querySelector('img')
        if (image) image.decode().then(show, show)
        else show()
      },
      { threshold: 0.18 },
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      clearTimeout(timer)
    }
  }, [reduced, revealed])

  return (
    <aside className="public-face">
      <figure ref={card} className={revealed ? 'public-portrait is-revealed' : 'public-portrait'}>
        <div className="public-portrait-art" aria-hidden="true">
          {photo ? <img src={photo} alt="" decoding="async" draggable={false} /> : <Mystery />}
        </div>
        <figcaption className="public-portrait-caption">
          <small>{streamer ? tr('Streamer') : tr('Społeczność')}</small>
          <strong>
            {streamer ? (
              team
            ) : (
              <a className="person-link" href={profileLink(team)}>
                {team}
              </a>
            )}
          </strong>
        </figcaption>
      </figure>
      {compare && (
        <a href="#porownania" onClick={compare} className="pill public-compare">
          <Swords size={17} />
          {tr('Porównaj ze mną')}
        </a>
      )}
    </aside>
  )
}

export function Steps({
  draft,
  open,
  fixed = false,
  children,
}: Pick<Props, 'draft' | 'open'> & { fixed?: boolean; children?: ReactNode }) {
  const four = draft.picks.length === 4
  const next = !four ? 0 : !draft.team ? 2 : 3
  const steps: [title: string, value: string, done: boolean, at: number, ready: boolean][] = [
    [
      tr('Cztery spółki'),
      draft.picks.length
        ? draft.picks.map((p) => (isCash(p) ? tr('puste') : p.symbol)).join(', ')
        : tr('Dwie z GPW, dwie ze świata'),
      four,
      0,
      true,
    ],
    [
      tr('Dzika karta'),
      wildLabel(draft.wild) || (season ? tr('Dla chętnych, osobny ranking') : tr('Dla chętnych')),
      !!draft.wild,
      1,
      true,
    ],
    [
      tr('Team streamera'),
      draft.team || (season ? tr('Grasz dla jednej ekipy cały rok') : tr('Jego twarz trafi na kartę')),
      !!draft.team,
      2,
      four,
    ],
    [
      tr('Zatwierdzenie'),
      season ? tr('Zmiany możliwe do 30 grudnia') : tr('Zmienisz go potem, kiedy chcesz'),
      false,
      3,
      four && !!draft.team,
    ],
  ]
  return (
    <>
      <p className="me-story">
        {next < 3
          ? tr`${demo ? tr('Grasz jako gość, bez konta.') : tr('Konto masz.')} Teraz złóż skład${season ? tr(', z którym wejdziesz w 2027 rok.') : tr(' i zrób swoją kartę.')}`
          : tr`Skład gotowy. Zostało jedno kliknięcie, a ${season ? tr('do 30 grudnia możesz go jeszcze zmienić.') : tr('zmienić możesz go zawsze.')}`}
      </p>
      <ol className="me-steps">
        {steps
          .filter(([, , , at]) => !fixed || at !== 2)
          .map(([title, value, done, at, ready], i) => (
            <li key={title} className={done ? 'done' : at === next ? 'next' : ''}>
              <button type="button" disabled={!ready} onClick={() => open(at)}>
                <i aria-hidden="true">{done ? <Check size={18} /> : i + 1}</i>
                <span>
                  <b>{title}</b>
                  <small>{value}</small>
                </span>
                {done && <span className="sr-only">{tr('Gotowe')}</span>}
                <ArrowUpRight size={18} />
              </button>
            </li>
          ))}
      </ol>
      <div className="me-go">
        <button className="pill lime" onClick={() => open(next)}>
          {next === 3
            ? tr('Sprawdź i zatwierdź')
            : draft.picks.length
              ? tr('Dokończ skład')
              : tr('Zbuduj skład')}
          <ArrowRight />
        </button>
        {season && <Countdown />}
        {children}
      </div>
    </>
  )
}
export function useSeasonClock() {
  // Ostatni miesiąc z wynikami. W trakcie sezonu to bieżący.
  const { month: now } = useSeason()
  const [month, setMonth] = useState(now)
  const [playing, play] = useState(false)
  const seek = (month: number) => {
    play(false)
    setMonth(month)
  }
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => setMonth((m) => Math.min(now, m + 1)), 620)
    return () => clearInterval(id)
  }, [playing, now])
  useEffect(() => {
    if (month === now) play(false)
  }, [month, now])

  return { month, playing, play, seek, setMonth }
}
const Year = lazy(() => import('./Year'))
export type YearProps = { entry: Entry; self: Player; moments: Moment[] }
export function YearButton(props: YearProps) {
  const [open, show] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button type="button" className="me-year" ref={ref} onClick={() => show(true)}>
        <Clapperboard size={17} />
        {tr('Twój rok')}
        <ArrowUpRight size={16} />
      </button>
      {open && (
        <Suspense fallback={<p role="status">{tr('Przygotowuję podsumowanie…')}</p>}>
          <Year
            {...props}
            close={() => {
              show(false)
              requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }))
            }}
          />
        </Suspense>
      )}
    </>
  )
}
export function ClockHeader({ playing, play, setMonth }: ReturnType<typeof useSeasonClock>) {
  return (
    <div className="me-season-head">
      <span>
        {tr('Sezon 2027')}
        {sample && tr(', symulacja')}
      </span>
      <button
        type="button"
        onClick={() => {
          if (playing) return play(false)
          setMonth(1)
          play(true)
        }}
      >
        {playing ? <Square size={14} /> : <Play size={14} />}
        {playing ? tr('Zatrzymaj') : tr('Odtwórz sezon')}
      </button>
    </div>
  )
}
export function Climb({ by }: { by: number | null }) {
  if (!by) return null
  return (
    <span className={'me-climb' + (by < 0 ? ' down' : '')}>
      <MoveUpRight size={13} />
      {Math.abs(by)}
      <span className="sr-only">
        {plural(by, tr('miejsce'), tr('miejsca'), tr('miejsc'))} {by > 0 ? tr('w górę') : tr('w dół')}
      </span>
    </span>
  )
}

// Jedno zdanie o tym, co się stało w wybranym miesiącu.
function Story({ self, now }: { self: Player; now: Moment }) {
  const moves = self.stocks
    .filter((s) => s.t)
    .map((s) => ({ label: s.label, move: growth(s.series, now.month) }))
    .sort((a, b) => b.move - a.move)
  const best = moves[0]
  const worst = moves[moves.length - 1]
  const { climb } = now
  const places = climb
    ? Math.abs(climb) + ' ' + plural(climb, tr('miejsce'), tr('miejsca'), tr('miejsc'))
    : ''
  return (
    <p className="me-story" aria-live="polite">
      <b>{months[now.month - 1]}.</b>{' '}
      {climb === null
        ? tr`Pierwszy miesiąc na miejscu #${now.rank}.`
        : climb
          ? climb > 0
            ? tr`${places} w górę.`
            : tr`${places} w dół.`
          : tr('Miejsce bez zmian.')}{' '}
      {!best ? (
        tr('Wszystkie pola są puste, więc wynik stoi w miejscu.')
      ) : best === worst ? (
        <>{tr`O wszystkim decyduje ${best.label} (${percent(best.move)}).`}</>
      ) : worst.move >= 0 ? (
        <>{tr`Wszystkie spółki na plusie, najmocniej ${best.label} (${percent(best.move)}).`}</>
      ) : best.move <= 0 ? (
        <>{tr`Wszystkie spółki na minusie, najlepiej trzyma się ${best.label} (${percent(best.move)}).`}</>
      ) : (
        <>{tr`Najmocniej ciągnie ${best.label} (${percent(best.move)}), hamuje ${worst.label} (${percent(worst.move)}).`}</>
      )}
    </p>
  )
}

// Sezon jako dwanaście świec. Wybrany miesiąc ustawia cały panel.
function Candles({
  self,
  moments,
  month,
  seek,
  index,
}: {
  self: Player
  moments: Moment[]
  month: number
  seek: (month: number) => void
  index: IndexName
}) {
  const now = moments.length
  const line = indices[index].slice(0, now + 1)
  // Knoty wystają tym mocniej, im mocniej chodziły same spółki w danym miesiącu.
  const wicks = moments.map(({ month }) => {
    const moves = self.stocks.map((s) => s.series[month] - s.series[month - 1])
    const spread = (Math.max(...moves) - Math.min(...moves)) / 9
    const [from, to] = [self.series[month - 1], self.series[month]]
    return { top: Math.max(from, to) + spread, bottom: Math.min(from, to) - spread * 0.8 }
  })
  const high = Math.max(...wicks.map((w) => w.top), ...line)
  const low = Math.min(...wicks.map((w) => w.bottom), ...line)
  const y = (v: number) => ((high - v) / (high - low)) * 100
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    seek(Math.max(1, Math.min(now, 1 + Math.floor((12 * (e.clientX - box.left)) / box.width))))
  }
  return (
    <div
      className="me-candles"
      onPointerDown={pick}
      onPointerMove={(e) => {
        if (e.buttons) pick(e)
      }}
    >
      <div className="me-plot" aria-hidden="true">
        <i className="me-zero" style={{ top: y(0) + '%' }}>
          <span>0%</span>
        </i>
        <svg viewBox="0 0 1200 400" preserveAspectRatio="none">
          <path
            d={curve(line.map((v, m) => [m ? (m - 0.5) * 100 : 0, y(v) * 4]))}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {moments.map((m, i) => {
          const [from, to] = [self.series[i], self.series[m.month]]
          const { top, bottom } = wicks[i]
          const state = m.month === month ? ' on' : m.month > month ? ' later' : ''
          return (
            <span
              key={m.month}
              className={'me-candle' + state}
              style={{ '--i': i, '--up': tone(to - from) } as CSSProperties}
            >
              <i style={{ top: y(top) + '%', height: y(bottom) - y(top) + '%' }} />
              <i
                style={{
                  top: y(Math.max(from, to)) + '%',
                  height: Math.max(1.6, Math.abs(y(from) - y(to))) + '%',
                }}
              />
            </span>
          )
        })}
      </div>
      <div className="me-months" aria-hidden="true">
        {months.map((name, i) => (
          <span key={name} className={i + 1 === month ? 'on' : i >= now ? 'later' : ''}>
            <b>{name.slice(0, 3)}</b>
            <small>{moments[i] ? '#' + moments[i].rank : '–'}</small>
          </span>
        ))}
      </div>
      <input
        type="range"
        min="1"
        max="12"
        value={month}
        aria-label={tr('Miesiąc sezonu')}
        aria-valuetext={tr`${months[month - 1]}, ${percent(self.series[month])}, miejsce ${moments[month - 1].rank}`}
        onChange={(e) => seek(Math.min(now, +e.target.value))}
      />
    </div>
  )
}

export function Squad({
  entry,
  self,
  players,
  month,
}: {
  entry?: Entry
  self: Player
  players: Player[]
  month: number
}) {
  const [open, show] = useState<number | null>(null)
  const holders = useMemo(() => holdersOf(players), [players])
  const wild = useMemo(() => rankPlayers(players, true, month), [players, month])
  const card = wild.find((r) => r.player === self)
  const chosen = open === null ? null : self.stocks[open]
  const catalog = useCatalog()
  const stockOf = (t: string, country: string): Stock =>
    (entry?.picks ?? catalog?.stocks)?.find((p) => p.symbol === t && p.country === country) ??
    catalog?.stocks.find((p) => p.symbol === t && p.country === country) ?? {
      symbol: t,
      name: t,
      country,
      market: marketOf(t, country),
    }
  const nameOf = (t: string, country: string) => stockOf(t, country).name
  return (
    <section className="me-block">
      <div className="me-title">
        <h2>{entry ? tr('Twój skład') : tr('Skład')}</h2>
      </div>
      <div className="me-squad">
        {self.stocks.map((s, i) => {
          if (!s.t)
            return (
              <div key={i} className="me-stock me-cash">
                <span className="me-stock-top">
                  <Mark name="" />
                  <span>
                    <b>{s.label}</b>
                    <small>{s.country === 'PL' ? tr('GPW') : tr('Świat')}</small>
                  </span>
                </span>
                <i className="me-flat" aria-hidden="true" />
                <strong>{percent(0)}</strong>
                <span className="me-stock-foot">
                  <span>{tr('25% składu stoi w miejscu')}</span>
                </span>
              </div>
            )
          const value = s.series[month]
          const others = (holders.get(listingId({ symbol: s.t, country: s.country })) ?? 1) - 1
          return (
            <button
              key={i}
              type="button"
              className="me-stock"
              aria-expanded={open === i}
              aria-label={tr`${nameOf(s.t, s.country)}, wykres`}
              onClick={() => show(open === i ? null : i)}
            >
              <span className="me-stock-top">
                <Mark name={s.t} country={s.country} />
                <span>
                  <b>{s.t}</b>
                  <small>{nameOf(s.t, s.country)}</small>
                </span>
              </span>
              <Spark series={s.series.slice(0, month + 1)} />
              <strong style={{ color: tone(value) }}>{percent(value)}</strong>
              <span className="me-stock-foot">
                <span>{tr`${delta(value / 4)} w wyniku`}</span>
                <span>
                  <Users size={13} />
                  {others
                    ? tr`też ${others} ${plural(others, tr('gracz'), tr('graczy'), tr('graczy'))}`
                    : entry
                      ? tr('tylko Ty')
                      : tr('jedyny wybór')}
                </span>
              </span>
            </button>
          )
        })}
        <div className={'me-stock me-wild' + (card ? '' : ' none')}>
          {card ? (
            <>
              <span className="me-stock-top">
                <WildMark id={self.wildId} />
                <span>
                  <b>{tr('Dzika karta')}</b>
                  <small>{wildLabel(self.wild)}</small>
                </span>
              </span>
              <Spark series={self.bonus.slice(0, month + 1)} />
              <strong>{percent(self.bonus[month])}</strong>
              <span className="me-stock-foot">
                <span>{tr('Osobny ranking')}</span>
                <span>
                  #{card.rank} / {wild.length}
                </span>
              </span>
            </>
          ) : (
            <p>{entry ? tr('Grasz bez dzikiej karty.') : tr('Bez dzikiej karty.')}</p>
          )}
        </div>
      </div>
      {chosen && (
        <AssetChart
          asset={companyAsset(stockOf(chosen.t, chosen.country), month, chosen.series)}
          at={month}
          close={() => show(null)}
          heading="h3"
        />
      )}
    </section>
  )
}

// Dwie osoby przed graczem i dwie za nim.
function Ladder({ now: { table, row, rank } }: { now: Moment }) {
  const own = table[row].score
  const next = table
    .slice(0, row)
    .reverse()
    .find((r) => r.score > own)
  const start = Math.max(0, Math.min(table.length - 5, row - 2))
  return (
    <div className="me-tile me-ladder">
      <h3>
        {next
          ? tr`Do miejsca #${next.rank} brakuje ${points(next.score - own)}`
          : tr('Nikt nie ma lepszego wyniku')}
      </h3>
      <ol>
        {table.slice(start, start + 5).map((r) => {
          const me = r === table[row]
          return (
            <li key={r.player.nick} className={me ? 'self' : ''}>
              <span>#{r.rank}</span>
              <TeamFace team={r.player.team} />
              <b>
                {me ? (
                  r.player.nick + (r.player.self ? tr(' (Ty)') : '')
                ) : (
                  <a className="person-link" href={profileLink(r.player.nick)}>
                    {r.player.nick}
                  </a>
                )}
              </b>
              <em>{me ? percent(r.score) : r.rank === rank ? tr('remis') : delta(r.score - own)}</em>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Duel({ self, boss, month }: { self: Player; boss: Player; month: number }) {
  const gap = Number((self.series[month] - boss.series[month]).toFixed(2))
  const won = months.slice(0, month).map((_, i) => growth(self.series, i + 1) > growth(boss.series, i + 1))
  const count = won.filter(Boolean).length
  return (
    <div className="me-tile me-duel">
      <h3>
        {tr`${self.self ? tr('Ty') : self.nick} kontra`}{' '}
        <a className="person-link" href={profileLink(boss.nick)}>
          {boss.nick}
        </a>
      </h3>
      <strong style={{ color: tone(gap) }}>{gap ? points(gap) : tr('Remis')}</strong>
      <p>
        {gap > 0
          ? tr('przewagi nad streamerem')
          : gap < 0
            ? tr('straty do streamera')
            : tr('co do setnej części procenta')}
      </p>
      <div className="me-rounds">
        <span aria-hidden="true">
          {months.map((m, i) => (
            <i key={m} className={i >= month ? '' : won[i] ? 'won' : 'lost'} />
          ))}
        </span>
        <small>{tr`${count} z ${month} ${month === 1 ? tr('miesiąca') : tr('miesięcy')} dla ${self.self ? tr('Ciebie') : self.nick}`}</small>
      </div>
      <TeamBust team={boss.team} />
    </div>
  )
}

function Team({ now: { team, month }, team: name }: { now: Moment; team: string }) {
  const inside = team.mine <= 10
  const missing = team.mine - 10
  return (
    <div className="me-tile me-team">
      <h3>{tr`Team ${name}`}</h3>
      <strong>
        #{team.place}
        <small>{tr`z ${crews.length} teamów`}</small>
      </strong>
      <p>
        {team.place === 1
          ? tr`${months[month - 1]} wygrywa team ${name}. Team wskazuje cel charytatywny.`
          : tr`${months[month - 1]} wygrywa team ${team.leader}.`}
      </p>
      <div className="me-ten">
        <span aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} className={i + 1 === team.mine ? 'on' : ''}>
              {i + 1}
            </i>
          ))}
        </span>
        <small>
          {inside
            ? tr`${team.mine}. wynik w teamie wchodzi do średniej.`
            : tr`Do dziesiątki, która się liczy, brakuje ${missing} ${plural(missing, tr('miejsca'), tr('miejsc'), tr('miejsc'))}.`}
        </small>
      </div>
    </div>
  )
}

const badges: Record<BadgeId, [name: string, how: string, icon: LucideIcon, tone: string]> = words({
  rynek: ['Bije rynek', 'Wynik lepszy niż S&P 500', ChartNoAxesCombined, '#d0ff63'],
  streamer: ['Streamer w tyle', 'Wynik lepszy niż streamer tej ekipy', Swords, '#ffa1d6'],
  czolowka: ['Pięćdziesiątka', 'Miejsce w pierwszej pięćdziesiątce', Trophy, '#a8dcff'],
  lider: ['Lider teamu', 'Najlepszy miesiąc w całym teamie', Crown, '#d3c8ff'],
  rakieta: ['Rakieta', 'Spółka w składzie rośnie o 20%', Rocket, '#ffa1d6'],
  seria: ['Seria', 'Cztery miesiące z rzędu na plusie', Flame, '#d0ff63'],
  skok: ['Skok', 'Sto miejsc w górę w jeden miesiąc', Medal, '#d3c8ff'],
  as: ['As w rękawie', 'Dzika karta rośnie o 20%', Spade, '#a8dcff'],
})

export function Badges({
  self,
  boss,
  moments,
  month,
}: {
  self: Player
  boss?: Player
  moments: Moment[]
  month: number
}) {
  const since = useMemo(() => badgesOf(self, boss, moments), [self, boss, moments])
  const got = (id: BadgeId) => since[id] > 0 && since[id] <= month
  // Streamer nie może pokonać samego siebie, więc ta odznaka go nie dotyczy.
  const shown = badgeIds.filter((id) => id !== 'streamer' || !self.streamer)
  return (
    <section className="me-block">
      <div className="me-title">
        <h2>{tr('Odznaki')}</h2>
        <span>{tr`${shown.filter(got).length} z ${shown.length}`}</span>
      </div>
      <ul className="me-badges" style={{ '--count': shown.length } as CSSProperties}>
        {shown.map((id) => {
          const [name, how, Icon, color] = badges[id]
          return (
            <li key={id} className={got(id) ? 'got' : ''} style={{ '--tone': color } as CSSProperties}>
              <span aria-hidden="true">
                <svg viewBox="0 0 100 100" fill="currentColor">
                  <path d={seal} />
                </svg>
                <Icon />
              </span>
              <b>{name}</b>
              <p>{how}</p>
              <small>{got(id) ? tr`Zdobyta: ${inline(months[since[id] - 1])}` : tr('Jeszcze nie')}</small>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// Po terminie bez zatwierdzonego składu: sezon z trybun, ale konto i karta zostają.
function Stands({ nick, provider, account, logout, cfd }: Omit<Props, 'entry'>) {
  return (
    <>
      <div className="me-top me-start">
        <ChartBackdrop seed={5} />
        <div className="me-lead">
          <Nick nick={nick} logout={logout} />
          <p className="me-story">
            {tr(
              'Zapisy na sezon 2027 są zamknięte, więc tym razem grasz z trybun. Ranking i społeczności są dla Ciebie otwarte.',
            )}
          </p>
          <div className="me-go">
            <a className="pill lime" href="#ranking">
              {tr('Zobacz ranking')} <ArrowRight />
            </a>
            <CfdDoor {...{ nick, cfd }} />
          </div>
        </div>
        <PlayerCard {...{ nick, provider, account, logout }} team="" picks={[]} wild="" stands />
      </div>
      <Popular />
    </>
  )
}

// Widok przed zatwierdzeniem: co już jest i czego brakuje, a w trybie pokazowym też ile zostało czasu.
function Start({ draft, nick, provider, account, open, logout, cfd }: Omit<Props, 'entry'>) {
  return (
    <>
      <div className="me-top me-start">
        <ChartBackdrop seed={5} />
        <div className="me-lead">
          <Nick nick={nick} logout={logout} />
          <Steps draft={draft} open={open}>
            <CfdDoor {...{ nick, cfd }} />
          </Steps>
        </div>
        <PlayerCard
          {...{ nick, provider, account, logout }}
          team={draft.team}
          picks={draft.picks}
          wild={draft.wild}
          wildId={draft.wildId}
        />
      </div>
      <Popular />
    </>
  )
}

// Najczęstsze wybory, osobno dla dwóch rynków. Dopóki nie znamy składów innych graczy, ma je tylko tryb pokazowy.
const Popular = () => sample && <Favourites />
function Favourites() {
  const { month, stage } = useSeason()
  // Przed startem zamiast wykresu i wyniku jest nazwa spółki. Wyniki pojawią się, gdy gra ruszy.
  const early = stage === 'before'
  const catalog = useCatalog()
  const [local, world, total] = useMemo(() => {
    const players = simulate(null)
    const all = [...holdersOf(players)].sort((a, b) => b[1] - a[1])
    const of = (polish: boolean) => all.filter(([id]) => id.startsWith('PL:') === polish).slice(0, 5)
    return [of(true), of(false), players.length]
  }, [])
  return (
    <section className="me-block">
      <div className="me-title">
        <h2>{tr('Co wybierają inni')}</h2>
        <span>{tr`${total} graczy w symulacji`}</span>
      </div>
      <div className={'me-popular' + (early ? ' early' : '')}>
        {[local, world].map((list, i) => (
          <ol key={i} aria-label={i ? tr('Świat') : tr('GPW')}>
            {list.map(([id, count]) => {
              const [country, symbol] = id.split(':')
              const series = listingPath({ country, symbol }, month)
              return (
                <li key={id}>
                  <Mark name={symbol} country={country} />
                  <b>{symbol}</b>
                  {early ? (
                    <i>{catalog?.stocks.find((s) => s.symbol === symbol && s.country === country)?.name}</i>
                  ) : (
                    <Spark series={series} />
                  )}
                  <span>
                    {count} {plural(count, tr('gracz'), tr('graczy'), tr('graczy'))}
                  </span>
                  {!early && <strong style={{ color: tone(last(series)) }}>{percent(last(series))}</strong>}
                </li>
              )
            })}
          </ol>
        ))}
      </div>
    </section>
  )
}
