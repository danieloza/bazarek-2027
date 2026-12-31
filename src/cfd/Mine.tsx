import { useState, type CSSProperties } from 'react'
import { reasons, side, Tabs } from './Board'
import { midIn, part, whole, type Acts, type Scene } from './deal'
import { orderName, type Queued } from './engine'
import { clock, day, dollars, gain, quote, share } from './format'
import { lagOf } from './hours'
import { Icon, toned } from './Icon'
import { LEAST, burnOf, levelFor, profit, shareAt, type Position } from './ledger'
import { assetOf } from './market'
import { Item, Menu } from './Pop'
import { percent } from '../model'
import { Step } from './Step'
import { tr } from '../lang'

const lists = { sl: [-0.25, -0.5, -0.75], tp: [0.5, 1, 2] }
const trails = [0.1, 0.25, 0.5]
// Zamyka część pozycji po bieżącym kursie. Reszta gra dalej na tych samych warunkach.
function Slice({ desk, p, pnl, frozen }: { desk: Acts; p: Position; pnl: number; frozen: boolean }) {
  const { name } = assetOf(p.asset)
  return (
    <Menu
      name={tr`Część pozycji, ${name}`}
      className="desk-guard"
      icon="½"
      pop="guard"
      disabled={frozen || p.stake < 2 * LEAST}
    >
      {(close) => (
        <>
          <h3>{tr('Zamknij część')}</h3>
          {[0.25, 0.5, 0.75].map((n) => (
            <Item
              key={n}
              text={tr`${n * 100}% pozycji`}
              note={gain(pnl * n, 2)}
              disabled={p.stake * Math.min(n, 1 - n) < LEAST}
              run={() => {
                desk.close(p.id, n)
                close()
              }}
            />
          ))}
          <p>{tr('Reszta gra dalej z tą samą ceną wejścia i dźwignią.')}</p>
        </>
      )}
    </Menu>
  )
}
// Stop loss albo take profit otwartej pozycji. Krok to 5% wkładu.
function Guard({
  desk,
  p,
  kind,
  now,
  off,
}: {
  desk: Acts
  p: Position
  kind: 'sl' | 'tp'
  now?: number
  // Zanim silnik sprawdzi, co cena zrobiła z pozycją podczas przerwy, poziomów nie da się ruszyć.
  off: boolean
}) {
  const value = p[kind],
    asset = assetOf(p.asset),
    name = kind === 'sl' ? tr('Stop loss') : tr('Take profit'),
    least = kind === 'sl' ? -0.95 : Math.max(0.05, (now ?? 0) + 0.01),
    most = kind === 'sl' ? Math.min(3, (now ?? 0) - 0.01) : 20
  const put = (n?: number) => desk.guard(p.id, { [kind]: n })
  const step = (way: number) => Math.round((value! + way * 0.05) * 20) / 20
  return (
    <Menu
      name={`${name}, ${asset.name}`}
      className="desk-guard"
      pressed={value !== undefined}
      icon={kind.toUpperCase()}
      text={value !== undefined && <b>{part(value)}</b>}
      pop="guard"
      disabled={off}
    >
      {(close) => (
        <>
          <h3>{name}</h3>
          {value !== undefined && (
            <>
              <Step
                name={name}
                text={part(value)}
                less={step(-1) >= least ? () => put(step(-1)) : undefined}
                more={step(1) <= most ? () => put(step(1)) : undefined}
              />
              <p>
                {tr`Pozycja zamknie się przy ${quote(levelFor(p, value), asset)}, z wynikiem ${gain(value * p.stake, (value * p.stake) % 1 ? 2 : 0)}.`}
                {kind === 'sl' &&
                  p.trail &&
                  tr` Poziom idzie za ceną w odstępie ${part(p.trail).slice(1)} wkładu.`}
              </p>
            </>
          )}
          <div className="desk-pick">
            {lists[kind].map((n) => (
              <button
                type="button"
                key={n}
                aria-pressed={n === value && !(kind === 'sl' && p.trail)}
                disabled={n < least || n > most}
                onClick={() => put(n)}
              >
                {part(n)}
              </button>
            ))}
          </div>
          {kind === 'sl' && (
            <>
              <h3>{tr('Kroczący, odstęp od najlepszego wyniku')}</h3>
              <div className="desk-pick" role="group" aria-label={tr('Kroczący stop loss')}>
                {trails.map((n) => (
                  <button
                    type="button"
                    key={n}
                    aria-pressed={n === p.trail}
                    disabled={now === undefined || now - n < -0.95}
                    onClick={() => desk.guard(p.id, { trail: n })}
                  >
                    {part(n).slice(1)}
                  </button>
                ))}
              </div>
            </>
          )}
          {value !== undefined && (
            <Item
              text={kind === 'sl' ? tr('Usuń stop loss') : tr('Usuń take profit')}
              run={() => {
                put(undefined)
                close()
              }}
            />
          )}
        </>
      )}
    </Menu>
  )
}

