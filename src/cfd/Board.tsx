import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Crown, PhoneCall, RotateCcw, TrendingDown, TrendingUp, X } from 'lucide-react'
import { percent } from '../model'
import { plural } from '../season'
import { live } from '../konto'
import { Mark } from '../Mark'
import { sample } from '../stage'
import { called, type Desk, type Filter, type View } from './engine'
import { clock, date, day, dollars, gain, lever, monthName, monthOf, monthYear, quote } from './format'
import { ENTRY, lackOf, roundOf, type Closed, type Entry, type Position, START } from './ledger'
import { Icon } from './Icon'
import { assetOf } from './market'
import { ProfileLink } from './ProfileLink'
import { Item, Menu } from './Pop'
import type { Move, Row } from './rivals'
import { nameOf } from './wire'
import { useStrip } from './strip'
import './journal.css'
import { tr, words } from '../lang'

export const side = (p: Pick<Position, 'long' | 'lever'>) =>
  `${p.long ? tr('Long') : tr('Short')} ${lever(p.lever)}`
export const reasons: Record<Closed['why'], string> = words({
  hand: 'zamknięta ręcznie',
  sl: 'stop loss',
  tp: 'take profit',
  burn: 'margin call',
  sunk: 'margin call rachunku',
  round: 'koniec rundy',
})

