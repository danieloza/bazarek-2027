import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, ArrowRightToLine, Briefcase, FileText, X } from 'lucide-react'
import { countryName, Flag } from '../countries'
import { percent } from '../model'
import { AiMark } from './AiMark'
import { Change, Growth, Sources, Stale } from './Analysis'
import {
  companyOf,
  covers,
  dateOf,
  factText,
  momentOf,
  money,
  part,
  periodOf,
  rowNames,
  type Company,
  type Fact,
  type Pair,
  type Period,
} from './company'
import { barsOf, swingsOf } from './daily'
import type { View } from './engine'
import { amount, quote } from './format'
import { markets } from './hours'
import { Icon, toned } from './Icon'
import { Outside, useRoll } from './Lane'
import { assetOf, homeOf, type Asset, type Candle } from './market'
import { sectorName, sectorOf } from './sectors'
import './insight.css'
import { tr } from '../lang'

type Got<T> = T | 'wait' | 'off'
// Odpowiedź dla obecnego instrumentu. Po zmianie instrumentu dawna odpowiedź nie mignie ani na chwilę.
function useAnswer<T>(key: string, ask: (key: string) => Promise<T>) {
  const [answer, setAnswer] = useState<{ key: string; got: Got<T> }>()
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let here = true
    if (key)
      ask(key).then(
        (got) => here && setAnswer({ key, got }),
        () => here && setAnswer({ key, got: 'off' }),
      )
    return () => void (here = false)
  }, [key, tries])
  const again = () => {
    setAnswer(undefined)
    setTries(tries + 1)
  }
  return [answer?.key === key ? answer.got : 'wait', again] as const
}

