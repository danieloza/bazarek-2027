import { useEffect, useMemo, useState, type PointerEvent } from 'react'
import type { View } from './engine'
import { history } from './feed'
import { amount, dollars, share } from './format'
import { Icon, toned } from './Icon'
import { assetOf, type Candle } from './market'
import { LEAST_BARS, riskOf, type Measured, type Risk } from './risk'
import { sectorName, sectorOf } from './sectors'
import { dateOf } from './company'
import { tr } from '../lang'

const DAY = 864e5
// Dzienne świece otwartych pozycji. Pytania idą po tę samą historię co wykres, bez kwot i bez rachunku.
const kept = new Map<string, { at: number; bars: Promise<Candle[]> }>()
function barsOf(id: string) {
  const now = Date.now(),
    old = kept.get(id)
  if (old && now - old.at < 36e5) return old.bars
  const bars = history(assetOf(id), 86400, now - 400 * DAY)
  kept.set(id, { at: now, bars })
  bars.catch(() => kept.delete(id))
  return bars
}
type Past = Map<string, Candle[] | undefined>
function usePast(ids: string[]) {
  const key = ids.join(' '),
    [past, setPast] = useState<Past>(new Map())
  useEffect(() => {
    let here = true
    for (const id of key.split(' ').filter(Boolean))
      barsOf(id).then(
        (bars) => here && setPast((old) => new Map(old).set(id, bars)),
        () => here && setPast((old) => new Map(old).set(id, undefined)),
      )
    return () => void (here = false)
  }, [key])
  return { past, ready: ids.every((id) => past.has(id)) }
}

const pc = (v: number, digits = 0) => share(v * 100, digits)
const dayOf = (t: number) => dateOf(new Date(t).toISOString().slice(0, 10))

// Rachunek przy obecnym składzie, dzień po dniu. Pod palcem albo kursorem widać konkretny dzień.
function Curve({ measured: { path, drop } }: { measured: Measured }) {
  const [at, setAt] = useState<number>()
  const top = Math.max(...path.map(({ v }) => v)),
    low = Math.min(...path.map(({ v }) => v)),
    from = path[0].t,
    span = path[path.length - 1].t - from,
    x = (t: number) => ((t - from) / span) * 100,
    y = (v: number) => (top === low ? 50 : 4 + ((top - v) / (top - low)) * 92),
    line = path.map(({ t, v }, i) => `${i ? 'L' : 'M'}${x(t).toFixed(2)} ${y(v).toFixed(2)}`).join(''),
    now = path[at ?? path.length - 1]
  const seek = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect(),
      t = from + ((e.clientX - box.left) / box.width) * span
    setAt(path.reduce((best, point, i) => (Math.abs(point.t - t) < Math.abs(path[best].t - t) ? i : best), 0))
  }
  return (
    <figure className="probe-curve">
      <figcaption className="probe-read">
        <b>{dayOf(now.t)}</b>
        <span>
          {tr('Rachunek od początku okresu')} <b>{pc(now.v - 1, 1)}</b>
        </span>
      </figcaption>
      <div onPointerMove={seek} onPointerDown={seek} onPointerLeave={() => setAt(undefined)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="start" d={`M0 ${y(1)}H100`} />
          <path className="area" d={`${line}L${x(path[path.length - 1].t)} 100L0 100Z`} />
          <path className="line" d={line} />
        </svg>
        {drop.v < 0 &&
          [drop.from, drop.to].map((t) => {
            const point = path.find((p) => p.t === t)!
            return <i key={t} className="edge" style={{ left: x(t) + '%', top: y(point.v) + '%' }} />
          })}
        {at !== undefined && <i className="seek" style={{ left: x(now.t) + '%', top: y(now.v) + '%' }} />}
      </div>
      <p>
        <span>{dayOf(from)}</span>
        <span>{dayOf(path[path.length - 1].t)}</span>
      </p>
    </figure>
  )
}

