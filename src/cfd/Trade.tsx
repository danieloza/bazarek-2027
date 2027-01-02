import { ChartNoAxesGantt, History } from 'lucide-react'
import type { CSSProperties } from 'react'
import { entryOf, kindOf, part, whole, type Deal } from './deal'
import { amount, lever as times, quote } from './format'
import { entryFor, LEAST, stakeDown, stakeUp } from './ledger'
import { LeverField, useLever } from './Lever'
import { StakeField, useStake } from './Stake'
import { Step } from './Step'
import { tr } from '../lang'

// Kupno i sprzedaż prosto z wykresu, jednym kliknięciem. Wkład, dźwignia, stop loss i take profit
// są wspólne ze zleceniem obok.
export function Trade({
  deal,
  peek,
  aimed,
  small,
  replay,
}: {
  deal: Deal
  // Kierunek, nad którym stoi kursor.
  peek: (long: boolean | null) => void
  // Cena, od której zaczyna się zlecenie stawiane na wykresie.
  aimed: () => number | undefined
  // Same ceny kupna i sprzedaży, gdy wykresów jest kilka.
  small?: boolean
  replay?: (from: Element) => void
}) {
  const { asset, price, live, closed, cash, draft, change, aim, target, open } = deal
  const money = useStake(deal),
    { stake } = money,
    lever = useLever(deal),
    { up, down } = lever,
    wrong = money.wrong || lever.wrong
  const poor = cash < LEAST
  const button = (long: boolean) => {
    const word = long ? tr('Kup') : tr('Sprzedaj'),
      entry = price && entryFor({ asset: asset.id, long }, price),
      text = entry ? amount(entry, asset.digits) : '…'
    return (
      <button
        type="button"
        className={long ? 'up' : 'down'}
        disabled={poor || !!wrong || !live || !entry}
        title={closed || wrong || undefined}
        aria-label={
          entry && !wrong
            ? tr`${word} ${quote(entry, asset)}: ${long ? 'long' : 'short'} ${times(draft.lever)} za ${whole(stake)}`
            : word
        }
        onPointerEnter={() => peek(long)}
        onClick={() => {
          money.settle()
          lever.settle()
          open(long)
        }}
      >
        <small>{word}</small>
        <b style={{ '--n': text.length } as CSSProperties}>{text}</b>
      </button>
    )
  }
  const guard = (key: 'sl' | 'tp', name: string, short: string, usual: number) => (
    <button
      type="button"
      aria-label={name + (draft[key] === undefined ? '' : ' ' + part(draft[key]))}
      title={
        draft[key] === undefined
          ? tr`Dodaj ${name.toLowerCase()} do nowej pozycji`
          : tr`${name} ${part(draft[key])}. Linię na wykresie możesz przeciągnąć.`
      }
      aria-pressed={draft[key] !== undefined}
      onClick={() => change({ [key]: draft[key] === undefined ? usual : undefined })}
    >
      {short} {draft[key] !== undefined && <b>{part(draft[key])}</b>}
    </button>
  )
  return (
    <div
      className={'desk-quick' + (small ? ' small' : '')}
      role="group"
      aria-label={tr('Kup albo sprzedaj na wykresie')}
      onPointerLeave={() => peek(null)}
    >
      {button(false)}
      {!small && (
        <div>
          <Step
            name={tr('Wkład')}
            less={stake > LEAST ? () => money.pick(stakeDown(stake)) : undefined}
            more={stake < cash ? () => money.pick(stakeUp(stake, cash)) : undefined}
          >
            <StakeField money={money} note="desk-quick-note" />
          </Step>
          <Step
            name={tr('Dźwignia')}
            less={down ? () => lever.pick(down) : undefined}
            more={up ? () => lever.pick(up) : undefined}
          >
            <LeverField value={lever} note="desk-quick-note" />
          </Step>
        </div>
      )}
      {button(true)}
      {!small && (
        <div className="desk-guards">
          {guard('sl', tr('Stop loss'), 'SL', -0.5)}
          {guard('tp', tr('Take profit'), 'TP', 1)}
          <button
            type="button"
            aria-label={tr('Złóż zlecenie stop/limit z wykresu z SL i TP')}
            title={tr('Złóż zlecenie stop/limit z wykresu z SL i TP')}
            aria-pressed={aim !== null}
            disabled={poor || !price}
            onClick={() => target(aim === null ? (aimed() ?? null) : null)}
          >
            <ChartNoAxesGantt /> {tr('Stop/limit')}
          </button>
        </div>
      )}
      {!small && deal.asleep && replay && (
        <button type="button" className="desk-replay" onClick={(e) => replay(e.currentTarget)}>
          <History /> {tr('Rynek śpi. Zagraj na historii kursu')}
        </button>
      )}
      {!small && wrong && <p id="desk-quick-note">{wrong}</p>}
    </div>
  )
}

// Karta zlecenia stawianego na wykresie. Cenę, stop loss i take profit ustawia się, przeciągając linie.
export function Aim({ deal }: { deal: Deal }) {
  const { asset, price, cash, draft, change, aim, target, place } = deal
  if (aim === null || !price) return null
  const { long } = draft,
    stake = Math.min(draft.stake, cash),
    name = kindOf(asset, long, aim, price)
  return (
    <div className="desk-aim" role="group" aria-label={tr('Zlecenie z wykresu')}>
      <div className="desk-tabs" role="group" aria-label={tr('Kierunek zlecenia')}>
        <button type="button" aria-pressed={!long} onClick={() => change({ long: false })}>
          {tr('Sprzedaj')}
        </button>
        <button type="button" aria-pressed={long} onClick={() => change({ long: true })}>
          {tr('Kup')}
        </button>
      </div>
      <p>
        <b>{tr`${name} po ${quote(entryOf(deal)!, asset)}`}</b>
        <small>{tr`${whole(stake)} ${times(draft.lever)}, przeciągnij linie na wykresie`}</small>
      </p>
      <button type="button" className={long ? 'up' : 'down'} disabled={cash < LEAST} onClick={place}>
        {tr('Złóż zlecenie')}
      </button>
      <button type="button" onClick={() => target(null)}>
        {tr('Anuluj')}
      </button>
    </div>
  )
}
