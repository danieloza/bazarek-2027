import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { PhoneCall, X } from 'lucide-react'
import { percent } from '../model'
import { sample } from '../stage'
import { From, lacking, side } from './Board'
import { Curve } from './Curve'
import { midIn } from './deal'
import { called, type Desk, type View } from './engine'
import { amount, clock, date, day, dollars, gain, quote, share } from './format'
import { Icon, toned } from './Icon'
import { lackOf, returnOf, triesOf, type Closed } from './ledger'
import type { Pal } from './mail'
import { assetOf, type Asset } from './market'
import { ProfileLinks } from './ProfileLinks'
import type { Trader } from './rivals'
import { partsOf, situationOf, type Spot } from './situation'
import { curveOf, formOf } from './summary'
import './player.css'
import { tr } from '../lang'

// Ten sam kolor ma kafelek tej osoby w skrzynce z wiadomościami.
const tones = ['#d0ff63', '#d3c8ff', '#ffa1d6', '#a8dcff']
const toneOf = ({ id, nick }: Pal) => tones[(id ?? [...nick].length) % tones.length]
// Komu margin call jest bliżej niż tyle procent ceny, ten ma go na czerwono.
const CLOSE = 3

const rowOf = ({ rows, outside }: View, { id, nick }: Pal) => {
  const same = (row: { id?: number; nick: string }) => (id && row.id ? row.id === id : row.nick === nick),
    place = rows.findIndex(same)
  return { place, row: rows[place] ?? outside.find(same) }
}

// Z czego składa się rachunek. To samo mówią liczby i lista pozycji, więc czytnik ekranu ten pasek pomija.
function Bar({ trader, spots }: { trader: Trader; spots: Spot[] }) {
  const { free, parts } = partsOf(trader, spots)
  return (
    <div className="player-bar" aria-hidden="true">
      {parts.map(({ id, asset, pnl, size }) => (
        <i key={id} className={toned(pnl)} style={{ flexGrow: size }} title={assetOf(asset).name}>
          <Icon asset={assetOf(asset)} />
        </i>
      ))}
      {free > 0 && (
        <i className="free" style={{ flexGrow: free }}>
          <span>{tr('wolne')}</span>
        </i>
      )}
    </div>
  )
}

// Wiersz z pozycją: po kliknięciu jej instrument wchodzi na wykres.
function Line({
  asset,
  note,
  pnl,
  stake,
  pick,
  children,
}: {
  asset: Asset
  note: string
  pnl: number
  stake: number
  pick: (id: string) => void
  children?: ReactNode
}) {
  return (
    <li>
      <button type="button" title={tr`Pokaż wykres: ${asset.name}`} onClick={() => pick(asset.id)}>
        <Icon asset={asset} />
        <span>
          <b>{asset.name}</b>
          <small>{note}</small>
        </span>
        <span className={toned(pnl)}>
          <b>{gain(pnl, 2)}</b>
          <small>{percent((pnl / stake) * 100)}</small>
        </span>
      </button>
      {children}
    </li>
  )
}
const Open = ({ spot, pick }: { spot: Spot; pick: (id: string) => void }) => {
  const { p, asset, price, pnl, level, shared, far } = spot
  return (
    <Line {...{ asset, pnl, pick }} stake={p.stake} note={tr`${side(p)}, wkład ${dollars(p.stake)}`}>
      <i
        className="player-fuel"
        style={{ '--left': Math.max(0, Math.min(1, 1 + pnl / p.stake)) } as CSSProperties}
      />
      <p>
        {price
          ? tr`Wejście ${quote(p.entry, asset)}, teraz ${quote(price, asset)}.`
          : tr`Wejście ${quote(p.entry, asset)}, czekam na kurs.`}{' '}
        {far !== undefined
          ? shared
            ? tr`Do margin call całego rachunku brakuje ${share(far)}.`
            : tr`Do margin call brakuje ${share(far)}.`
          : level <= 0 && tr('Bez dźwigni margin call nie grozi.')}{' '}
        {tr`Otwarta ${day(p.at).replace(' ', '\u00a0')}, ${clock(p.at)}.`}
      </p>
    </Line>
  )
}
const Shut = ({ trade, pick }: { trade: Closed; pick: (id: string) => void }) => (
  <Line
    asset={assetOf(trade.asset)}
    note={
      `${side(trade)}, ${dollars(trade.stake)}, ${day(trade.end)}, ${clock(trade.end)}` +
      (called(trade) ? ', margin call' : '')
    }
    {...{ pnl: trade.pnl, stake: trade.stake, pick }}
  />
)