function talkOf({ gross, leverage, rows, measured }: Risk) {
  const [first] = rows,
    name = assetOf(first.id).name,
    list = [
      leverage > 0
        ? tr`W grze jest ${dollars(gross)}, czyli ${amount(leverage, 1)} razy tyle, ile masz na rachunku.`
        : tr`W grze jest ${dollars(gross)}.`,
    ]
  const risky = [...rows].sort((a, b) => (b.risk ?? 0) - (a.risk ?? 0))[0]
  if (rows.length === 1) list.push(tr`Wszystko stoi na jednym instrumencie: ${name}.`)
  else if (risky.risk !== undefined && risky.id !== first.id)
    list.push(
      tr`Najwięcej waży ${name} (${pc(first.share)} kwoty), ale najmocniej rusza rachunkiem ${assetOf(risky.id).name} (${pc(risky.risk)} ryzyka).`,
    )
  else if (first.risk !== undefined)
    list.push(tr`Najwięcej waży ${name}: ${pc(first.share)} kwoty w grze i ${pc(first.risk)} ryzyka.`)
  else list.push(tr`Najwięcej waży ${name}: ${pc(first.share)} kwoty w grze.`)
  if (measured) {
    const { drop, daily } = measured
    list.push(
      drop.wiped
        ? tr`Przy takim składzie i dźwigni rachunek spadłby do zera ${dayOf(drop.to)}.`
        : drop.v < 0
          ? tr`Przy takim składzie rachunek spadłby w tym okresie najwięcej o ${pc(-drop.v, 1)}: od ${dayOf(drop.from)} do ${dayOf(drop.to)}.`
          : tr`Przy takim składzie rachunek ani razu by w tym okresie nie spadł poniżej wcześniejszego szczytu.`,
      tr`Zwykły dzień zmieniałby go o około ${pc(daily, 1)}.`,
    )
  }
  return list
}

