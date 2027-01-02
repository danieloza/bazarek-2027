import type { ReactNode } from 'react'
import { ChevronsUp, TrendingDown, TrendingUp } from 'lucide-react'
import { atPart, entryOf, kindOf, nudge, part, whole, type Deal } from './deal'
import { amount, dollars, lever as times, quote, share } from './format'
import { handy, LEAST, LEVERS, leversOf, nightOf } from './ledger'
import { LeverField, useLever } from './Lever'
import { StakeField, useStake } from './Stake'
import { Step } from './Step'
import { tr } from '../lang'

const stops = [undefined, -0.25, -0.5, -0.75]
const takes = [undefined, 0.5, 1, 2]
// Wartość ustawiona na wykresie zajmuje miejsce najbliższej z listy.
const around = (list: (number | undefined)[], value?: number) => {
  if (value === undefined || list.includes(value)) return list
  const near = list.reduce((a, b) =>
    a === undefined || (b !== undefined && Math.abs(b - value) < Math.abs(a - value)) ? b : a,
  )
  return list.map((item) => (item === near ? value : item))
}

function Pick<T extends number | undefined>({
  title,
  list,
  value,
  text,
  pick,
  row,
  most,
  field,
  children,
}: {
  title: string
  list: T[]
  value: T
  text: (item: T) => string
  pick: (item: T) => void
  // Podpis w jednej linii z przyciskami.
  row?: boolean
  // Najwyższa pozycja z listy, którą można wybrać.
  most?: T
  // Pole do wpisania wartości spoza listy.
  field?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className={'desk-field' + (row ? ' row' : '')} role="group" aria-label={title}>
      <span>
        {title}
        {most !== undefined && <small>{tr`do ${text(most)}, bo spread jest tu szeroki`}</small>}
        {field}
      </span>
      <div className="desk-pick">
        {list.map((item) => (
          <button
            type="button"
            key={text(item)}
            aria-pressed={item === value}
            disabled={most !== undefined && item! > most}
            onClick={() => pick(item)}
          >
            {text(item)}
          </button>
        ))}
        {children}
      </div>
    </div>
  )
}