const SHORT = 6
function Inside({
  trader,
  view,
  self,
  pick,
}: {
  trader: Trader
  view: View
  self: boolean
  pick: (id: string) => void
}) {
  const [all, setAll] = useState(false)
  const s = situationOf(trader, midIn(view)),
    { spots, nearest, leverage, long } = s,
    // Zysk otwartych pozycji, za który gracz może już otwierać następne.
    paper = s.free - Math.max(0, trader.cash)
  // Z karty przychodzą wyniki wszystkich zamknięć. Bez nich, po starej odpowiedzi serwera, nie ma z czego rysować.
  const path = trader.path?.map(([end, pnl]) => ({ end, pnl })) ?? trader.closed,
    done = trader.done ?? path.length,
    form = formOf(path),
    whole = done <= path.length,
    { curve, drop } = curveOf(path, trader, s.value, view.now)
  const closed = all ? trader.closed : trader.closed.slice(0, SHORT)
  return (
    <div className="player-body">
      <div>
        <section aria-labelledby="player-now">
          <h3 id="player-now">{tr('Sytuacja na rachunku')}</h3>
          <Bar {...{ trader, spots }} />
          <dl>
            <div>
              <dt>{tr('Wolne środki')}</dt>
              <dd>{dollars(s.free)}</dd>
              <dd>
                {paper >= 1
                  ? tr`w tym ${dollars(paper)} zysku na papierze`
                  : s.value > 0
                    ? tr`${share((s.free / s.value) * 100, 0)} rachunku`
                    : tr('pusty rachunek')}
              </dd>
            </div>
            <div>
              <dt>{tr('Wkłady w pozycjach')}</dt>
              <dd>{dollars(s.staked)}</dd>
              {trader.cash < 0 && <dd>{tr`z zysku na papierze ${dollars(-trader.cash)}`}</dd>}
            </div>
            <div>
              <dt>{tr('Kwota w grze')}</dt>
              <dd>{dollars(s.gross)}</dd>
              {!!spots.length && leverage !== undefined && (
                <dd>{tr`×${amount(leverage, 1)} wartości rachunku`}</dd>
              )}
            </div>
            <div>
              <dt>{tr('Kierunek')}</dt>
              <dd>
                {long === undefined
                  ? tr('brak')
                  : long >= 0.5
                    ? tr`${share(long * 100, 0)} long`
                    : tr`${share((1 - long) * 100, 0)} short`}
              </dd>
              {long !== undefined && <dd>{tr('kwoty w grze')}</dd>}
            </div>
          </dl>
          {nearest && (
            <p className="player-call" data-hot={nearest.far! < CLOSE || undefined}>
              <PhoneCall />
              {nearest.shared
                ? tr`Najbliżej margin call całego rachunku: ${nearest.asset.name}, brakuje ${share(nearest.far!)}.`
                : tr`Najbliżej margin call: ${nearest.asset.name}, brakuje ${share(nearest.far!)}.`}
            </p>
          )}
        </section>
        <section aria-labelledby="player-open">
          <h3 id="player-open">
            {tr('Otwarte pozycje')} <small>{spots.length}</small>
            {spots.length > 1 && <b className={toned(s.pnl)}>{gain(s.pnl, 2)}</b>}
          </h3>
          {spots.length ? (
            <ul className="player-list">
              {spots.map((spot) => (
                <Open key={spot.p.id} {...{ spot, pick }} />
              ))}
            </ul>
          ) : (
            <p className="player-none">{tr('Teraz nic nie jest otwarte.')}</p>
          )}
        </section>
      </div>
      <div>
        <section aria-labelledby="player-form">
          <h3 id="player-form">{tr('Wyniki w tej rundzie')}</h3>
          {form.count ? (
            <>
              {whole && <Curve curve={curve} />}
              <dl>
                <div>
                  <dt>{tr('Skuteczność')}</dt>
                  <dd>{share(form.rate!, 0)}</dd>
                  <dd>{tr`${trader.wins ?? form.wins} z ${done} na plusie`}</dd>
                </div>
                <div>
                  <dt>{tr('Największy spadek')}</dt>
                  <dd>{whole ? share(drop, 1) : tr('brak')}</dd>
                  {whole && <dd>{tr('od szczytu rachunku')}</dd>}
                </div>
                <div>
                  <dt>{tr('Średni zysk')}</dt>
                  <dd className="plus">{form.win === undefined ? tr('brak') : gain(form.win)}</dd>
                </div>
                <div>
                  <dt>{tr('Średnia strata')}</dt>
                  <dd className="minus">{form.loss === undefined ? tr('brak') : gain(form.loss)}</dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="player-none">{tr('Nie ma jeszcze zamkniętych pozycji.')}</p>
          )}
        </section>
        {closed.length > 0 && (
          <section aria-labelledby="player-closed">
            <h3 id="player-closed">
              {tr('Zamknięte pozycje')} <small>{done}</small>
            </h3>
            <ul className="player-list">
              {closed.map((trade) => (
                <Shut key={trade.id} {...{ trade, pick }} />
              ))}
            </ul>
            {trader.closed.length > SHORT && (
              <button type="button" className="player-more" onClick={() => setAll(!all)}>
                {all ? tr('Zwiń listę') : tr`Pokaż ostatnie ${trader.closed.length}`}
              </button>
            )}
          </section>
        )}
        <p className="player-note">
          {sample
            ? tr('Rywale są wymyśleni, a ich ruchy liczy program.')
            : self
              ? tr('Tak widzą Cię inni. Twoich stop lossów, take profitów i zleceń tu nie ma.')
              : tr(
                  'Pozycje odświeżają się co pół minuty, a kursy na bieżąco. Cudzych stop lossów, take profitów i zleceń nie pokazujemy.',
                )}
        </p>
      </div>
    </div>
  )
}