export function Portfolio({
  view: { account, value, quotes, now },
  leave,
}: {
  view: Pick<View, 'account' | 'value' | 'quotes' | 'now'>
  leave: (from: Element) => void
}) {
  const ids = [...new Set(account.open.map(({ asset }) => asset))].sort(),
    { past, ready } = usePast(ids),
    held = account.open.map(({ asset, long, stake, lever, entry }) => ({
      id: asset,
      sector: sectorOf(assetOf(asset)),
      value: ((long ? 1 : -1) * stake * lever * (quotes.get(asset)?.price ?? entry)) / entry,
    })),
    // Kursy zmieniają się co chwilę, a rok historii wystarczy przeliczyć, gdy kwoty ruszą się naprawdę.
    key = JSON.stringify([Math.round(value), held.map(({ id, value }) => [id, Math.round(value)])]),
    risk = useMemo(
      () => riskOf(value, held, past, now),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [key, past, Math.floor(now / DAY)],
    )
  if (!risk.rows.length)
    return (
      <div className="probe-wait">
        <p>
          {tr(
            'Nie masz teraz otwartych pozycji. Otwórz coś w grze, a zobaczysz tu, ile stawiasz na jedną kartę, na jakie branże i jak mocno waha się całość.',
          )}
        </p>
        <button type="button" onClick={(e) => leave(e.currentTarget)}>
          {tr('Wróć do gry')}
        </button>
      </div>
    )
  const { rows, sectors, measured, leverage, net, effective, top3 } = risk,
    skipped = rows.filter(({ gap }) => gap),
    most = Math.max(...rows.map(({ share, risk = 0 }) => Math.max(share, Math.abs(risk))))
  return (
    <div className="probe mine">
      <section className="probe-brief" aria-labelledby="probe-brief">
        <h2 id="probe-brief">{tr('Twój portfel')}</h2>
        <ul>
          {talkOf(risk).map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
        <small>{tr('Liczy to Twoja przeglądarka. Pozycje nigdzie nie wychodzą.')}</small>
      </section>
      <section className="desk-pane probe-path" aria-labelledby="probe-path">
        <header>
          <h2 id="probe-path">{tr('Ten sam portfel w przeszłości')}</h2>
        </header>
        <div className="probe-body">
          <dl className="desk-tiles">
            <div>
              <dt>{tr('Zmienność w skali roku')}</dt>
              <dd>{measured ? pc(measured.vol, 1) : tr('brak')}</dd>
            </div>
            <div>
              <dt>{tr('Największe obsunięcie')}</dt>
              <dd className={measured && toned(measured.drop.v)}>
                {measured ? pc(measured.drop.v, 1) : tr('brak')}
              </dd>
            </div>
            <div>
              <dt>{tr('Najgorszy dzień')}</dt>
              <dd className={measured && toned(measured.worst.v)}>
                {measured ? pc(measured.worst.v, 1) : tr('brak')}
              </dd>
              {measured && <dd>{dayOf(measured.worst.t)}</dd>}
            </div>
          </dl>
          {measured ? (
            <Curve measured={measured} />
          ) : (
            <p className="probe-none" role="status">
              {!ready
                ? tr('Pobieram historię kursów Twoich pozycji.')
                : value <= 0
                  ? tr('Rachunek jest pusty, więc nie ma czego przeliczyć na jego ruchy.')
                  : tr(
                      'Te instrumenty nie mają dość wspólnej historii, żeby uczciwie policzyć zmienność i obsunięcie.',
                    )}
            </p>
          )}
        </div>
      </section>
      <section className="desk-pane probe-held" aria-labelledby="probe-held">
        <header>
          <h2 id="probe-held">{tr('Co naprawdę rusza rachunkiem')}</h2>
        </header>
        <div className="probe-body">
          <table className="probe-sheet">
            <thead>
              <tr>
                <th scope="col">{tr('Instrument')}</th>
                <th scope="col">
                  <i className="probe-key sales" /> {tr('Kwota')}
                </th>
                <th scope="col">
                  <i className="probe-key gain" /> {tr('Ryzyko')}
                </th>
                <th scope="col">{tr('Zmienność')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, value, share: size, risk, vol, gap }) => (
                <tr key={id} data-row={id}>
                  <th scope="row">
                    <Icon asset={assetOf(id)} />
                    <span>
                      {assetOf(id).name}
                      <small>{`${value > 0 ? tr('Long') : tr('Short')} ${dollars(Math.abs(value))}`}</small>
                    </span>
                    <span className="probe-pair" aria-hidden="true">
                      <i className="sales" style={{ width: (size / most) * 100 + '%' }} />
                      {risk !== undefined && (
                        <i
                          className={risk < 0 ? 'calm' : 'gain'}
                          style={{ width: (Math.abs(risk) / most) * 100 + '%' }}
                        />
                      )}
                    </span>
                  </th>
                  <td>{pc(size)}</td>
                  <td>
                    {risk === undefined ? (
                      <span className="probe-gap">{gap ? tr('brak') : '…'}</span>
                    ) : (
                      pc(risk)
                    )}
                  </td>
                  <td>
                    {vol === undefined ? (
                      <span className="probe-gap">{gap ? tr('brak') : '…'}</span>
                    ) : (
                      pc(vol)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.some(({ risk = 0 }) => risk < 0) && (
            <p>{tr('Ujemne ryzyko oznacza, że pozycja tłumi wahania pozostałych.')}</p>
          )}
        </div>
      </section>
      <section className="desk-pane probe-split" aria-labelledby="probe-split">
        <header>
          <h2 id="probe-split">{tr('Koncentracja i branże')}</h2>
        </header>
        <div className="probe-body">
          <dl className="desk-tiles">
            <div>
              <dt>{tr('Kwota w grze do rachunku')}</dt>
              <dd>{leverage ? '×' + amount(leverage, 1) : tr('brak')}</dd>
            </div>
            <div>
              <dt>{tr('Przewaga kierunku')}</dt>
              <dd>{dollars(Math.abs(net))}</dd>
              <dd>{net >= 0 ? tr('na wzrost') : tr('na spadek')}</dd>
            </div>
            <div>
              <dt>{tr('Trzy największe pozycje')}</dt>
              <dd>{pc(top3)}</dd>
            </div>
            <div>
              <dt>{tr('Efektywna liczba pozycji')}</dt>
              <dd>{amount(effective, 1)}</dd>
              <dd>{tr`z ${rows.length} otwartych`}</dd>
            </div>
          </dl>
          <ul className="probe-sectors">
            {sectors.map(({ key, share: size, value }) => (
              <li key={key}>
                <span>{sectorName(key)}</span>
                <small>{dollars(value)}</small>
                <b>{pc(size)}</b>
                <i className="probe-pair" aria-hidden="true">
                  <i className="sales" style={{ width: size * 100 + '%' }} />
                </i>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="desk-pane probe-rules" aria-labelledby="probe-rules">
        <header>
          <h2 id="probe-rules">{tr('Założenia i braki')}</h2>
        </header>
        <div className="probe-body">
          {ready && skipped.length > 0 && (
            <p className="probe-warn" role="note">
              {measured
                ? tr`Bez historii: ${skipped.map(({ id }) => assetOf(id).name).join(', ')}. Zmienność i obsunięcie obejmują ${pc(measured.covered)} kwoty w grze.`
                : tr`Bez historii: ${skipped.map(({ id }) => assetOf(id).name).join(', ')}.`}
            </p>
          )}
          <ul>
            {measured && (
              <li>
                {tr`Dane: dzienne ceny zamknięcia od ${dayOf(measured.from)} do ${dayOf(measured.to)}, z dni wspólnych dla wszystkich pozycji (${measured.count}).`}
              </li>
            )}
            <li>
              {tr(
                'Skład i dźwignia są przez cały okres takie jak teraz. Spread, koszt nocy, stop loss i margin call się tu nie liczą.',
              )}
            </li>
            <li>{tr('Zmiany kursów walut pomijamy, bo gra też liczy wynik w procentach wkładu.')}</li>
            <li>{tr`Instrument musi mieć co najmniej ${LEAST_BARS} dni historii. Krótsza nic nie mówi o ryzyku.`}</li>
            <li>
              {tr('Indeksy, krypto, surowce i waluty są osobnymi grupami, bo nie należą do jednej branży.')}
            </li>
            <li>
              {tr('Przeszłe wahania nie mówią, co będzie dalej. Rachunek i pieniądze w grze są wirtualne.')}
            </li>
          </ul>
        </div>
      </section>
    </div>
  )
}
