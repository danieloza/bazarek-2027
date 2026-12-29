import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { percent } from '../model'
import { side } from './Board'
import type { Desk, View } from './engine'
import { clock, day, dollars, gain, monthName, share } from './format'
import { Icon, toned } from './Icon'
import { summaryOf, type Point } from './summary'
import { START } from './ledger'
import { assetOf } from './market'
import { resultImage } from './resultCard'
import './journal.css'
import { tr } from '../lang'

const [W, H] = [320, 120]
// Stan rachunku po każdym zamknięciu. Linia przerywana to pieniądze na start.
function Curve({ curve }: { curve: Point[] }) {
  const values = curve.map(({ value }) => value),
    high = Math.max(START, ...values),
    low = Math.min(START, ...values),
    gap = Math.max(high - low, START * 0.004)
  // Kolejne zamknięcia stoją w równych odstępach. Według czasu seria szybkich ruchów zlałaby się w jedną kreskę.
  const x = (i: number) => (i / Math.max(1, curve.length - 1)) * W,
    y = (value: number) => 6 + (1 - (value - low) / gap) * (H - 12)
  const line = curve.map(({ value }, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(value).toFixed(1)}`).join('')
  return (
    <figure className="desk-curve">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <path className="area" d={`${line}V${H}H0Z`} />
        <path className="start" d={`M0 ${y(START)}H${W}`} />
        <path className="line" d={line} />
      </svg>
      <figcaption>
        <span>{tr`najwyżej ${dollars(high)}`}</span>
        <span>{tr`najniżej ${dollars(low)}`}</span>
      </figcaption>
    </figure>
  )
}
const lasting = (ms: number) => {
  const minutes = Math.round(ms / 60_000)
  if (minutes < 60) return `${minutes} min`
  if (minutes < 2880) return tr`${Math.round(minutes / 60)} godz.`
  return tr`${Math.round(minutes / 1440)} dni`
}

const SHORT = 6
// Dziennik rundy: krzywa rachunku, liczby, wynik na każdym instrumencie i notatki do pozycji.
export function Journal({ desk, view, nick }: { desk: Desk; view: View; nick: string }) {
  const { account, value, now, round, marks, notes } = view
  // Sam upływ czasu niczego tu nie zmienia, więc wystarczy liczyć po zmianie rachunku albo wyniku.
  const s = useMemo(() => summaryOf(account, value, now), [account, value])
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState('')
  const [failed, setFailed] = useState(false)
  const beaten = marks.filter((mark) => view.result > mark.result)
  const save = async (tall: boolean) => {
    setBusy(tall ? 'tall' : 'square')
    setFailed(false)
    try {
      const file = await resultImage(
        {
          ...{ nick, summary: s, value, result: view.result, month: monthName(round.from) },
          year: round.id.slice(0, 4),
          beaten: beaten.map(({ short }) => short),
        },
        tall,
      )
      const share = { files: [file] }
      // Na telefonie otwiera się systemowe udostępnianie, a na komputerze plik trafia do pobranych.
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.(share))
        await navigator.share(share).catch(() => {})
      else {
        const url = URL.createObjectURL(file),
          link = Object.assign(document.createElement('a'), { href: url, download: file.name })
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      }
    } catch {
      setFailed(true)
    }
    setBusy('')
  }
  const most = Math.max(1, ...s.assets.map(({ pnl }) => Math.abs(pnl)))
  return (
    <div className="desk-journal">
      <p className={'desk-journal-now ' + (toned(view.result) ?? '')}>
        <b>{percent(view.result)}</b>
        <span>{tr`${monthName(round.from)}, ${dollars(value, 2)} na rachunku`}{s.tries > 1 && tr`, ${s.tries}. podejście`}
        </span>
      </p>
      <Curve curve={s.curve} />
      {s.count ? (
        <dl className="desk-tiles">
          <div>
            <dt>{tr('Skuteczność')}</dt>
            <dd>{share(s.rate!, 0)}</dd>
            <dd>{tr`${s.wins} z ${s.count} na plusie`}</dd>
          </div>
          <div>
            <dt>{tr('Największy spadek')}</dt>
            <dd>{share(s.drop, 1)}</dd>
            <dd>{tr('od szczytu rachunku')}</dd>
          </div>
          <div>
            <dt>{tr('Średni zysk')}</dt>
            <dd className="plus">{s.win === undefined ? tr('brak') : gain(s.win)}</dd>
            {s.best && s.best.pnl > 0 && <dd>{tr`najlepsza ${gain(s.best.pnl)}`}</dd>}
          </div>
          <div>
            <dt>{tr('Średnia strata')}</dt>
            <dd className="minus">{s.loss === undefined ? tr('brak') : gain(s.loss)}</dd>
            {s.worst && s.worst.pnl <= 0 && <dd>{tr`najgorsza ${gain(s.worst.pnl)}`}</dd>}
          </div>
        </dl>
      ) : (
        <p className="desk-empty">{tr('Zamknij pierwszą pozycję, a pokażę Ci skuteczność, średnie i koszty.')}</p>
      )}
      <dl className="desk-costs">
        <div>
          <dt>{tr('Koszt spreadów')}</dt>
          <dd>{dollars(s.spread, 2)}</dd>
        </div>
        <div>
          <dt>{tr('Koszt nocy')}</dt>
          <dd>{dollars(s.nights, 2)}</dd>
        </div>
        {s.held !== undefined && (
          <div>
            <dt>{tr('Pozycja trwa średnio')}</dt>
            <dd>{lasting(s.held)}</dd>
          </div>
        )}
      </dl>
      {s.assets.length > 0 && (
        <>
          <h3>{tr('Na czym zarabiasz')}</h3>
          <ul className="desk-shares">
            {s.assets.map(({ asset: id, count, wins, pnl }) => (
              <li key={id}>
                <Icon asset={assetOf(id)} />
                <span>
                  <b>{assetOf(id).name}</b>
                  <small>{tr`${wins} z ${count} na plusie`}</small>
                </span>
                <b className={toned(pnl)}>{gain(pnl, 2)}</b>
                <span className={'desk-bar ' + (toned(pnl) ?? '')}>
                  <span style={{ width: `${(Math.abs(pnl) / most) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
          <h3>{tr('Notatki do pozycji')}</h3>
          <ul className="desk-notes">
            {account.closed.slice(0, all ? undefined : SHORT).map((p) => (
              <li key={p.id}>
                <label>
                  <span>
                    {assetOf(p.asset).name}, {side(p).toLowerCase()} <b className={toned(p.pnl)}>{gain(p.pnl, 2)}</b>
                    <small>
                      {day(p.end)}, {clock(p.end)}
                    </small>
                  </span>
                  <input
                    maxLength={140}
                    placeholder={tr('Dlaczego tak zagrałem?')}
                    defaultValue={notes[p.id] ?? ''}
                    onBlur={(e) => desk.note(p.id, e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                </label>
              </li>
            ))}
          </ul>
          {account.closed.length > SHORT && (
            <button type="button" className="desk-link" onClick={() => setAll(!all)}>
              {all ? tr('Zwiń listę') : tr`Pokaż wszystkie (${account.closed.length})`}
            </button>
          )}
          <p className="desk-note">{tr('Notatki widzisz tylko Ty. Są w tej przeglądarce i znikają z końcem rundy.')}</p>
        </>
      )}
      <h3>{tr('Karta wyniku')}</h3>
      <div className="desk-save">
        <button type="button" className="main" disabled={!!busy} onClick={() => void save(false)}>
          <Download /> {busy === 'square' ? tr('Rysuję') : tr('Do posta')}
        </button>
        <button type="button" className="main" disabled={!!busy} onClick={() => void save(true)}>
          <Download /> {busy === 'tall' ? tr('Rysuję') : tr('Na relację')}
        </button>
      </div>
      {failed && <p role="alert">{tr('Nie udało się narysować karty. Spróbuj jeszcze raz.')}</p>}
    </div>
  )
}