// Podgląd innego gracza: w jakiej jest sytuacji, co ma otwarte i jak mu idzie w tej rundzie.
export function PlayerCard({
  desk,
  view,
  who,
  pick,
  close,
}: {
  desk: Desk
  view: View
  who: Pal
  pick: (id: string) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const { place, row } = rowOf(view, who),
    trader = desk.trader({ ...who, id: who.id ?? row?.id }),
    id = who.id ?? row?.id,
    platform = row?.platform ?? trader?.platform ?? who.platform,
    out = trader?.out ?? row?.out,
    tries = trader ? triesOf(trader) : (row?.tries ?? 1),
    // Po wczytaniu pozycji wynik idzie za bieżącymi kursami, tak samo jak lista pod spodem.
    value = trader ? situationOf(trader, midIn(view)).value : row?.value,
    lack = place < 0 && row?.entry && lackOf(view.round.id, row.entry)
  return (
    <dialog
      ref={dialog}
      className="desk-card player"
      aria-labelledby="desk-card"
      style={{ '--tone': toneOf({ ...who, id }), '--letters': [...who.nick].length } as CSSProperties}
      onClose={close}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
    >
      <button
        type="button"
        className="player-x"
        aria-label={tr('Zamknij')}
        onClick={() => dialog.current?.close()}
      >
        <X />
      </button>
      <div>
        <header>
          <div>
            {platform && (
              <p className="desk-card-from">
                <From platform={platform} /> {tr`Konto ${platform}`}
                <ProfileLinks key={id} id={id} />
              </p>
            )}
            <h2 id="desk-card">{who.nick}</h2>
            <p>
              {out
                ? tr`Rachunek wyzerowany ${date(out)} o ${clock(out)}.`
                : place >= 0
                  ? tr`${place + 1}. miejsce w rankingu`
                  : lack
                    ? tr`Do rankingu brakuje: ${lacking(lack)}.`
                    : tr('Poza rankingiem')}
              {tries > 1 && tr`, ${tries}. podejście`}
            </p>
          </div>
          {value !== undefined && (
            <p className="player-score">
              <b>{percent(trader ? returnOf(value, tries) : row!.result)}</b>
              <span>{tr`${dollars(value)} na rachunku`}</span>
            </p>
          )}
        </header>
        {trader ? (
          <Inside
            {...{ trader, view }}
            self={!!row?.self}
            pick={(asset) => {
              dialog.current?.close()
              pick(asset)
            }}
          />
        ) : (
          <p className="player-wait" role="status">
            {trader === null
              ? tr('Ta osoba nie gra w tej rundzie, więc nie ma czego pokazać.')
              : tr('Wczytuję pozycje i wyniki.')}
          </p>
        )}
      </div>
    </dialog>
  )
}

const FEW = 3
// To samo w kilku wierszach, w okienku po kliknięciu nicka na czacie.
export function Peek({ desk, view, who }: { desk: Desk; view: View; who: Pal }) {
  const trader = desk.trader(who)
  if (!trader)
    return (
      <p className="player-peek">
        {trader === null ? tr('Nie gra w tej rundzie.') : tr('Wczytuję pozycje.')}
      </p>
    )
  const { spots, value, free } = situationOf(trader, midIn(view)),
    result = returnOf(value, triesOf(trader))
  return (
    <section className="player-peek" aria-label={tr('Pozycje i sytuacja')}>
      <p>
        <b className={toned(result)}>{percent(result)}</b> {tr`${dollars(value)} na rachunku`}
      </p>
      <Bar {...{ trader, spots }} />
      {spots.length ? (
        <ul>
          {spots.slice(0, FEW).map(({ p, asset, pnl }) => (
            <li key={p.id}>
              <Icon asset={asset} />
              <span>
                {asset.name} <small>{side(p)}</small>
              </span>
              <b className={toned(pnl)}>{percent((pnl / p.stake) * 100)}</b>
            </li>
          ))}
        </ul>
      ) : (
        <small>{tr('Teraz nic nie jest otwarte.')}</small>
      )}
      <small>
        {spots.length > FEW && tr`I jeszcze ${spots.length - FEW}. `}
        {tr`Wolne środki: ${dollars(free)}`}
      </small>
    </section>
  )
}
