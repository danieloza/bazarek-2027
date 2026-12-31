import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, ExternalLink, Sparkles } from 'lucide-react'
import { Tabs } from './Board'
import {
  change,
  companyOf,
  covered,
  covers,
  dateOf,
  factText,
  gapsOf,
  growthText,
  marginText,
  momentOf,
  money,
  noteOf,
  part,
  periodOf,
  points,
  reportsOf,
  rowNames,
  rulesOf,
  scaleOf,
  shortDate,
  summaryOf,
  yearOf,
  type Case,
  type Company,
  type Fact,
  type Line,
  type Margin,
  type Pair,
  type Period,
  type Scenarios,
  type State,
} from './company'
import type { View } from './engine'
import { amount } from './format'
import { Icon } from './Icon'
import { inkOn, readLook } from './look'
import { assetOf } from './market'
import { Portfolio } from './Portfolio'
import './journal.css'
import './analysis.css'
import { language, tr, words } from '../lang'

// Raporty, z których pochodzą liczby. Kilka, gdy liczba powstała z odejmowania.
export function Sources({ of, refs, dated = false }: { of: Company; refs: string[]; dated?: boolean }) {
  return (
    <span className="probe-refs">
      {reportsOf(of, refs).map(({ form, filed, url }) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer"
          title={tr`Raport ${form} złożony ${dateOf(filed)}`}
          aria-label={tr`Źródło: raport ${form} złożony ${dateOf(filed)}`}
        >
          {form}
          {dated && ', ' + shortDate(filed)}
        </a>
      ))}
    </span>
  )
}