// Zlecenie: kierunek, wkład, dźwignia, cena i automatyczne zamknięcie. Wszystko da się wyklikać, a wkład i dźwignię też
// wpisać.
export function Ticket({ deal, extra }: { deal: Deal; extra?: ReactNode }) {
  const { asset, price, live, closed, asleep, later, cash, own, draft, change, aim, target, open, place } =
    deal
  const { long, lever } = draft,
    levers = leversOf(asset)
  const money = useStake(deal),
    { stake } = money,
    typed = useLever(deal),
    wrong = money.wrong || typed.wrong
  const entry = entryOf(deal),
    { level: burn, shared } = (entry && deal.burnAt(entry)) || { level: 0, shared: false }
  const poor = cash < LEAST,
    // Wkład jest większy niż pieniądze poza pozycjami, więc część to zysk, którego jeszcze nie ma w kieszeni.
    bold = !poor && !wrong && live && aim === null && stake > own
  // Jednym zdaniem: czym gracz obraca, kiedy straci wkład i ile kosztuje samo wejście.
  const risk = () => {
    if (poor) return tr('Nie masz wolnych środków. Zamknij pozycję albo poczekaj, aż otwarte zarobią.')
    if (wrong) return wrong
    if (!price || !entry) return tr('Czekam na kurs z giełdy.')
    if (aim !== null)
      return tr`Zlecenie czeka, aż cena dojdzie do ${quote(aim, asset)}. ${burn > 0 ? tr`Potem margin call przy ${quote(burn, asset)}.` : tr('Bez dźwigni margin call Ci nie grozi.')}`
    if (!live) return closed + (asleep ? tr(' Teraz możesz złożyć zlecenie po własnej cenie.') : '')
    const cost = stake * lever * asset.spread
    const night = stake * lever * nightOf(asset)
    if (bold) {
      const what = shared ? tr('cały rachunek') : tr('tę pozycję, a gdy zysk zniknie, cały rachunek')
      return tr`Grasz zyskiem, którego jeszcze nie masz w kieszeni. ${
        burn > 0
          ? tr`Przy ${quote(burn, asset)}, czyli po ruchu o ${share(Math.abs(burn / price - 1) * 100)}, margin call zamknie ${what}.`
          : tr('Gdy zniknie, margin call zamknie cały rachunek.')
      }`
    }
    const fee = tr`${later && later + ' '}Wejście kosztuje ${dollars(cost, cost < 10 ? 2 : 0)} spreadu, a każda noc ${dollars(night, night < 10 ? 2 : 0)}.${draft.trail ? tr(' Stop loss idzie za ceną.') : ''}`
    return long && lever === 1
      ? tr`Bez dźwigni wkład przepada dopiero przy cenie zero. ${fee}`
      : tr`Obracasz kwotą ${dollars(stake * lever)}. Margin call przy ${quote(burn, asset)}, czyli po ruchu o ${share(Math.abs(burn / price - 1) * 100)}. ${fee}`
  }
  return (
    <form
      className={'desk-ticket' + (long ? '' : ' short')}
      aria-label={tr('Nowa pozycja')}
      onSubmit={(e) => {
        e.preventDefault()
        if (wrong) return
        money.settle()
        typed.settle()
        if (aim === null) open(long)
        else place()
      }}
    >
      {/* W układzie poziomym zlecenie dzieli się na dwie kolumny. */}
      <div className="desk-half">
        <div className="desk-way" role="group" aria-label={tr('Kierunek')}>
          <button type="button" aria-pressed={!long} onClick={() => change({ long: false })}>
            <TrendingDown />
            {tr('Sprzedaj')}
            <small>{tr('short, na spadek')}</small>
          </button>
          <button type="button" aria-pressed={long} onClick={() => change({ long: true })}>
            <TrendingUp />
            {tr('Kup')}
            <small>{tr('long, na wzrost')}</small>
          </button>
        </div>
        <fieldset disabled={poor} aria-label={tr('Wkład')}>
          <label className="desk-field row">
            <span>{tr('Wkład')}</span>
            <StakeField money={money} note="desk-risk" />
          </label>
          <div className="desk-chips">
            {handy(cash).map((n) => (
              <button
                type="button"
                key={n}
                aria-pressed={!money.wrong && n === stake}
                onClick={() => money.pick(n)}
              >
                {amount(n)}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={!money.wrong && stake === cash}
              onClick={() => money.pick(cash)}
            >
              {tr('Wszystko')}
            </button>
          </div>
        </fieldset>
        <Pick
          title={tr('Dźwignia')}
          list={LEVERS}
          value={lever}
          most={levers.length < LEVERS.length ? levers[levers.length - 1] : undefined}
          text={times}
          pick={typed.pick}
          field={<LeverField value={typed} note="desk-risk" />}
        />
      </div>
      <div className="desk-half">
        <Pick
          row
          title={tr('Stop loss')}
          list={around(stops, draft.sl)}
          value={draft.sl}
          text={part}
          pick={(sl) => change({ sl })}
        >
          <button
            type="button"
            className="desk-trail"
            aria-label={tr('Kroczący stop loss')}
            title={tr('Kroczący stop loss: idzie za ceną i nigdy się nie cofa')}
            aria-pressed={!!draft.trail}
            disabled={draft.sl === undefined || draft.sl >= 0}
            onClick={() => change({ trail: draft.trail ? undefined : -draft.sl! })}
          >
            <ChevronsUp />
          </button>
        </Pick>
        <Pick
          row
          title={tr('Take profit')}
          list={around(takes, draft.tp)}
          value={draft.tp}
          text={part}
          pick={(tp) => change({ tp })}
        />
        <div className="desk-field row" role="group" aria-label={tr('Cena wejścia')}>
          <span>{tr('Cena')}</span>
          {aim === null ? (
            <div className="desk-pick">
              <button type="button" aria-pressed>
                {tr('Bieżąca')}
              </button>
              <button
                type="button"
                aria-pressed={false}
                disabled={!price}
                onClick={() => target(nudge(asset, price! * (long ? 0.998 : 1.002), 0))}
              >
                {tr('Własna (stop/limit)')}
              </button>
            </div>
          ) : (
            <div className="desk-pick">
              <Step
                name={tr('Cena zlecenia')}
                text={amount(aim, asset.digits)}
                less={() => target(nudge(asset, aim, -1))}
                more={() => target(nudge(asset, aim, 1))}
              />
              <button type="button" aria-pressed={false} onClick={() => target(null)}>
                {tr('Bieżąca')}
              </button>
            </div>
          )}
        </div>
        <p className={'desk-risk' + (bold ? ' bold' : '')} id="desk-risk">
          {risk()}
        </p>
        <div className="desk-go">
          <button className="desk-open" disabled={poor || !!wrong || !price || (aim === null && !live)}>
            {aim === null || !price
              ? `${long ? tr('Kup') : tr('Sprzedaj')} ${times(lever)}${wrong ? '' : tr` za ${whole(stake)}`}`
              : tr`Złóż: ${kindOf(asset, long, aim, price).toLowerCase()} ${times(lever)}`}
          </button>
          {extra}
        </div>
      </div>
    </form>
  )
}