// Trzy albo cztery najważniejsze liczby. Reszta jest w pełnym raporcie.
function Numbers({ company }: { company: Company }) {
  const { lines, margins, state, currency, yearly, bank } = company,
    fresh: Period = yearly ? 'year' : 'quarter',
    long: Period = yearly ? 'year' : 'ttm',
    margin = margins.oper?.[fresh].now ? margins.oper[fresh] : margins.net?.[fresh],
    cash = (v: number) => money(v, currency)
  const list: [string, string, Pair | null | undefined, boolean?][] = [
    ['revenue', rowNames.revenue(), lines.revenue?.[fresh]],
    ['net', rowNames.net(), lines.net?.[fresh]],
    ['margin', margins.oper?.[fresh].now ? tr('Marża operacyjna') : tr('Marża netto'), margin, true],
    bank
      ? ['equity', rowNames.equity(), state.equity]
      : [
          'fcf',
          yearly ? tr('Gotówka po inwestycjach') : tr('Gotówka po inwestycjach, rok'),
          lines.fcf?.[long],
        ],
  ]
  return (
    <dl className="insight-numbers">
      {list.map(([id, name, pair, rate]) => {
        if (!pair?.now) return null
        const { now, change } = pair
        return (
          <div key={id} data-row={id}>
            <dt>{name}</dt>
            <dd className={now.v < 0 ? 'minus' : undefined}>{rate ? part(now.v) : cash(now.v)}</dd>
            <dd className={change === null ? undefined : toned(change)}>
              <Change pair={pair} rate={rate} />
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
function Facts({ company, side, list }: { company: Company; side: 'up' | 'down'; list: Fact[] }) {
  if (!list.length) return null
  return (
    <section className={'insight-facts ' + side}>
      <h4>{side === 'up' ? tr('Na plus') : tr('Na minus')}</h4>
      <ul>
        {list.map((fact) => (
          <li key={fact.code}>
            {factText(fact, company)} <Sources of={company} refs={fact.refs} />
          </li>
        ))}
      </ul>
    </section>
  )
}
function Results({ company }: { company: Company }) {
  const { facts, yearly, lines, made, filings } = company,
    fresh: Period = yearly ? 'year' : 'quarter',
    last = lines.revenue?.[fresh].now ?? lines.net?.[fresh].now
  return (
    <>
      <Block i={1}>
        <h3>{tr('Ostatnie wyniki')}</h3>
        {last && <small>{tr`${periodOf(last, fresh)}, obok zmiana przez rok.`}</small>}
        <Numbers company={company} />
        <Stale company={company} />
      </Block>
      <Block i={2} css="insight-chart">
        <h3>{tr('Ile sprzedaje i ile z tego zostaje')}</h3>
        <Growth company={company} brief />
      </Block>
      <Block i={3}>
        {facts.up.length + facts.down.length > 0 ? (
          <>
            <Facts {...{ company }} side="up" list={facts.up} />
            <Facts {...{ company }} side="down" list={facts.down} />
          </>
        ) : (
          <p>{tr('Ostatnie raporty nie pokazują mocnego sygnału w żadną stronę.')}</p>
        )}
        <small className="insight-from">
          {tr`Raporty z SEC, sprawdzone ${momentOf(made)}:`}{' '}
          <Sources of={company} refs={Object.keys(filings).slice(0, 3)} dated />
        </small>
      </Block>
    </>
  )
}
// Zanim przyjdą raporty, widać, gdzie staną liczby i wykres, więc nic potem nie skacze.
const Shape = () => (
  <div className="insight-shape">
    <p role="status">
      <AiMark busy /> {tr('Czytam raporty z SEC.')}
    </p>
    <i />
    <i />
    <i className="tall" />
  </div>
)

// Rok kursu: miejsce między dołkiem a szczytem i cztery liczby.
function Year({ asset, price, now }: { asset: Asset; price?: number; now: number }) {
  const [bars, again] = useAnswer<Candle[]>(asset.id, barsOf),
    known = typeof bars === 'string' ? undefined : bars,
    last = price ?? known?.at(-1)?.c,
    // Kurs zmienia się co chwilę, a doba w historii wystarczy z dokładnością do godziny.
    hour = Math.floor(now / 36e5),
    swings = useMemo(
      () => (known && last ? swingsOf(known, last, hour * 36e5) : undefined),
      [known, last, hour],
    )
  const dayOf = (t: number) => dateOf(new Date(t).toISOString().slice(0, 10))
  if (bars === 'off')
    return (
      <p role="alert">
        {tr('Nie udało się pobrać historii kursu.')}{' '}
        <button type="button" className="insight-again" onClick={again}>
          {tr('Spróbuj ponownie')}
        </button>
      </p>
    )
  if (!known) return <p role="status">{tr('Liczę wahania kursu.')}</p>
  if (!swings) return <p>{tr('Notowania są za krótkie, żeby uczciwie policzyć wahania.')}</p>
  const { low, high, place, month, year, day, drop, from } = swings,
    signed = (v: number) => <dd className={toned(v)}>{percent(v * 100)}</dd>
  return (
    <>
      <div
        className="insight-range"
        style={{ '--place': place } as CSSProperties}
        role="img"
        aria-label={tr`Od ${quote(low, asset)} do ${quote(high, asset)}, teraz ${quote(last!, asset)}`}
      >
        <i />
        <span>{quote(low, asset)}</span>
        <span>{quote(high, asset)}</span>
      </div>
      <dl className="insight-swings">
        {month !== undefined && (
          <div>
            <dt>{tr('Przez miesiąc')}</dt>
            {signed(month)}
          </div>
        )}
        {year !== undefined && (
          <div>
            <dt>{tr('Przez rok')}</dt>
            {signed(year)}
          </div>
        )}
        <div>
          <dt>{tr('Zwykły dzień')}</dt>
          <dd>±{amount(day * 100, 1)}%</dd>
        </div>
        <div>
          <dt>{tr('Największy spadek')}</dt>
          <dd className={toned(drop.v)}>{percent(drop.v * 100)}</dd>
        </div>
      </dl>
      <small>
        {drop.v < 0
          ? tr`Spadek od ${dayOf(drop.from)} do ${dayOf(drop.to)}. Liczone z dziennych cen od ${dayOf(from)}.`
          : tr`Liczone z dziennych cen od ${dayOf(from)}.`}
      </small>
    </>
  )
}

// Kolejne części wchodzą jedna po drugiej.
const Block = ({ i, css = '', children }: { i: number; css?: string; children: ReactNode }) => (
  <section className={('insight-block ' + css).trim()} style={{ '--i': i } as CSSProperties}>
    {children}
  </section>
)
// Spółki z kilku krajów na początek, gdy obecny instrument nie ma raportów.
const samples = ['NVDA', 'AAPL', 'TSLA', 'TM', 'ASML', 'SPOT'].map(assetOf)
// Dlaczego nie ma tu raportów.
function lackOf({ name, group, market, fund }: Asset) {
  if (fund) return tr`${name} to fundusz, który kupuje cały koszyk, a nie spółka, więc nie ma raportów.`
  if (group === 'Krypto') return tr`${name} to kryptowaluta, a nie spółka, więc nie składa raportów.`
  if (group === 'Indeksy')
    return tr`${name} to indeks, czyli koszyk wielu spółek, więc nie ma własnych raportów.`
  if (group === 'Surowce') return tr`${name} to surowiec, a nie spółka, więc nie ma raportów.`
  if (group === 'Waluty') return tr`${name} to para walut, więc nie ma raportów.`
  if (market === 'usa')
    return tr`${name} nie ma w amerykańskiej komisji SEC liczb, z których da się zrobić analizę.`
  return market === 'gpw'
    ? tr`${name} składa raporty w Polsce, a nie w amerykańskiej komisji SEC, z której korzysta analiza.`
    : tr`${name} składa raporty w swoim kraju, a nie w amerykańskiej komisji SEC, z której korzysta analiza.`
}

// Kafelek „Analiza AI” na miejscu czatu. Pokazuje instrument z wykresu i zmienia się razem z nim.
export function Insight({
  open,
  narrow,
  behind,
  close,
  asset: chosen,
  view,
  pick,
  full,
}: {
  open: boolean
  narrow: boolean
  // Czy pod kafelkiem czeka otwarty czat.
  behind: boolean
  close: () => void
  asset: Asset
  view: Pick<View, 'quotes' | 'now'>
  pick: (id: string) => void
  // Pełny raport albo ryzyko portfela na całej stronie.
  full: (tab: 'company' | 'mine', from: Element) => void
}) {
  const box = useRef<HTMLElement>(null)
  // Schowany kafelek o nic nie pyta i pamięta ostatni instrument, żeby nie zmieniał się w trakcie zamykania.
  const [shown, setShown] = useState<Asset | undefined>(open ? chosen : undefined)
  if (open && shown !== chosen) setShown(chosen)
  const asset = open ? chosen : shown
  const rolling = useRoll(open, () => box.current!.focus({ preventScroll: true }))
  const reported = !!asset && covers(asset.id)
  const [company, again] = useAnswer(reported ? asset.id : '', companyOf)
  const leave = () => {
    close()
    document.querySelector<HTMLElement>('.desk-ai')?.focus({ preventScroll: true })
  }
  // Spółka wybrana w samym kafelku ma dokąd wrócić: do instrumentu, z którego gracz do niej przeszedł.
  const [way, setWay] = useState<{ from: string; to: string }>()
  useEffect(() => {
    if (!open) setWay(undefined)
  }, [open])
  const from = way && way.to === asset?.id ? assetOf(way.from) : undefined
  const back = () => {
    if (!from) return leave()
    setWay(undefined)
    pick(from.id)
  }
  const home = asset && homeOf(asset),
    facts = asset && [
      home && countryName(home),
      asset.group === 'Akcje' ? sectorName(sectorOf(asset)) : tr(asset.group),
      asset.group === 'Akcje' && markets[asset.market!].name,
    ]
  return (
    <aside
      ref={box}
      id="desk-insight"
      className={'desk-lane insight' + (rolling ? ' rolling' : '')}
      data-open={open || undefined}
      aria-label={tr('Analiza AI')}
      inert={!open}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || narrow) return
        e.stopPropagation()
        leave()
      }}
    >
      {open && narrow && <Outside {...{ box, close }} goal="insight" />}
      <header>
        <button
          type="button"
          className="insight-back"
          title={
            from
              ? tr`Wróć do: ${from.name}`
              : behind
                ? tr('Wróć do czatu')
                : tr('Wróć do poprzedniego widoku')
          }
          onClick={back}
        >
          <ArrowLeft /> {tr('Wstecz')}
        </button>
        <h2>
          <AiMark /> {tr('Analiza AI')}
        </h2>
        <button
          type="button"
          aria-label={tr('Zamknij: Analiza AI')}
          title={tr('Schowaj analizę')}
          onClick={leave}
        >
          {narrow ? <X /> : <ArrowRightToLine />}
        </button>
      </header>
      {asset && (
        // Po zmianie instrumentu kafelek zaczyna się od góry.
        <div className="insight-body" key={asset.id}>
          <div className="insight-name">
            <Icon asset={asset} />
            <div>
              <h3>{asset.name}</h3>
              <p>
                {home && <Flag code={home} />}
                <span>{facts!.filter(Boolean).join(', ')}</span>
              </p>
            </div>
          </div>
          {!reported ? (
            <Block i={1}>
              <p>{lackOf(asset)}</p>
              <h3>{tr('Spółki z raportami')}</h3>
              <div className="insight-samples">
                {samples.map((one) => (
                  <button
                    type="button"
                    key={one.id}
                    onClick={() => {
                      setWay({ from: asset.id, to: one.id })
                      pick(one.id)
                    }}
                  >
                    <Icon asset={one} flag /> <span>{one.name}</span>
                  </button>
                ))}
              </div>
            </Block>
          ) : company === 'wait' ? (
            <Shape />
          ) : company === 'off' ? (
            <Block i={1}>
              <p role="alert">
                {tr('Nie udało się pobrać raportów. SEC albo nasz serwer teraz nie odpowiada.')}{' '}
                <button type="button" className="insight-again" onClick={again}>
                  {tr('Spróbuj ponownie')}
                </button>
              </p>
            </Block>
          ) : (
            <Results company={company} />
          )}
          <Block i={4}>
            <h3>{tr('Rok kursu')}</h3>
            <Year asset={asset} price={view.quotes.get(asset.id)?.price} now={view.now} />
          </Block>
          <small className="insight-note">
            {tr(
              'Wszystkie liczby wylicza program, a nie model językowy. To symulacja do nauki, a nie porada inwestycyjna.',
            )}
          </small>
        </div>
      )}
      <footer>
        <button type="button" onClick={(e) => full('company', e.currentTarget)}>
          <FileText /> {reported ? tr('Pełny raport') : tr('Raporty spółek')}
        </button>
        <button type="button" onClick={(e) => full('mine', e.currentTarget)}>
          <Briefcase /> {tr('Mój portfel')}
        </button>
      </footer>
    </aside>
  )
}