export type Shelf = 'open' | 'orders' | 'closed'
export function Mine({
  desk,
  view,
  pick,
  tab,
  setTab,
  stamp = (t) => `${day(t)}, ${clock(t)}`,
}: {
  desk: Acts
  view: Scene
  pick: (id: string) => void
  tab: Shelf
  setTab: (tab: Shelf) => void
  // Podpis chwili zamknięcia. W treningu data jest zasłonięta.
  stamp?: (t: number) => string
}) {
  const { open, closed, orders } = view.account
  const [all, setAll] = useState(false)
  // Bez kursu pozycja liczy się po cenie otwarcia, tak samo jak na całym rachunku.
  const now = (p: Position) => {
    const { price } = view.quotes.get(p.asset)!
    return price ? profit(p, price) : 0
  }
  const row = (p: Position) => {
    const asset = assetOf(p.asset),
      { price, open: trading, feed } = view.quotes.get(p.asset)!,
      pnl = now(p),
      { level: burn, shared } = burnOf(view.account, p, midIn(view)),
      off = view.waiting.has(p.asset),
      lost = off || feed !== 'on',
      leaving = closing.has(p.id),
      frozen = lost || !trading || leaving
    return (
      <li key={p.id} className={frozen ? 'frozen' : undefined}>
        <button type="button" className="desk-what" onClick={() => pick(p.asset)}>
          <Icon asset={asset} />
          <span>
            <b>{asset.name}</b>
            <small>{tr`${side(p)}, wkład ${dollars(p.stake)}`}</small>
          </span>
        </button>
        <p className={toned(pnl)}>
          <b>{gain(pnl, 2)}</b>
          <small>{percent((pnl / p.stake) * 100)}</small>
        </p>
        <button type="button" className="desk-shut" disabled={frozen} onClick={() => desk.close(p.id)}>
          {leaving ? tr('Zamykam') : tr('Zamknij')}
        </button>
        <i
          className="desk-fuel"
          style={{ '--left': Math.max(0, Math.min(1, 1 + pnl / p.stake)) } as CSSProperties}
        />
        <small className="desk-far">
          <span>
            {closing.get(p.id) !== undefined
              ? tr('Serwer zamknie pozycję po pierwszym kursie po kliknięciu.')
              : !trading
                ? tr('Rynek zamknięty, więc pozycja czeka na otwarcie.')
                : lost
                  ? tr('Czekam na kurs z giełdy.')
                  : burn > 0 && price
                    ? tr`Wejście ${quote(p.entry, asset)}. Do margin call${shared ? tr(' całego rachunku') : ''} brakuje ${share(Math.abs(burn / price - 1) * 100)}.`
                    : tr`Wejście ${quote(p.entry, asset)}. Bez dźwigni margin call Ci nie grozi.`}
            {!!p.paid && tr` Noce: ${gain(-p.paid * p.stake, 2)}.`}
          </span>
          <Slice {...{ desk, p, pnl, frozen }} />
          <Guard {...{ desk, p, off }} kind="sl" now={price && shareAt(p, price)} />
          <Guard {...{ desk, p, off }} kind="tp" now={price && shareAt(p, price)} />
        </small>
      </li>
    )
  }
  // Nowe pozycje i zlecenia, których serwer jeszcze nie wykonał.
  const queued = ({ n, step, due, ...own }: Queued) => {
    if (step.kind !== 'open' && step.kind !== 'place') return null
    const { order } = step,
      asset = assetOf(own.asset)
    return (
      <li key={n} className="queued" aria-busy="true">
        <button type="button" className="desk-what" onClick={() => pick(own.asset)}>
          <Icon asset={asset} />
          <span>
            <b>{asset.name}</b>
            <small>{tr`${side(order)}, wkład ${dollars(order.stake)}`}</small>
          </span>
        </button>
        <p>
          <b>{due === undefined ? tr('Wysyłam') : tr('Czeka na kurs')}</b>
          <small>
            {due === undefined
              ? tr('do serwera gry')
              : lagOf(asset)
                ? tr`z ${clock(due)} albo następny`
                : tr('do najbliższej transakcji')}
          </small>
        </p>
      </li>
    )
  }
  const line = view.line ?? [],
    opening = line.filter(({ step }) => step.kind === 'open'),
    placing = line.filter(({ step }) => step.kind === 'place'),
    closing = new Map(line.flatMap(({ step, due }) => (step.kind === 'close' ? [[step.id, due]] : [])))
  const count = (word: string, n: number) => word + (n ? ` (${n})` : '')
  const total = <P extends Position>(list: P[], pnl: (p: P) => number) =>
    list.length > 0 && {
      pnl: list.reduce((sum, p) => sum + pnl(p), 0),
      stake: list.reduce((sum, p) => sum + p.stake, 0),
    }
  const sum = tab === 'open' ? total(open, now) : tab === 'closed' && total(closed, (p) => p.pnl)
  return (
    <section className="desk-mine desk-pane" aria-labelledby="desk-mine" tabIndex={-1}>
      <header>
        <h2 id="desk-mine">{tr('Twoje pozycje')}</h2>
        {sum && (
          <p className="desk-sum">
            <span>{tr('Razem')}</span> <b className={toned(sum.pnl)}>{gain(sum.pnl, 2)}</b>{' '}
            <small>{percent((sum.pnl / sum.stake) * 100)}</small>
          </p>
        )}
        <Tabs
          label={tr('Które pozycje')}
          list={[
            ['open', count(tr('Otwarte'), open.length)],
            ['orders', count(tr('Zlecenia'), orders.length)],
            ['closed', count(tr('Historia'), closed.length)],
          ]}
          value={tab}
          pick={setTab}
        />
      </header>
      <div className="desk-scroll">
        {tab === 'open' ? (
          open.length + opening.length ? (
            <ul>
              {opening.map(queued)}
              {open.map(row)}
            </ul>
          ) : (
            <p className="desk-empty">
              {view.account.out
                ? tr('Rachunek jest pusty, więc nie otworzysz już nic w tej rundzie.')
                : tr('Puste pole. Wybierz instrument, kierunek i wkład, a pozycja pojawi się tutaj.')}
            </p>
          )
        ) : tab === 'orders' ? (
          orders.length + placing.length ? (
            <ul>
              {placing.map(queued)}
              {orders.map((order) => {
                const asset = assetOf(order.asset),
                  { price } = view.quotes.get(order.asset)!
                return (
                  <li key={order.id}>
                    <button type="button" className="desk-what" onClick={() => pick(order.asset)}>
                      <Icon asset={asset} />
                      <span>
                        <b>{asset.name}</b>
                        <small>
                          {orderName(order)}, {whole(order.stake)} ×{order.lever}
                        </small>
                      </span>
                    </button>
                    <p>
                      <b>{quote(order.price, asset)}</b>
                      <small>
                        {price
                          ? tr`brakuje ${share(Math.abs(order.price / price - 1) * 100)}`
                          : tr('czeka na kurs')}
                      </small>
                    </p>
                    <button
                      type="button"
                      className="desk-shut"
                      aria-label={tr`Anuluj zlecenie ${orderName(order)}, ${asset.name}`}
                      onClick={() => desk.cancel(order.id)}
                    >
                      {tr('Anuluj')}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="desk-empty">
              {tr(
                'Zlecenie stop albo limit czeka tu, aż cena dojdzie tam, gdzie chcesz. Złożysz je z wykresu przyciskiem „Stop/limit”.',
              )}
            </p>
          )
        ) : closed.length ? (
          <ul>
            {closed.slice(0, all ? undefined : 40).map((p) => {
              const asset = assetOf(p.asset)
              return (
                <li key={p.id}>
                  <button type="button" className="desk-what" onClick={() => pick(p.asset)}>
                    <Icon asset={asset} />
                    <span>
                      <b>{asset.name}</b>
                      <small>
                        {side(p)},{' '}
                        {view.account.round === 'trening' && p.why === 'round'
                          ? tr('koniec treningu')
                          : reasons[p.why]}
                      </small>
                    </span>
                  </button>
                  <p className={toned(p.pnl)}>
                    <b>{gain(p.pnl, 2)}</b>
                    <small>{stamp(p.end)}</small>
                  </p>
                </li>
              )
            })}
            {!all && closed.length > 40 && (
              <li>
                <button type="button" className="desk-link" onClick={() => setAll(true)}>
                  {tr('Pokaż wszystkie')}
                </button>
              </li>
            )}
          </ul>
        ) : (
          <p className="desk-empty">{tr('Tu trafią pozycje, które zamkniesz.')}</p>
        )}
      </div>
    </section>
  )
}