// Wykres: lata z raportów, ostatnie 12 miesięcy i dwa założenia. Pełna kolumna to raport, a kreskowana to
// przeliczenie. Zysk stoi w kolumnie przychodów, bo jest ich częścią.
type Column = {
  id: string
  label: string
  title: string
  revenue: number
  profit: number | null
  guess?: 'down' | 'up'
  refs: string[]
}
const profitName = (kind: 'oper' | 'net') => (kind === 'oper' ? tr('Zysk operacyjny') : tr('Zysk netto'))
function columnsOf({ past, lines, scenarios }: Company) {
  const kind: Margin & Line =
    scenarios.none === undefined
      ? scenarios.kind
      : past.length && past.every(({ oper }) => oper)
        ? 'oper'
        : 'net'
  const list: Column[] = past.flatMap(({ end, revenue, [kind]: profit }) =>
    revenue
      ? {
          ...{ id: end, label: yearOf(end), title: periodOf({ end }, 'year') },
          ...{ revenue: revenue.v, profit: profit?.v ?? null },
          refs: [...new Set([...revenue.refs, ...(profit?.refs ?? [])])],
        }
      : [],
  )
  const last = lines.revenue?.ttm.now,
    gain = lines[kind]?.ttm.now
  if (last && last.end !== past.at(-1)?.end)
    list.push({
      ...{ id: 'ttm', label: tr('12 mies.'), title: periodOf(last, 'ttm') },
      ...{ revenue: last.v, profit: gain?.v ?? null },
      refs: [...new Set([...last.refs, ...(gain?.refs ?? [])])],
    })
  if (scenarios.none === undefined)
    for (const guess of ['down', 'up'] as const) {
      const { revenue, profit, growth, margin } = scenarios[guess]
      list.push({
        ...{ id: guess, guess, revenue, profit },
        label: guess === 'up' ? tr('Lepiej') : tr('Gorzej'),
        title:
          guess === 'up'
            ? tr('Założenie: scenariusz optymistyczny')
            : tr('Założenie: scenariusz pesymistyczny'),
        refs: [...new Set([...growth.refs, ...margin.refs])],
      })
    }
  return { kind, list }
}
// Okrągłe wartości na osi, najwyżej cztery.
function ticksOf(top: number, low: number) {
  const rough = (top - low) / 4,
    size = 10 ** Math.floor(Math.log10(rough)),
    step = [1, 2, 2.5, 5, 10].find((n) => n * size >= rough)! * size,
    list = []
  for (let n = Math.ceil(low / step); n * step <= top; n++) list.push(n * step)
  return list
}
// brief: w kafelku obok wykresu jest mniej miejsca, więc są cztery ostatnie lata, a tabela zostaje w raporcie.
export function Growth({ company, brief = false }: { company: Company; brief?: boolean }) {
  const { kind, list: all } = useMemo(() => columnsOf(company), [company, language.view()]),
    list = brief ? all.slice(-4 - all.filter(({ guess }) => guess).length) : all,
    known = list.filter(({ guess }) => !guess),
    [picked, pick] = useState('')
  if (!known.length)
    return (
      <p className="probe-none">
        {tr('SEC nie ma w danych przychodów tej spółki, więc nie ma czego narysować.')}
      </p>
    )
  const now = list.find(({ id }) => id === picked) ?? known[known.length - 1],
    top = Math.max(...list.map(({ revenue, profit }) => Math.max(revenue, profit ?? 0))) * 1.06,
    low = Math.min(0, ...list.map(({ profit }) => profit ?? 0)) * 1.06,
    at = (v: number) => ((v - low) / (top - low)) * 100,
    ticks = ticksOf(top, low),
    // Strata bywa dużo większa od sprzedaży, jak u spółki z bitcoinami.
    scale = scaleOf(Math.max(top, -low), company.currency),
    guesses = list.length > known.length,
    losses = list.some(({ profit }) => (profit ?? 0) < 0),
    cash = (v: number) => money(v, company.currency)
  const spoken = ({ title, revenue, profit }: Column) =>
    `${title}. ${tr('Przychody')}: ${cash(revenue)}.` +
    (profit === null ? '' : ` ${profitName(kind)}: ${cash(profit)}.`)
  return (
    <figure className="probe-chart">
      <figcaption className="probe-read" aria-live="polite">
        <b>{now.title}</b>
        <span>
          <i className={'probe-key sales' + (now.guess ? ' guess' : '')} /> {tr('Przychody')}{' '}
          <b>{cash(now.revenue)}</b>
        </span>
        {now.profit !== null && (
          <span>
            <i className={'probe-key ' + (now.profit < 0 ? 'loss' : 'gain') + (now.guess ? ' guess' : '')} />{' '}
            {profitName(kind)} <b>{cash(now.profit)}</b>
          </span>
        )}
      </figcaption>
      <div className="probe-plot" style={{ '--zero': at(0) + '%' } as CSSProperties}>
        <div className="probe-axis" aria-hidden="true">
          <small>{scale.name}</small>
          {ticks.map((t) => (
            <i key={t} className={t ? undefined : 'zero'} style={{ bottom: at(t) + '%' }}>
              <span>{scale.text(t)}</span>
            </i>
          ))}
        </div>
        <ol aria-label={tr('Przychody i zysk')}>
          {list.map((column, i) => {
            const { id, label, revenue, profit, guess } = column
            return (
              <li
                key={id}
                className={guess && (guess === 'down' ? 'guess first' : 'guess')}
                style={{ '--n': i } as CSSProperties}
              >
                <button
                  type="button"
                  aria-label={spoken(column)}
                  aria-pressed={id === now.id}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && pick(id)}
                  onFocus={() => pick(id)}
                  onClick={() => pick(id)}
                >
                  <i className="sales" style={{ bottom: at(0) + '%', height: at(revenue) - at(0) + '%' }} />
                  {profit !== null && (
                    <i
                      className={profit < 0 ? 'loss' : 'gain'}
                      style={
                        profit < 0
                          ? { bottom: at(profit) + '%', height: at(0) - at(profit) + '%' }
                          : { bottom: at(0) + '%', height: at(profit) - at(0) + '%' }
                      }
                    />
                  )}
                  <span aria-hidden="true">{label}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>
      {/* Przychody i zysk podpisuje już wiersz nad wykresem. */}
      <div className="probe-legend">
        {losses && (
          <span>
            <i className="probe-key loss" /> {tr('Strata')}
          </span>
        )}
        {guesses && (
          <span>
            <i className="probe-key sales guess" /> {tr('Założenie na następne 12 miesięcy')}
          </span>
        )}
      </div>
      {!brief && (
        <details className="probe-more">
          <summary>{tr('Lata w tabeli')}</summary>
          <Sheet
            head={[tr('Okres'), tr('Przychody'), profitName(kind), tr('Źródło')]}
            rows={known.map(({ id, title, revenue, profit, refs }) => ({
              id,
              name: title,
              cells: [cash(revenue), profit === null ? <Gap key="gap" /> : cash(profit)],
              source: <Sources of={company} refs={refs} />,
            }))}
          />
        </details>
      )}
    </figure>
  )
}

// Tabela liczb: nazwa wiersza, liczby i raport.
const Gap = () => <span className="probe-gap">{tr('brak')}</span>
type Row = { id: string; name: string; hint?: string; cells: ReactNode[]; source: ReactNode }
function Sheet({ head, rows }: { head: string[]; rows: Row[] }) {
  return (
    <table className="probe-sheet">
      <thead>
        <tr>
          {head.map((text) => (
            <th key={text} scope="col">
              {text}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ id, name, hint, cells, source }) => (
          <tr key={id} data-row={id}>
            <th scope="row">
              {name}
              {hint && <small>{hint}</small>}
            </th>
            {cells.map((cell, i) => (
              <td key={i}>{cell}</td>
            ))}
            <td>{source}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
const hints: Partial<Record<Line | State, string>> = words({
  gross: 'przychody bez kosztu towaru',
  oper: 'po kosztach działania, przed podatkiem i odsetkami',
  net: 'po wszystkich kosztach',
  cfo: 'ile pieniędzy naprawdę wpłynęło',
  capex: 'sprzęt i budynki',
  fcf: 'gotówka po inwestycjach',
  netDebt: 'dług minus gotówka',
})
const marginNames: Record<Margin, string> = words({
  gross: 'Marża brutto',
  oper: 'Marża operacyjna',
  net: 'Marża netto',
})
const order: [Line, Margin?][] = [
  ['revenue'],
  ['gross', 'gross'],
  ['oper', 'oper'],
  ['net', 'net'],
  ['cfo'],
  ['capex'],
  ['fcf'],
]
// Zmiana w procentach, a gdy procent nic nie znaczy, słowami.
export function Change({ pair, rate = false }: { pair: Pair; rate?: boolean }) {
  const { now, before, change: by } = pair
  if (by !== null) return <>{rate ? points(by) : change(by)}</>
  if (!now || !before) return <Gap />
  return (
    <span className="probe-gap">
      {now.v >= 0 && before.v < 0
        ? tr('było ujemne')
        : now.v < 0 && before.v >= 0
          ? tr('spadło poniżej zera')
          : tr('oba ujemne')}
    </span>
  )
}
function Figures({ company }: { company: Company }) {
  const { lines, margins, state, currency, yearly, end } = company,
    [chosen, choose] = useState<Period>('quarter'),
    period = yearly ? 'year' : chosen,
    now = lines.revenue?.[period].now ?? lines.net?.[period].now,
    gaps = gapsOf(company)
  const row = (id: string, name: string, pair: Pair, rate: boolean, hint?: string): Row => ({
    ...{ id, name, hint },
    cells: [
      ...[pair.now, pair.before].map((fig, i) =>
        !fig ? <Gap key={i} /> : rate ? part(fig.v) : money(fig.v, currency),
      ),
      <Change key="change" {...{ pair, rate }} />,
    ],
    source: (
      <Sources of={company} refs={[...new Set([...(pair.now?.refs ?? []), ...(pair.before?.refs ?? [])])]} />
    ),
  })
  const head = (first: string) => [first, tr('Teraz'), tr('Rok wcześniej'), tr('Zmiana'), tr('Źródło')]
  return (
    <section className="desk-pane probe-figures" aria-labelledby="probe-figures">
      <header>
        <h2 id="probe-figures">{tr('Liczby z raportów')}</h2>
        {!yearly && (
          <Tabs
            label={tr('Okres')}
            list={[
              ['quarter', tr('Kwartał')],
              ['ttm', tr('12 miesięcy')],
              ['year', tr('Rok')],
            ]}
            value={period}
            pick={choose}
          />
        )}
      </header>
      <div className="probe-body">
        <Sheet
          head={head(now ? periodOf(now, period) : tr('Wynik'))}
          rows={order.flatMap(([id, rate]) => {
            const line = lines[id]?.[period],
              margin = rate && margins[rate]?.[period]
            return [
              ...(line ? [row(id, rowNames[id](), line, false, hints[id])] : []),
              ...(margin?.now ? [row(rate + 'Margin', marginNames[rate!], margin, true)] : []),
            ]
          })}
        />
        <div>
          {end && (
            <Sheet
              head={head(tr`Stan na ${dateOf(end)}`)}
              rows={(['debt', 'cash', 'netDebt', 'equity', 'assets'] as State[]).flatMap((id) => {
                const pair = state[id]
                return pair ? row(id, rowNames[id](), pair, false, hints[id]) : []
              })}
            />
          )}
          <div className="probe-rules">
            <h3>{tr('Założenia i braki')}</h3>
            {gaps.length > 0 && (
              <p className="probe-warn" role="note">
                {tr`Brak w danych SEC: ${gaps.join(', ')}.`}
              </p>
            )}
            <ul>
              {rulesOf(company).map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
            <h3>{tr('Raporty użyte na tej stronie')}</h3>
            <Sources of={company} refs={Object.keys(company.filings)} dated />
          </div>
        </div>
      </div>
    </section>
  )
}

// Scenariusz: najgorszy albo najlepszy rok tej samej spółki, przyłożony do dzisiejszej sprzedaży.
function Scenario({
  company,
  side,
  facts,
  plan,
}: {
  company: Company
  side: 'up' | 'down'
  facts: Fact[]
  plan: Scenarios
}) {
  const { growth, margin, revenue, profit, scale }: Case = plan[side],
    cash = (v: number) => money(v, company.currency)
  return (
    <section className={'desk-pane probe-case ' + side} aria-labelledby={'probe-' + side}>
      <header>
        <h2 id={'probe-' + side}>
          {side === 'up' ? tr('Scenariusz optymistyczny') : tr('Scenariusz pesymistyczny')}
        </h2>
      </header>
      <div className="probe-body">
        <dl>
          <div>
            <dt>{tr('Przychody za 12 miesięcy')}</dt>
            <dd>{cash(revenue)}</dd>
            <dd>{tr`teraz ${cash(plan.base.v)}`}</dd>
          </div>
          <div>
            <dt>{profitName(plan.kind)}</dt>
            <dd>{cash(profit)}</dd>
            <dd>{tr`teraz ${cash(plan.profit.v)}`}</dd>
          </div>
        </dl>
        <h3>{tr('Założenia')}</h3>
        <ul>
          <li>
            {growthText(growth)} <Sources of={company} refs={growth.refs} />
          </li>
          <li>
            {marginText(margin, plan.kind)} <Sources of={company} refs={margin.refs} />
          </li>
          {scale && (
            <li>
              {tr`Uwaga: spółka jest dziś ${amount(scale, 1)} razy większa niż wtedy, więc trudniej jej to powtórzyć.`}
            </li>
          )}
        </ul>
        <h3>{side === 'up' ? tr('Co dziś za nim przemawia') : tr('Co dziś na niego wskazuje')}</h3>
        {facts.length ? (
          <ul>
            {facts.map((fact) => (
              <li key={fact.code}>
                {factText(fact, company)} <Sources of={company} refs={fact.refs} />
              </li>
            ))}
          </ul>
        ) : (
          <p>{tr('W ostatnich raportach nie ma na to mocnego sygnału.')}</p>
        )}
      </div>
    </section>
  )
}
const missing = words({
  base: 'Bez przychodów z ostatnich 12 miesięcy nie ma od czego liczyć scenariuszy.',
  short: 'W danych SEC jest mniej niż trzy porównywalne lata tej spółki, więc scenariusz byłby zgadywaniem.',
  margin:
    'Wynik tej spółki bywał większy niż cała jej sprzedaż, więc zależy od czegoś innego, na przykład od wyceny tego, co posiada. Scenariusz liczony ze sprzedaży wprowadzałby w błąd.',
})

// Objaśnienie od modelu językowego. Powstaje dopiero na prośbę i tylko wtedy, gdy właściciel strony podłączył model.
function Simpler({ id }: { id: string }) {
  const [said, setSaid] = useState<{ text: string | null; model: string } | 'wait' | 'off'>()
  if (!said || said === 'off')
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setSaid('wait')
            noteOf(id).then(setSaid, () => setSaid('off'))
          }}
        >
          <Sparkles /> {tr('Wyjaśnij prościej')}
        </button>
        {said && <p role="alert">{tr('Model nie odpowiedział. Spróbuj za chwilę.')}</p>}
      </>
    )
  if (said === 'wait')
    return <p role="status">{tr('Model pisze. Za pierwszym razem trwa to nawet minutę.')}</p>
  return said.text ? (
    <blockquote>
      <p>{said.text}</p>
      <footer>{tr`Napisał to model językowy ${said.model} z liczb na tej stronie. Może się mylić.`}</footer>
    </blockquote>
  ) : (
    <p role="status">
      {tr(
        'Tekst modelu nie przeszedł kontroli, na przykład miał liczbę spoza raportów, więc go odrzuciliśmy.',
      )}
    </p>
  )
}

// Ostrzeżenie, że liczby mogą być nieaktualne.
export function Stale({ company: { newer, old, checked, end } }: { company: Company }) {
  if (newer)
    return (
      <p className="probe-warn" role="note">
        {tr`Spółka złożyła już nowszy raport, ale SEC nie dodała jeszcze jego liczb do danych. Tu są liczby do ${dateOf(end!)}.`}{' '}
        {newer.url.startsWith('https://www.sec.gov/') && (
          <a href={newer.url} target="_blank" rel="noreferrer">
            {tr`Otwórz ${newer.form} z ${dateOf(newer.filed)}`} <ExternalLink aria-hidden="true" />
          </a>
        )}
      </p>
    )
  if (old)
    return (
      <p className="probe-warn" role="note">
        {tr`Ostatnie liczby są z ${dateOf(end!)}, więc mogły się już zdezaktualizować.`}
      </p>
    )
  return checked ? null : (
    <p className="probe-warn" role="note">
      {tr('Nie udało się sprawdzić, czy spółka złożyła nowszy raport.')}
    </p>
  )
}

// Wszystko o jednej spółce.
function Report({ company }: { company: Company }) {
  const { yearly, made, scenarios, lines, facts, explains } = company,
    fresh = lines.revenue?.[yearly ? 'year' : 'quarter'].now ?? lines.net?.[yearly ? 'year' : 'quarter'].now
  return (
    <>
      <section className="probe-brief" aria-labelledby="probe-brief">
        <h2 id="probe-brief">{tr('Ostatnie wyniki')}</h2>
        {fresh && <p>{periodOf(fresh, yearly ? 'year' : 'quarter')}</p>}
        <ul>
          {summaryOf(company).map(({ id, text, refs }) => (
            <li key={id}>
              {text} <Sources of={company} refs={refs} />
            </li>
          ))}
        </ul>
        {explains && <Simpler key={company.id + language.view()} id={company.id} />}
        <small>{tr('Zdania składa program z liczb z raportów, bez modelu językowego.')}</small>
      </section>
      <section className="desk-pane probe-years" aria-labelledby="probe-years">
        <header>
          <h2 id="probe-years">{tr('Ile sprzedaje i ile z tego zostaje')}</h2>
          <small>{tr`SEC, sprawdzone ${momentOf(made)}`}</small>
        </header>
        <div className="probe-body">
          <Stale company={company} />
          <Growth key={company.id} company={company} />
        </div>
      </section>
      {scenarios.none === undefined ? (
        <div className="probe-cases">
          <Scenario {...{ company, plan: scenarios }} side="down" facts={facts.down} />
          <Scenario {...{ company, plan: scenarios }} side="up" facts={facts.up} />
          <p>
            {tr`To przeliczenie, a nie prognoza: najgorszy i najlepszy wzrost oraz marża z ostatnich lat tej spółki (${scenarios.years}), przyłożone do dzisiejszej sprzedaży. Nie mówi nic o kursie akcji.`}
          </p>
        </div>
      ) : (
        <p className="probe-cases probe-none">{missing[scenarios.none]}</p>
      )}
      <Figures company={company} />
    </>
  )
}

const sorted = () =>
  covered.map(assetOf).sort((a, b) => a.name.localeCompare(b.name, language.view() === 'pl' ? 'pl' : 'en'))
function Companies({ first }: { first: string }) {
  const [id, setId] = useState(covers(first) ? first : 'AAPL')
  // Czy to spółka z wykresu albo wybrana z listy, a nie przykład zamiast instrumentu bez raportów.
  const [own, setOwn] = useState(covers(first))
  const [answer, setAnswer] = useState<{ id: string; company?: Company }>()
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let here = true
    companyOf(id).then(
      (company) => here && setAnswer({ id, company }),
      () => here && setAnswer({ id }),
    )
    return () => void (here = false)
  }, [id, tries])
  const ready = answer?.id === id ? answer : undefined
  return (
    <div className="probe">
      <div className="probe-pick">
        <label>
          <Icon asset={assetOf(id)} />
          <span className="sr-only">{tr('Spółka')}</span>
          <select
            value={id}
            onChange={(e) => {
              setId(e.target.value)
              setOwn(true)
            }}
          >
            {sorted().map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <p>
          {own
            ? tr('Oficjalne raporty z amerykańskiej komisji SEC. Dane są prawdziwe, gra jest na niby.')
            : tr`${assetOf(first).name} nie składa raportów w SEC. Wybierz spółkę z listy.`}
        </p>
      </div>
      {!ready ? (
        <p className="probe-wait" role="status">
          {tr('Czytam raporty z SEC.')}
        </p>
      ) : ready.company ? (
        <Report company={ready.company} />
      ) : (
        <div className="probe-wait" role="alert">
          <p>{tr('Nie udało się pobrać raportów. SEC albo nasz serwer teraz nie odpowiada.')}</p>
          <button
            type="button"
            onClick={() => {
              setAnswer(undefined)
              setTries(tries + 1)
            }}
          >
            {tr('Spróbuj ponownie')}
          </button>
        </div>
      )}
    </div>
  )
}

export function Analysis({
  first,
  start,
  view,
  leave,
}: {
  first: string
  start: 'company' | 'mine'
  view: Pick<View, 'account' | 'value' | 'quotes' | 'now'>
  leave: (from: Element) => void
}) {
  const [tab, setTab] = useState(start)
  const look = readLook()
  return (
    <main
      id="cfd-gra"
      className="desk probing"
      style={
        {
          ...{ '--up': look.up, '--on-up': inkOn(look.up) },
          ...{ '--down': look.down, '--on-down': inkOn(look.down) },
          ...{ '--back': look.back, '--zoom': look.size, '--low': look.low },
        } as CSSProperties
      }
    >
      <header className="desk-top">
        <button type="button" className="drill-back" onClick={(e) => leave(e.currentTarget)}>
          <ArrowLeft /> {tr('Wróć do gry')}
        </button>
        <h1>{tr('Analiza AI')}</h1>
        <Tabs
          label={tr('Co analizować')}
          list={[
            ['company', tr('Spółka')],
            ['mine', tr('Mój portfel')],
          ]}
          value={tab}
          pick={setTab}
        />
        <small>{tr('Symulacja do nauki, nie porada inwestycyjna.')}</small>
      </header>
      {tab === 'company' ? <Companies first={first} /> : <Portfolio {...{ view, leave }} />}
    </main>
  )
}