export function Tabs<T extends string>({
  label,
  list,
  value,
  pick,
  mark = value,
  children,
}: {
  label: string
  // Wartość, napis i, przy skrótach, pełna nazwa.
  list: [T, string, string?][]
  value: T
  pick: (value: T) => void
  // Zakładka, która ma być w kadrze, gdy pasek się przewija.
  mark?: string
  // Zakładki przed listą.
  children?: ReactNode
}) {
  const strip = useStrip(mark)
  return (
    <div className="desk-tabs" role="group" aria-label={label} ref={strip}>
      {children}
      {list.map(([id, text, name]) => (
        <button
          type="button"
          key={id}
          aria-label={name}
          title={name}
          aria-pressed={id === value}
          onClick={() => pick(id)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

// Znak platformy przy nicku. Czytnik ekranu dostaje jej nazwę na karcie gracza.
export const From = ({ platform }: { platform?: string }) =>
  platform ? (
    <i className="desk-from" title={platform} aria-hidden="true">
      <Mark name={platform} />
    </i>
  ) : null

function MoveLine({ move, nick, show }: { move: Move; nick?: string; show?: (nick: string) => void }) {
  const self = move.nick === nick
  // Na wspólnej liście są tylko świeże ruchy, a w historii gracza cały miesiąc.
  const when = <time>{show ? clock(move.t) : `${day(move.t)}, ${clock(move.t)}`}</time>
  const who = show && (
    <button type="button" className="desk-nick" onClick={() => show(move.nick)}>
      {!self && <From platform={move.platform} />}
      {self ? tr('Ty') : move.nick}
    </button>
  )
  if (move.kind === 'out')
    return (
      <li className={'out' + (self ? ' self' : '')}>
        {when}
        <X />
        <p>
          {who} <span>{self ? tr('zerujesz rachunek') : tr('zeruje rachunek')}</span>
        </p>
        <b>{dollars(0)}</b>
      </li>
    )
  if (move.kind === 'again')
    return (
      <li className={self ? 'self' : undefined}>
        {when}
        <RotateCcw />
        <p>
          {who} <span>{tr`${self ? tr('zaczynasz') : tr('zaczyna')} ${move.count}. podejście`}</span>
        </p>
        <em>{dollars(START)}</em>
      </li>
    )
  const { trade } = move,
    { name } = assetOf(trade.asset)
  const burned = move.kind === 'close' && called(move.trade)
  // Na wspólnej liście czasownik stoi po nicku, a w historii gracza zdanie zaczyna nazwa ruchu.
  const words = burned
    ? [tr('dostajesz margin call:'), tr('dostaje margin call:'), tr('Margin call:')]
    : move.kind === 'open'
      ? [tr('otwierasz'), tr('otwiera'), tr('Otwarcie:')]
      : [tr('zamykasz'), tr('zamyka'), tr('Zamknięcie:')]
  const Sign = burned ? PhoneCall : trade.long ? TrendingUp : TrendingDown
  return (
    <li className={(burned ? 'burn' : trade.long ? 'up' : 'down') + (self ? ' self' : '')}>
      {when}
      <Sign />
      <p>
        {who}{' '}
        <span>
          {words[self ? 0 : show ? 1 : 2]} {trade.long ? 'long' : 'short'} {lever(trade.lever)}, {name}
        </span>
      </p>
      {move.kind === 'open' ? (
        <em>{dollars(trade.stake)}</em>
      ) : (
        <b className={move.trade.pnl < 0 ? 'minus' : 'plus'}>{gain(move.trade.pnl)}</b>
      )}
    </li>
  )
}

const filters: [Filter, string][] = words([
  ['all', 'Wszystkie'],
  ['close', 'Zamknięcia'],
  ['burn', 'Margin call'],
])
// Jedna cena potrafi ruszyć kilka pozycji w tej samej chwili, więc ruch poznajemy po pozycji, a nie po czasie.
const keyOf = (move: Move) => move.nick + move.kind + ('trade' in move ? move.trade.id : move.t)

// Wspólna lista: każde otwarcie, zamknięcie i wyzerowanie, od najnowszego.
export function Moves({
  desk,
  view,
  nick,
  show,
}: {
  desk: Desk
  view: View
  nick: string
  show: (nick: string) => void
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const list = useMemo(() => desk.moves(filter, 30), [desk, filter, view.turn, view.account])
  return (
    <section className="desk-moves desk-pane" aria-labelledby="desk-moves">
      <header>
        <h2 id="desk-moves">{tr('Ruchy graczy')}</h2>
        <Tabs label={tr('Które ruchy')} list={filters} value={filter} pick={setFilter} />
      </header>
      <div className="desk-scroll">
        {list.length ? (
          <ul>
            {list.map((move) => (
              <MoveLine key={keyOf(move)} {...{ move, nick, show }} />
            ))}
          </ul>
        ) : (
          <p className="desk-empty">
            {!view.ready
              ? tr('Zbieram ruchy z całego miesiąca.')
              : filter === 'all'
                ? tr('Tu pojawi się każde otwarcie i zamknięcie pozycji.')
                : tr('Nikt jeszcze nie wykonał takiego ruchu.')}
          </p>
        )}
      </div>
    </section>
  )
}

const positions = (n: number) => `${n} ${plural(n, tr('pozycja'), tr('pozycje'), tr('pozycji'))}`
// Ile brakuje do rankingu, w kilku słowach.
export const lacking = ({ closed, days }: Entry) =>
  days
    ? tr`${positions(closed)} i ${days} ${plural(days, tr('dzień'), tr('dni'), tr('dni'))}`
    : positions(closed)
// To samo jako rada, co zrobić.
function advice({ closed, days }: Entry, started: boolean) {
  const what = tr`Zamknij jeszcze ${closed === 1 ? tr('jedną pozycję') : positions(closed)}`
  if (!days) return what + '.'
  if (days === 1) return what + (closed > 1 ? tr(', w tym jedną innego dnia.') : tr(', innego dnia.'))
  if (closed <= days) return tr`${what}, każdą innego dnia.`
  return tr`${what}, w ${days} ${started ? tr('kolejnych') : tr('różnych')} dniach.`
}
// Kropki: ile już jest, a ile brakuje.
const Pips = ({ name, have, all }: { name: string; have: number; all: number }) => (
  <div>
    <dt>{name}</dt>
    <dd aria-label={tr`${have} z ${all}`}>
      {Array.from({ length: all }, (_, i) => (
        <i key={i} className={i < have ? 'on' : undefined} />
      ))}
    </dd>
  </div>
)
const Gate = ({ entry, lack }: { entry: Entry; lack: Entry }) => (
  <div className="desk-gate" role="group" aria-label={tr('Droga do rankingu')}>
    <dl>
      <Pips name={tr('Pozycje')} have={Math.min(entry.closed, ENTRY.closed)} all={ENTRY.closed} />
      <Pips name={tr('Dni')} have={Math.min(entry.days, ENTRY.days)} all={ENTRY.days} />
    </dl>
    <p>{advice(lack, entry.days > 0)}</p>
  </div>
)

function RankLine({ row, place, show }: { row: Row; place?: number; show?: (nick: string) => void }) {
  const who = (
    <>
      <From platform={row.platform} />
      {row.self ? tr`${nameOf(row.nick)} (Ty)` : row.nick}
    </>
  )
  return (
    <li className={row.self ? 'self' : undefined}>
      <i>{place}</i>
      {show ? (
        <button type="button" className="desk-nick" onClick={() => show(row.nick)}>
          {who}
        </button>
      ) : (
        <span className="desk-nick">{who}</span>
      )}
      {row.out ? (
        <small>
          {day(row.out)}, {clock(row.out)}
        </small>
      ) : row.entry && !place ? (
        <small>{tr`${Math.min(row.entry.closed, ENTRY.closed)}/${ENTRY.closed} pozycji, ${Math.min(row.entry.days, ENTRY.days)}/${ENTRY.days} dni`}</small>
      ) : (
        <small>
          {row.tries > 1 && tr`${row.tries}. podejście, `}
          {dollars(row.value)}
        </small>
      )}
      <b className={row.result < 0 ? 'minus' : 'plus'}>{percent(row.result)}</b>
    </li>
  )
}
// Rywale z rynku. Nie zajmują miejsc w rankingu, bo to nie ludzie, tylko punkty odniesienia.
function Marks({ view: { marks, result } }: { view: View }) {
  const beaten = marks.filter((mark) => result > mark.result).length
  return (
    <div className="desk-marks">
      <h3>
        {tr('Rywale z rynku')} <small>{tr`wyprzedzasz ${beaten} z ${marks.length}`}</small>
      </h3>
      <dl>
        {[...marks]
          .sort((a, b) => b.result - a.result)
          .map((mark) => (
            <div key={mark.id} className={result > mark.result ? 'beaten' : undefined} title={mark.note}>
              <Icon asset={assetOf(mark.asset)} />
              <dt>
                {mark.name}
                {result > mark.result && <Check aria-label={tr('wyprzedzony')} />}
              </dt>
              <dd className={mark.result < 0 ? 'minus' : 'plus'}>{percent(mark.result)}</dd>
            </div>
          ))}
      </dl>
    </div>
  )
}
const SHORT = 8
// Ranking wybranego miesiąca i lista wyzerowanych. Miesiąc zmienia się na liście, która rośnie z każdą rundą.
export function Ranking({ desk, view, show }: { desk: Desk; view: View; show: (nick: string) => void }) {
  const [tab, setTab] = useState<'all' | 'out'>('all')
  const [whole, setWhole] = useState(false)
  // Dawny miesiąc. Bez niego widać trwającą rundę, więc z nowym miesiącem ranking sam przechodzi na nowy.
  const [past, setPast] = useState<{ id: string }>()
  const [old, setOld] = useState<Row[]>()
  useEffect(() => {
    if (!past) return
    let gone = false
    setOld(undefined)
    void desk.previous(past.id).then((rows) => !gone && setOld(rows))
    return () => {
      gone = true
    }
  }, [past, desk])
  const { round } = view,
    shown = past ? roundOf(past.id) : round,
    rows = past ? old : view.rows,
    ready = past ? !!old : view.ready
  // Kto wyzerował rachunek, zanim wszedł do rankingu, też tu jest, tylko bez miejsca.
  const dead = [...(rows ?? []), ...(past ? [] : view.outside)].filter((row) => row.out)
  const rowsOf = tab === 'out' ? dead : rows
  const places = new Map(rows?.map((row, i) => [row, i + 1]))
  const list = whole ? rowsOf : rowsOf?.slice(0, SHORT)
  // Własny wiersz jest widoczny zawsze, nawet z dalekiego miejsca.
  const self = tab !== 'out' && rowsOf?.find((row) => row.self)
  // Miesiąc z innego roku ma też rok, bo grudniów będzie więcej niż jeden.
  const name = shown.id.slice(0, 4) === round.id.slice(0, 4) ? monthName(shown.from) : monthYear(shown.from)
  const choose = (id?: string) => {
    setPast(id ? { id } : undefined)
    setTab('all')
    setWhole(false)
  }
  return (
    <section className="desk-rank desk-pane" aria-labelledby="desk-rank" tabIndex={-1}>
      <header>
        <h2 id="desk-rank">{tr('Ranking')}</h2>
        <Tabs
          label={tr('Który ranking')}
          list={[['out', tr`Wyzerowani${dead.length ? ` (${dead.length})` : ''}`]]}
          value={tab}
          mark={tab + shown.id}
          pick={(next) => {
            setTab(next)
            setWhole(false)
          }}
        >
          <Menu
            name={name}
            text={name}
            icon={null}
            label={tr('Miesiące rankingu')}
            className="desk-month"
            pop="months"
            chosen={tab === 'all'}
            instead={tab === 'all' ? undefined : () => choose(past?.id)}
            after={<ChevronDown />}
          >
            {(close) => (
              <>
                <Item
                  text={monthYear(round.from)}
                  note={tr('trwa')}
                  pressed={!past}
                  run={() => {
                    choose()
                    close()
                  }}
                />
                {view.rounds.map((id) => (
                  <Item
                    key={id}
                    text={monthYear(roundOf(id).from)}
                    note={tr('zakończony')}
                    pressed={past?.id === id}
                    run={() => {
                      choose(id)
                      close()
                    }}
                  />
                ))}
                <hr />
                <Item text={monthYear(round.to)} note={tr`od ${date(round.to)}`} disabled run={() => {}} />
              </>
            )}
          </Menu>
        </Tabs>
      </header>
      <div className="desk-scroll">
        {!past && tab === 'all' && view.road && <Gate {...view.road} />}
        {past && tab === 'all' && old && old.length > 1 && (
          <p className="desk-winner">
            <Crown /> {tr`Zwycięzca ${monthOf(shown.from)}:`} <From platform={old[0].platform} />
            {old[0].nick}
          </p>
        )}
        {list?.length ? (
          <ol>
            {list.map((row) => (
              <RankLine key={row.nick} row={row} place={places.get(row)} show={past ? undefined : show} />
            ))}
            {self && !list.includes(self) && (
              <RankLine row={self} place={places.get(self)} show={past ? undefined : show} />
            )}
          </ol>
        ) : (
          <p className="desk-empty">
            {!ready
              ? tr('Liczę wyniki graczy.')
              : past && !rows?.length
                ? tr('Nie udało się wczytać tego miesiąca. Wybierz go z listy jeszcze raz.')
                : tab === 'out'
                  ? past
                    ? tr('Nikt nie wyzerował wtedy rachunku.')
                    : tr('Nikt jeszcze nie wyzerował rachunku.')
                  : view.server && round.id >= ENTRY.from
                    ? tr('W tej rundzie nikt nie ma jeszcze miejsca.')
                    : tr('Nikt jeszcze nie otworzył pozycji w tej rundzie.')}
          </p>
        )}
        {!!rowsOf && rowsOf.length > SHORT && (
          <button type="button" className="desk-link" onClick={() => setWhole(!whole)}>
            {whole ? tr('Zwiń listę') : tr`Pokaż wszystkich (${rowsOf.length})`}
          </button>
        )}
        {!past && tab === 'all' && view.outside.length > 0 && (
          <div className="desk-queue">
            <h3>{tr('W drodze do rankingu')}</h3>
            <ul>
              {view.outside
                .filter((row, i) => i < SHORT || row.self)
                .map((row) => (
                  <RankLine key={row.nick} {...{ row, show }} />
                ))}
            </ul>
          </div>
        )}
        {!past && tab === 'all' && view.marks.length > 0 && <Marks view={view} />}
      </div>
      <p className="desk-note">
        {sample
          ? tr('Rywale są wymyśleni, a ich ruchy liczy program.')
          : view.server
            ? (round.id < ENTRY.from
                ? tr`Od stycznia miejsce dostaje, kto zamknie ${ENTRY.closed} pozycji w co najmniej ${ENTRY.days} różnych dniach.`
                : tr`Miejsce dostaje, kto zamknie ${ENTRY.closed} pozycji w co najmniej ${ENTRY.days} różnych dniach.`) +
              tr(' Wyniki liczy serwer gry, po tych samych kursach.')
            : live
              ? tr(
                  'Grasz bez konta, więc widzisz tylko swój wynik. Po zalogowaniu wejdziesz do wspólnego rankingu.',
                )
              : tr('Wspólnego rankingu jeszcze nie ma. Widzisz tu tylko swój wynik.')}
      </p>
    </section>
  )
}

// Rachunek jednego gracza: wynik, otwarta pozycja i wszystkie jego ruchy.
export function TraderCard({
  desk,
  view,
  who,
  close,
}: {
  desk: Desk
  view: View
  who: string
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const trader = desk.trader(who)
  const place = view.rows.findIndex((row) => row.nick === who)
  const row = view.rows[place] ?? view.outside.find((row) => row.nick === who)
  if (!row) return null
  const lack = place < 0 && row.entry && lackOf(view.round.id, row.entry)
  const moves: Move[] = !trader
    ? []
    : [
        ...trader.open.map((trade): Move => ({ kind: 'open', nick: who, t: trade.at, trade })),
        ...trader.closed
          .slice(0, 40)
          .map((trade): Move => ({ kind: 'close', nick: who, t: trade.end, trade })),
      ]
  const { done = trader?.closed.length, wins = trader?.closed.filter((trade) => trade.pnl > 0).length } =
    trader ?? {}
  return (
    <dialog
      ref={dialog}
      className="desk-card"
      aria-labelledby="desk-card"
      onClose={close}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
    >
      <div>
        <div className="desk-card-head">
          <h2 id="desk-card">{who}</h2>
          <button
            type="button"
            className="desk-x"
            aria-label={tr('Zamknij')}
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        {row.platform && (
          <p className="desk-card-from">
            <From platform={row.platform} /> {tr`Konto ${row.platform}`}
            <ProfileLink key={row.id} id={row.id} platform={row.platform} />
          </p>
        )}
        <p className={'desk-card-result ' + (row.result < 0 ? 'minus' : 'plus')}>{percent(row.result)}</p>
        <p>
          {row.out
            ? tr`Rachunek wyzerowany ${date(row.out)} o ${clock(row.out)}.`
            : place >= 0 && view.rows.length > 1
              ? tr`${place + 1}. miejsce, na rachunku ${dollars(row.value)}.`
              : tr`Na rachunku ${dollars(row.value)}.`}{' '}
          {lack && tr`Do rankingu brakuje: ${lacking(lack)}. `}
          {!trader
            ? tr('Wczytuję pozycje i ruchy.')
            : done
              ? tr`Zamkniętych pozycji: ${done}, z zyskiem: ${wins}.`
              : tr('Nie ma jeszcze zamkniętych pozycji.')}
        </p>
        {trader?.open.map((p) => (
          <p
            className="desk-card-open"
            key={p.id}
          >{tr`Teraz: ${side(p)}, ${assetOf(p.asset).name}, wkład ${dollars(p.stake)}, wejście ${quote(p.entry, assetOf(p.asset))}`}</p>
        ))}
        {moves.length > 0 && (
          <ul className="desk-list">
            {moves.map((move) => (
              <MoveLine key={keyOf(move)} move={move} />
            ))}
          </ul>
        )}
      </div>
    </dialog>
  )
}
