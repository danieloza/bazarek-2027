import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { ArrowLeft, Pause, Pencil, Play, RotateCcw, SkipForward } from 'lucide-react'
import { dip } from '../dip'
import { percent } from '../model'
import { Tabs } from './Board'
import { Cell } from './Cell'
import { moneyOf, sourceOf, useDeals } from './deal'
import { anyStart, createDrill, dayId, LEAD, LENGTH, results, spanOf, startOn, tapeOf, tempos } from './drill'
import type { Drill, DrillView } from './drill'
import { offline } from './feed'
import { clock, dollars, quote, share } from './format'
import { Icon, toned } from './Icon'
import { inkOn, readLook, saveLook, usual, type Look } from './look'
import { assetOf, groups, offered as assets, type Candle } from './market'
import { Mine, type Shelf } from './Mine'
import { nthDay } from './paint'
import { boardOf, DRILL } from './shapes'
import { StudyMenu, type Report } from './StudyMenu'
import { summaryOf } from './summary'
import { Ticket } from './Ticket'
import { guideOf, Tools, type Hand } from './Tools'
import './journal.css'
import './practice.css'
import { local, locale, tr, words } from '../lang'

const DAY = 864e5
const dates = local(
  (locale) =>
    new Intl.DateTimeFormat(locale, {
      ...{ day: 'numeric', month: 'long', year: 'numeric' },
      timeZone: 'Europe/Warsaw',
    }),
)
const moment = (t: number, step: number) => dates().format(t) + (step < DAY ? `, ${clock(t)}` : '')
const tempoOf = (step: number) => tempos.find(([ms]) => ms === step)![1]
// Rozpoczęty trening czeka, gdy gracz wróci na chwilę do gry.
let kept: Drill | undefined

// Prawdziwy wykres, który urywa się w połowie ekranu. To początek historii, sprzed każdego możliwego startu,
// więc niczego nie zdradza.
function Ghost({ list }: { list: Candle[] }) {
  const high = Math.max(...list.map(({ h }) => h)),
    low = Math.min(...list.map(({ l }) => l)),
    y = (price: number) => 4 + (1 - (price - low) / (high - low || 1)) * 92
  const line = list.map(({ c }, i) => `${i ? 'L' : 'M'}${(i / (list.length - 1)) * 100} ${y(c).toFixed(2)}`)
  return (
    <div className="drill-ghost" aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d={line.join('')} pathLength={1} />
      </svg>
      <i style={{ top: y(list[list.length - 1].c) + '%' }} />
    </div>
  )
}

type Choice = { asset: string; step: number; day: string }
// Wybór instrumentu, świecy i chwili, od której wykres rusza.
function Setup({ first, start }: { first: string; start: (drill: Drill, from: Element) => void }) {
  const [{ asset: id, step, day }, setChoice] = useState<Choice>({ asset: first, step: 36e5, day: '' })
  const change = (part: Partial<Choice>) => setChoice((old) => ({ ...old, ...part }))
  const [found, setFound] = useState<{ key: string; tape?: Candle[] }>()
  const [tries, setTries] = useState(0)
  const asset = assetOf(id),
    key = `${id}/${step}`
  useEffect(() => {
    let gone = false
    setFound(undefined)
    tapeOf(asset, step).then(
      (tape) => gone || setFound({ key, tape }),
      () => gone || setFound({ key }),
    )
    return () => {
      gone = true
    }
  }, [key, tries])
  const tape = found?.key === key ? found.tape : undefined,
    span = tape && spanOf(tape),
    past = results()
  const story = offline
    ? tr('Kopia bez internetu nie zna historii kursów.')
    : found && !tape
      ? tr`${asset.pair ? tr('Giełda Kraken nie podała') : asset.market === 'xyz' ? tr('Hyperliquid nie podało') : tr('Yahoo Finance nie podało')} historii.`
      : tape && !span
        ? tr('Ten instrument ma za krótką historię na takich świecach. Wybierz krótszą świecę.')
        : tape && span
          ? tr`Historia sięga od ${dates().format(tape[span.first].t)} do ${dates().format(tape[span.last].t)}.`
          : tr('Wczytuję prawdziwą historię kursu.')
  return (
    <div className="drill-set">
      {tape && span && <Ghost key={key} list={tape.slice(0, LEAD)} />}
      <div className="drill-lead">
        <h2>{tr('Cofnij wykres i zagraj jeszcze raz')}</h2>
        <p>
          {tr(
            'Dostajesz osobne 10 000 $ i prawdziwy wykres zatrzymany w przeszłości. Następne świece odsłaniasz sam, a spread, noce, stop loss i margin call działają jak w grze.',
          )}
        </p>
        <p>{tr`Trening trwa najwyżej ${LENGTH} świec i nie zmienia Twojego rachunku w rundzie.`}</p>
        {past.length > 0 && (
          <section aria-labelledby="drill-past">
            <h3 id="drill-past">{tr('Ostatnie treningi')}</h3>
            <ul>
              {past.slice(0, 5).map((r) => (
                <li key={r.from + r.asset + r.to + r.result}>
                  <Icon asset={assetOf(r.asset)} />
                  <span>
                    <b>{assetOf(r.asset).name}</b>
                    <small>{tr`${dates().format(r.from)}, świeca ${tempoOf(r.step)}`}</small>
                  </span>
                  <b className={toned(r.result)}>{percent(r.result)}</b>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <form
        className="desk-ticket"
        aria-label={tr('Nowy trening')}
        onSubmit={(e) => {
          e.preventDefault()
          if (!tape || !span) return
          const at = day ? startOn(tape, day)! : anyStart(tape)!
          const { submitter } = e.nativeEvent as SubmitEvent
          start(createDrill(asset, step, tape, at), submitter ?? e.currentTarget)
        }}
      >
        <label className="desk-field">
          <span>{tr('Instrument')}</span>
          <select className="drill-box" value={id} onChange={(e) => change({ asset: e.target.value })}>
            {groups.map((group) => (
              <optgroup key={group} label={tr(group)}>
                {assets
                  .filter((a) => a.group === group)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="desk-field" role="group" aria-label={tr('Jedna świeca')}>
          <span>{tr('Jedna świeca')}</span>
          <div className="desk-pick">
            {tempos.map(([ms, name]) => (
              <button type="button" key={ms} aria-pressed={ms === step} onClick={() => change({ step: ms })}>
                {name}
              </button>
            ))}
          </div>
        </div>
        <div className="desk-field" role="group" aria-label={tr('Początek')}>
          <span>{tr('Początek')}</span>
          <div className="desk-pick">
            <button type="button" aria-pressed={!day} onClick={() => change({ day: '' })}>
              {tr('Losowy moment')}
            </button>
            <button
              type="button"
              aria-pressed={!!day}
              disabled={!span}
              onClick={() => change({ day: dayId(tape![span!.first].t) })}
            >
              {tr('Wybrany dzień')}
            </button>
          </div>
          {day && span && (
            <input
              type="date"
              className="drill-box"
              aria-label={tr('Dzień, od którego rusza trening')}
              required
              value={day}
              min={dayId(tape![span.first].t)}
              max={dayId(tape![span.last].t)}
              onChange={(e) => e.target.value && change({ day: e.target.value })}
            />
          )}
        </div>
        <p className="desk-risk" role="status">
          {story}
          {!day && span && tr(' Datę zobaczysz dopiero na końcu, żeby nikt nie grał z pamięci.')}
        </p>
        {found && !tape && !offline ? (
          <button type="button" className="desk-open" onClick={() => setTries(tries + 1)}>
            {tr('Spróbuj ponownie')}
          </button>
        ) : (
          <button className="desk-open" disabled={!span}>
            {tr('Zacznij trening')}
          </button>
        )}
      </form>
    </div>
  )
}

const speeds: [string, string, string][] = words([
  ['1000', '1×', 'Świeca co sekundę'],
  ['500', '2×', 'Dwie świece na sekundę'],
  ['200', '5×', 'Pięć świec na sekundę'],
])
// Pasek pod wykresem, jak w odtwarzaczu filmu.
function Reel({ drill, view }: { drill: Drill; view: DrillView }) {
  const [speed, setSpeed] = useState('500')
  const [going, setGoing] = useState(false)
  const { over, done, total, said } = view
  const running = going && !over
  useEffect(() => {
    if (!running) return
    const timer = setInterval(drill.next, +speed)
    return () => clearInterval(timer)
  }, [running, speed, drill])
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowRight' || e.ctrlKey || e.metaKey || e.altKey) return
      if ((e.target as Element).closest?.('input, select, textarea, .desk-pop, .desk-tabs')) return
      e.preventDefault()
      drill.next()
    }
    document.addEventListener('keydown', press)
    return () => document.removeEventListener('keydown', press)
  }, [drill])
  return (
    <div className="drill-reel">
      <div
        className="drill-track"
        role="progressbar"
        aria-label={tr('Postęp treningu')}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <i style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <button
        type="button"
        className="drill-next"
        title={tr('Strzałka w prawo robi to samo')}
        disabled={over || running}
        onClick={drill.next}
      >
        <SkipForward /> {tr('Następna świeca')}
      </button>
      <button type="button" aria-pressed={running} disabled={over} onClick={() => setGoing(!running)}>
        {running ? <Pause /> : <Play />} {running ? tr('Zatrzymaj') : tr('Odtwarzaj')}
      </button>
      <Tabs label={tr('Tempo')} list={speeds} value={speed} pick={setSpeed} />
      <p role="status" className={said?.tone}>
        {said ? <span key={said.id}>{said.text}</span> : tr`${done} z ${total} świec`}
      </p>
      <button type="button" className="drill-stop" disabled={over} onClick={drill.finish}>
        {tr('Zakończ')}
      </button>
    </div>
  )
}

function Ending({
  view,
  another,
  repeat,
  choose,
}: {
  view: DrillView
  another: () => void
  repeat: () => void
  choose: () => void
}) {
  const { asset, step, began, now, account, value, result, hold } = view
  const s = useMemo(() => summaryOf(account, value, now), [account, value, now])
  const box = useRef<HTMLElement>(null)
  useEffect(() => box.current!.focus(), [])
  return (
    <section
      className={'desk-out drill-end' + (result > 0 ? ' won' : '')}
      aria-labelledby="drill-end"
      tabIndex={-1}
      ref={box}
    >
      <p>{account.out ? tr('Rachunek wyzerowany') : tr('Koniec treningu')}</p>
      <h2 id="drill-end">{percent(result)}</h2>
      <p>
        {tr('Samo trzymanie dałoby')} <b>{percent(hold)}</b>.
      </p>
      <p>{tr`${asset.name} od ${moment(began, step)} do ${moment(now, step)}.`}</p>
      {s.count > 0 && (
        <dl>
          <div>
            <dt>{tr('Pozycje')}</dt>
            <dd>{s.count}</dd>
          </div>
          <div>
            <dt>{tr('Na plusie')}</dt>
            <dd>{share(s.rate!, 0)}</dd>
          </div>
          <div>
            <dt>{tr('Największy spadek')}</dt>
            <dd>{share(s.drop, 1)}</dd>
          </div>
        </dl>
      )}
      <button type="button" className="desk-open" onClick={another}>
        {tr('Zagraj w innym momencie')}
      </button>
      <button type="button" onClick={repeat}>
        {tr('Powtórz ten sam')}
      </button>
      <button type="button" onClick={choose}>
        {tr('Zmień instrument')}
      </button>
    </section>
  )
}

function Match({ drill, restart, top }: { drill: Drill; restart: (drill?: Drill) => void; top: ReactNode }) {
  const view = useSyncExternalStore(drill.subscribe, drill.view)
  const { asset, step, account, value, result, hold, over, done, total } = view
  const [look, setLook] = useState(readLook)
  const latest = useRef(look)
  const dress = (part: Partial<Look>) => {
    latest.current = { ...latest.current, ...part }
    setLook(latest.current)
    saveLook(latest.current)
  }
  const [shelf, setShelf] = useState<Shelf>('open')
  const [peek, setPeek] = useState<boolean | null>(null)
  const [hand, setHand] = useState<Hand>({ tool: 'cross' })
  const [kit, setKit] = useState(false)
  const [cleared, setCleared] = useState(0)
  const [trial, setTrial] = useState<Report>()
  const { dealOf } = useDeals(view, drill, () => setShelf('orders'))
  const deal = { ...dealOf(asset.id), ...(over && { out: true, live: false }) }
  const { price, day } = view.quotes.get(asset.id)!
  const origin = drill.tape[0].t
  const stamp = (t: number) =>
    over ? moment(t, step) : nthDay(t, origin) + (step < DAY ? `, ${clock(t)}` : '')
  const guide = guideOf(hand.tool)
  return (
    <>
      <header className="desk-top">
        {top}
        <dl>
          <div className={toned(result)}>
            <dt>{tr('Rachunek treningowy')}</dt>
            <dd>{dollars(value, 2)}</dd>
            <dd>{tr`${percent(result)} od początku`}</dd>
          </div>
          <div>
            <dt>{tr('Wolne środki')}</dt>
            <dd>{dollars(moneyOf(view).free)}</dd>
            <dd>{tr`w pozycjach ${dollars(account.open.reduce((sum, p) => sum + p.stake, 0))}`}</dd>
          </div>
          <div>
            <dt>{tr('Samo trzymanie')}</dt>
            <dd>{percent(hold)}</dd>
            <dd>{tr('kupno na początku')}</dd>
          </div>
          <div>
            <dt>{tr('Zostało')}</dt>
            <dd>{over ? 0 : total - done}</dd>
            <dd>{tr`świec po ${tempoOf(step)}`}</dd>
          </div>
        </dl>
      </header>
      <div className="desk-floor">
        <div className="desk-mid">
          <section className="desk-chart desk-pane" aria-labelledby="desk-asset">
            <header>
              <Icon asset={asset} />
              <div>
                <h2 id="desk-asset">{asset.name}</h2>
                <small>
                  {tr`Prawdziwa historia z ${sourceOf(asset)}`}
                  {!over && tr(', data zasłonięta')}
                </small>
              </div>
              <p>
                <strong>{quote(price!, asset)}</strong>
                <small className={toned(day!)}>{tr`${percent(day!)} od początku`}</small>
              </p>
              <div className="desk-bar">
                <div className="desk-tools">
                  <StudyMenu {...{ look, trial }} change={dress} />
                  <button
                    type="button"
                    className="desk-pencil"
                    aria-label={tr('Rysowanie')}
                    title={tr('Rysowanie')}
                    aria-pressed={kit}
                    onClick={() => {
                      setKit(!kit)
                      setHand({ tool: 'cross' })
                    }}
                  >
                    <Pencil />
                  </button>
                  <button
                    type="button"
                    className="desk-fresh"
                    aria-label={tr('Zresetuj wykres')}
                    title={tr('Zresetuj wykres: najnowsze świece, zwykłe powiększenie i skala')}
                    onClick={() => {
                      setHand({ tool: 'cross' })
                      setCleared(cleared + 1)
                      dress({ slot: usual.slot, scale: usual.scale, hide: [] })
                    }}
                  >
                    <RotateCcw key={cleared} data-turn={!!cleared || undefined} />{' '}
                    <span>{tr('Zresetuj wykres')}</span>
                  </button>
                </div>
              </div>
            </header>
            <div className={'desk-board' + (kit ? ' drawing' : '')}>
              {!look.off.includes('tools') && (
                <Tools {...{ hand, look }} take={setHand} change={dress} asset={DRILL} />
              )}
              <div className="desk-cells" data-count={1}>
                <Cell
                  desk={drill}
                  {...{ view, look, hand, peek, setPeek, deal }}
                  change={dress}
                  place={{ asset: asset.id, step: String(step) }}
                  set={() => {}}
                  many={false}
                  active
                  activate={() => {}}
                  fresh={cleared}
                  take={setHand}
                  report={setTrial}
                  tape={view.list}
                  over={over}
                />
              </div>
              {guide && (
                <p className="desk-guide" role="status">
                  {guide}
                </p>
              )}
            </div>
            <Reel {...{ drill, view }} />
          </section>
          <div className="desk-low">
            <Mine desk={drill} view={view} pick={() => {}} tab={shelf} setTab={setShelf} stamp={stamp} />
          </div>
        </div>
        <div className="desk-side">
          {over ? (
            <Ending
              view={view}
              another={() => restart(createDrill(asset, step, drill.tape, anyStart(drill.tape)!))}
              repeat={() => restart(createDrill(asset, step, drill.tape, drill.start))}
              choose={() => restart()}
            />
          ) : (
            <Ticket deal={deal} />
          )}
        </div>
      </div>
    </>
  )
}

// Trening na historii: osobny ekran i osobny rachunek, więc runda toczy się dalej bez zmian.
export function Practice({ first, leave }: { first: string; leave: (from: Element) => void }) {
  const [drill, setDrill] = useState(kept)
  const [round, setRound] = useState(0)
  const look = readLook()
  // Nowy trening zaczyna na czystej tablicy, a powtórka i powrót z gry zostawiają rysunki.
  const begin = (next?: Drill) => {
    if (!next || next.start !== drill?.start || next.tape !== drill?.tape) boardOf(DRILL).set([])
    kept = next
    setDrill(next)
    setRound((n) => n + 1)
    scrollTo({ top: 0, behavior: 'instant' })
  }
  const top = (
    <>
      <button type="button" className="drill-back" onClick={(e) => leave(e.currentTarget)}>
        <ArrowLeft /> {tr('Wróć do gry')}
      </button>
      <h1>{tr('Trening')}</h1>
    </>
  )
  return (
    <main
      id="cfd-gra"
      className="desk drill"
      style={
        {
          ...{ '--up': look.up, '--on-up': inkOn(look.up) },
          ...{ '--down': look.down, '--on-down': inkOn(look.down) },
          ...{ '--back': look.back, '--zoom': look.size, '--low': look.low },
        } as CSSProperties
      }
    >
      {drill ? (
        <Match key={round} {...{ drill, top }} restart={begin} />
      ) : (
        <>
          <header className="desk-top">{top}</header>
          <Setup
            first={first}
            start={(next, from) =>
              void dip(
                () => begin(next),
                () => {},
                from,
              )
            }
          />
        </>
      )}
    </main>
  )
}
