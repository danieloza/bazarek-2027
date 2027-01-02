import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Check, GripVertical, MoonStar, RotateCcw, Search, Settings, Star, X } from 'lucide-react'
import { countriesFor } from '../countries'
import { percent } from '../model'
import { sample } from '../stage'
import { changeOver, learnDays, type View } from './engine'
import { amount, quote, soon } from './format'
import { nextOpen, type Market } from './hours'
import { Icon, toned } from './Icon'
import {
  columns,
  periods,
  sorts,
  usualWatch,
  type Column,
  type Look,
  type Sort,
  type Watch as Setup,
} from './look'
import {
  assets as every,
  entryPrice,
  groups,
  homeOf,
  offered,
  played,
  type Asset,
  type Group,
} from './market'
import { clamp } from './math'
import { Menu } from './Pop'
import { useStrip } from './strip'
import { later, local, tr, words } from '../lang'

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .toLowerCase()
// Słowa, po których też da się znaleźć instrument.
const also: Record<string, string> = {
  XAU: 'gold',
  XAG: 'silver',
  OIL: 'oil wti cme',
  HLXYZ100: 'nasdaq100 nas100 ustec xyz100 tech usa',
  HLSP500: 'sp500 spx usa',
  HLJP225: later('japonia nikkei'),
  HLKR200: 'korea kospi',
  HLGOLD: 'gold xau',
  HLSILVER: 'silver xag',
  HLCL: 'oil wti',
  HLBRENTOIL: later('ropa oil brent'),
  HLCOPPER: 'copper',
  HLNATGAS: 'natural gas',
  HLPLATINUM: 'platinum',
  HLPALLADIUM: 'palladium',
  NDX: 'nasdaq100 tech',
  DJI: 'djia dow jones',
  GOOGL: 'google',
  SPX: later('sp500 usa ameryka'),
  W20: later('gpw polska wig'),
  DAX: later('niemcy'),
  FCHI: later('francja cac40 paryz'),
  FTSEMIB: later('wlochy mediolan mib'),
  IBEX: later('hiszpania ibex35 madryt'),
  HSI: later('hongkong chiny hsi hk50'),
  HSCE: later('hongkong chiny hscei'),
  HSTECH: later('hongkong chiny technologie'),
  CN20: later('francja paryz'),
  AEX: later('holandia amsterdam'),
  AMX: later('holandia amsterdam'),
  FTSE: later('londyn anglia wielka brytania uk100 footsie'),
  FTMC: later('londyn anglia wielka brytania uk250'),
  STOXX50E: later('europa strefa euro eu50 sx5e'),
  STOXX: later('europa sxxp'),
  WIGBANKI: later('gpw polska banki'),
  WIGGAMES5: later('gpw polska gry'),
  BKX: later('banki usa'),
  NBI: later('biotechnologia usa'),
  IWM: 'usa rut small caps',
  EEM: 'emerging markets msci',
  VGK: 'europe ftse',
  EWJ: 'japan nikkei msci',
  FXI: 'china',
  KWEB: 'china internet',
  INDA: 'india nifty',
  EWY: 'korea kospi',
  EWTUS: 'ewt taiwan',
  EWZ: 'brazil bovespa',
  EWW: 'mexico',
  EPOL: 'poland wig20 msci',
  ARKK: 'ark cathie wood',
  MAGS: later('wspaniala siodemka mag7'),
  XLE: later('ropa energy'),
  XLF: later('banki financials'),
  XLV: later('leki health'),
  XBI: 'biotech',
  VNQ: 'real estate reit',
  ITA: later('obronnosc wojsko defense'),
  CIBR: 'cybersecurity',
  BOTZ: 'ai robotics',
  URA: later('atom uranium'),
  ICLN: later('oze slonce wiatr'),
  JETS: 'airlines',
  GDX: 'gold miners',
  TLT: later('obligacje treasury bonds'),
  CORN: 'corn',
  WEAT: later('zboze wheat'),
  CANE: 'sugar',
  DBA: later('rolnictwo kukurydza pszenica soja kawa agriculture'),
  DBB: later('miedz aluminium cynk metals'),
  DBC: later('ropa zloto commodities'),
  SPCX: later('elon musk rakiety starlink'),
  ANT: 'claude ai',
  CRCL: 'usdc stablecoin',
  XYZ: 'square cash app',
  HLSMSN: 'samsung electronics',
  HLCXMT: later('pamieci chiny'),
  LUNC: 'luna terra',
  XNO: 'nano',
  CDR: later('cdprojekt wiedzmin cyberpunk'),
  PKN: 'pkn',
  KGH: later('miedz'),
  XRP: 'ripple',
  BNB: 'binance',
  XLM: 'lumen',
  GRAM: 'ton toncoin telegram',
  HBAR: 'hashgraph',
  PUMP: 'pumpfun',
  SKY: 'maker mkr',
  ICP: 'dfinity',
  POL: 'matic',
  RENDER: 'rndr',
  FET: 'fetch asi',
  WIF: 'dog wif hat',
  EIGEN: 'eigenlayer',
  BAT: 'brave',
  SUSHI: 'sushiswap',
  A: 'eos',
  WIN: 'winklink',
  S: 'fantom ftm',
  EGLD: 'elrond',
  CRO: 'cryptocom',
}
// Nazwy walut, po których szuka się par.
const names: Record<string, string> = words({
  ...{ EUR: 'euro', USD: 'dolar amerykanski', PLN: 'zloty', CHF: 'frank szwajcarski', GBP: 'funt brytyjski' },
  ...{ JPY: 'jen japonski', AUD: 'dolar australijski', CAD: 'dolar kanadyjski', NZD: 'dolar nowozelandzki' },
  ...{ HUF: 'forint wegierski', SEK: 'korona szwedzka', NOK: 'korona norweska', DKK: 'korona dunska' },
  ...{ SGD: 'dolar singapurski', CNH: 'juan chinski' },
  ...{ MXN: 'peso meksykanskie', ZAR: 'rand poludniowoafrykanski' },
})
const about = local(
  () =>
    new Map(
      every.map(({ id, name, group, market, icon }) => {
        const more =
          group === 'Waluty' ? [id.slice(0, 3), id.slice(3)].map((code) => names[code]) : [tr(also[id] ?? '')]
        return [
          id,
          // Także skrót z giełdy, gdy w grze jest inny: Capgemini to CAP, a tu CAPFR.
          plain(
            [name, id, icon.split(':')[1], tr(group), market === 'gpw' ? tr('polska gpw') : market, ...more]
              .filter(Boolean)
              .join(' '),
          ),
        ]
      }),
    ),
)
// Szukanie po nazwie, skrócie, grupie i kraju, od najlepszego trafienia.
export function seek(text: string, list: Asset[]) {
  const words = plain(text.trim())
      .split(/\s+/)
      .map((word) => ({ word, lands: countriesFor(word) })),
    score = ({ id }: Asset) => words.reduce((sum, { word }) => sum + fit(id, word), 0)
  return list
    .filter((asset) =>
      words.every(
        ({ word, lands }) => about().get(asset.id)!.includes(word) || lands.has(homeOf(asset) ?? ''),
      ),
    )
    .sort((a, b) => score(b) - score(a))
}
// Całe słowo jest lepszym trafieniem niż jego początek, a początek lepszym niż środek.
const fit = (id: string, word: string) => {
  const own = about().get(id)!.split(' ')
  return own.includes(word) ? 2 : own.some((one) => one.startsWith(word)) ? 1 : 0
}
// Skrót na wspólnej liście. Resztę pokazuje filtr grupy i wyszukiwarka.
const membersOf = (group: Group) => offered.filter((asset) => asset.group === group)
const long: Partial<Record<Group, string>> = words({ Krypto: 'krypto', Waluty: 'waluty' })
export const few = [
  ...membersOf('Akcje').slice(0, 6),
  ...membersOf('Indeksy').slice(0, 3),
  ...membersOf('Surowce').slice(0, 3),
  ...membersOf('Krypto').slice(0, 8),
  ...membersOf('Waluty').slice(0, 2),
].map(({ id }) => id)
// Te waluty dochodzą, gdy okno jest dość wysokie, żeby lista dalej mieściła się bez przewijania.
const spare = membersOf('Waluty')
  .slice(2, 6)
  .map(({ id }) => id)
// Kursy są prawdziwe wszędzie, ale z części giełd docierają z opóźnieniem.
const pace: Record<Group, string> = words({
  Krypto: 'na żywo',
  Akcje: 'USA i 24/7 na żywo · reszta do 20 min',
  Indeksy: 'USA i 24/7 na żywo · reszta do 20 min',
  Surowce: 'na żywo',
  Waluty: 'na żywo',
})
const places: Partial<Record<Market, string>> = words({
  gpw: 'GPW',
  usa: 'USA',
  xetra: 'Frankfurt',
  paris: 'Paryż',
  amsterdam: 'Amsterdam',
  milan: 'Mediolan',
  madrid: 'Madryt',
  london: 'Londyn',
  hongkong: 'Hongkong',
  xyz: '24/7',
})
// W jednym wierszu z listą otwartych giełd mieszczą się tylko skróty, a giełdy z Unii poza Warszawą mają jeden wspólny.
const short = (market: Market) => {
  if (market === 'hongkong') return 'HK'
  if (market === 'london') return 'UK'
  return ['xetra', 'paris', 'amsterdam', 'milan', 'madrid'].includes(market) ? tr('UE') : places[market]
}
const reopens = ({ market }: Asset, { now }: View) => tr`zamknięte do ${soon(nextOpen(market!, now), now)}`
// Co stoi przy nazwie grupy: skąd są kursy, gdy handel trwa wszędzie, a poza sesją to, co śpi i do kiedy.
function stateOf(group: Group, view: View) {
  const own = membersOf(group),
    up = own.filter(({ id }) => view.quotes.get(id)!.open)
  if (up.length === own.length) return { open: true, text: pace[group] }
  if (up.length)
    return {
      open: true,
      text: tr`otwarte: ${[...new Set(up.map((a) => short(a.market!)))].join(', ')}`,
    }
  const first = own.reduce((a, b) => (nextOpen(b.market!, view.now) < nextOpen(a.market!, view.now) ? b : a))
  return { open: false, text: reopens(first, view) }
}
const hints: Partial<Record<Sort, string>> = words({
  stars: 'Gwiazdka przy instrumencie dodaje go tutaj.',
  hot: 'Największe ruchy na początku.',
  mood: 'Ilu graczy stawia na wzrost, a ilu na spadek.',
  popular: 'Na czym gracze zawarli najwięcej transakcji przez ostatnią dobę.',
})
// „Personalizuj Market Watch”: które wartości widać na liście i w jakiej kolejności.
function Personal({ watch, save, close }: { watch: Setup; save: (watch: Setup) => void; close: () => void }) {
  const [draft, setDraft] = useState(watch)
  const list = useRef<HTMLUListElement>(null)
  const held = useRef<Column>(null)
  const { order, shown, days } = draft
  const shift = (name: Column, to: number) => {
    const rest = order.filter((other) => other !== name)
    rest.splice(clamp(to, 0, rest.length), 0, name)
    setDraft({ ...draft, order: rest })
  }
  const flip = (name: Column) =>
    setDraft({
      ...draft,
      shown: shown.includes(name) ? shown.filter((other) => other !== name) : [...shown, name],
    })
  return (
    <>
      <h3>{tr('Personalizuj Market Watch')}</h3>
      <div className="desk-both-ways">
        <button type="button" className="desk-link" onClick={() => setDraft({ ...draft, shown: [...order] })}>
          {tr('Zaznacz wszystko')}
        </button>
        <button type="button" className="desk-link" onClick={() => setDraft(usualWatch)}>
          <RotateCcw /> {tr('Przywróć domyślne')}
        </button>
      </div>
      <ul ref={list}>
        {order.map((name, i) => (
          <li key={name}>
            <button
              type="button"
              className="desk-check"
              aria-pressed={shown.includes(name)}
              onClick={() => flip(name)}
            >
              <Check /> {columns[name]}
              {name === 'change' && ` (${periods.find(([n]) => n === days)![1]})`}
            </button>
            {name === 'change' && (
              <div className="desk-tabs" role="group" aria-label={tr('Okres zmiany')}>
                {periods.map(([n, short, long]) => (
                  <button
                    type="button"
                    key={n}
                    aria-pressed={n === days}
                    title={tr`Zmiana ${long}`}
                    onClick={() => setDraft({ ...draft, days: n })}
                  >
                    {short}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className="desk-handle"
              aria-label={tr`Przesuń: ${columns[name]}, miejsce ${i + 1} z ${order.length}`}
              title={tr('Przeciągnij albo użyj strzałek')}
              onKeyDown={(e) => {
                const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]
                if (!by) return
                e.preventDefault()
                shift(name, i + by)
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                held.current = name
              }}
              onPointerMove={(e) => {
                if (held.current !== name) return
                const rows = [...list.current!.children].map((row) => row.getBoundingClientRect())
                const to = rows.findIndex((row) => e.clientY < row.bottom)
                if (to !== i) shift(name, to < 0 ? rows.length : to)
              }}
              onLostPointerCapture={() => {
                held.current = null
              }}
            >
              <GripVertical />
            </button>
          </li>
        ))}
      </ul>
      <div className="desk-ends">
        <button type="button" onClick={close}>
          {tr('Anuluj')}
        </button>
        <button
          type="button"
          className="main"
          onClick={() => {
            save(draft)
            close()
          }}
        >
          {tr('Potwierdź')}
        </button>
      </div>
    </>
  )
}

// Lista instrumentów z wyszukiwarką, sortowaniem i kolumnami do wyboru.
export function Watch({
  view,
  id,
  pick,
  look,
  change,
}: {
  view: View
  id: string
  pick: (id: string) => void
  look: Look
  change: (part: Partial<Look>) => void
}) {
  const [text, setText] = useState('')
  const { sort, stars, watch } = look
  const [venue, setVenue] = useState<Market>()
  useEffect(() => setVenue(undefined), [sort])
  const venues = groups.includes(sort as Group)
    ? [
        ...new Set(
          membersOf(sort as Group)
            .map((a) => a.market)
            .filter((m): m is Market => !!m),
        ),
      ]
    : []
  const [, learned] = useState(0)
  const strip = useStrip(sort)
  const { days } = watch,
    shown = watch.order.filter((name) => watch.shown.includes(name))
  const rate = (asset: Asset) => {
    const { price, day } = view.quotes.get(asset.id)!
    return days > 1 ? changeOver(asset, days, price, view.now) : day
  }
  const pulseOf = (asset: Asset) => view.pulse.get(asset.id) ?? { long: 0, short: 0, trades: 0 }
  const bullish = (asset: Asset) => {
    const { long, short } = pulseOf(asset)
    return long + short ? long / (long + short) : undefined
  }
  // Instrumenty, którymi gracz się zajmuje: na wykresach, w pozycjach, w zleceniach i z gwiazdką.
  const near = new Set([
    ...few,
    ...stars,
    ...look.cells.slice(0, look.count).map((cell) => cell.asset),
    ...[...view.account.open, ...view.account.orders].map((own) => own.asset),
  ])
  // Wycofany instrument widzi tylko ten, kto ma na nim pozycję albo zlecenie.
  const held = new Set([...view.account.open, ...view.account.orders].map((own) => own.asset)),
    assets = every.filter(({ id, old }) => !old || held.has(id))
  let list = text.trim()
    ? seek(text, assets)
    : groups.includes(sort as Group)
      ? assets.filter(
          (asset) => asset.group === sort && (!venue || !venues.includes(venue) || venue === asset.market),
        )
      : sort === 'stars'
        ? assets.filter((asset) => stars.includes(asset.id))
        : sample && (sort === 'mood' || sort === 'popular')
          ? played
          : sort === 'hot'
            ? assets
            : assets.filter(({ id }) => near.has(id) || spare.includes(id))
  // Zmiana przez tydzień i dłużej wymaga świec dziennych. Pobieramy tylko te instrumenty, które są na liście.
  const far = days > 1 && shown.includes('change') ? list.map(({ id }) => id).join() : ''
  useEffect(() => {
    if (far) void learnDays(far.split(','), () => learned((n) => n + 1))
  }, [far])
  const order = (score: (asset: Asset) => number) => (list = [...list].sort((a, b) => score(b) - score(a)))
  // Trafienia ma już ułożone szukanie.
  if (!text.trim()) {
    if (sort === 'hot') order((asset) => Math.abs(rate(asset) ?? 0))
    else if (sort === 'mood') order((asset) => Math.abs((bullish(asset) ?? 0.5) - 0.5))
    else if (sort === 'popular') order((asset) => pulseOf(asset).trades)
  }
  const grouped = !text.trim() && sort === 'all'
  const value = (asset: Asset, name: Column) => {
    const { price, low, high } = view.quotes.get(asset.id)!,
      digits = asset.digits,
      plainly = (n?: number) => (n === undefined ? '…' : amount(n, digits))
    if (name === 'change') {
      const change = rate(asset)
      return (
        <em className={change === undefined ? undefined : toned(change)}>
          {change === undefined ? '…' : percent(change)}
        </em>
      )
    }
    if (name === 'spread') return <span>{price ? amount(price * asset.spread, digits) : '…'}</span>
    if (name === 'low' || name === 'high') return <span>{plainly(name === 'low' ? low : high)}</span>
    return (
      <span className={name === 'price' ? 'price' : undefined}>
        {plainly(price && (name === 'price' ? price : entryPrice(asset, price, name === 'ask')))}
      </span>
    )
  }
  const row = (asset: Asset) => {
    const { price, open, feed } = view.quotes.get(asset.id)!,
      star = stars.includes(asset.id),
      pulse = pulseOf(asset),
      up = bullish(asset)
    return (
      <li
        key={asset.id}
        className={
          `${open ? '' : 'closed'} ${grouped && spare.includes(asset.id) && !near.has(asset.id) ? 'spare' : ''}`.trim() ||
          undefined
        }
      >
        <button
          type="button"
          className="desk-asset"
          aria-current={asset.id === id}
          title={`${asset.name}: ${price ? quote(price, asset) : tr('brak kursu')}${open ? '' : ', ' + reopens(asset, view)}`}
          onClick={() => pick(asset.id)}
        >
          <Icon asset={asset} flag />
          {/* Długa nazwa nie zmieściłaby się obok kursu z wieloma cyframi. Pełna stoi nad wykresem. */}
          <b>
            {asset.pair && asset.name.length + asset.digits > 17 ? asset.id : asset.name}
            {asset.market === 'goods' && <sup> {tr('10 min')}</sup>}
            {open && price && feed !== 'on' && <sup> {tr('· stary kurs')}</sup>}
          </b>
          {!open && <MoonStar aria-label={tr('Rynek zamknięty')} />}
          {shown.slice(0, 2).map((name) => (
            <span key={name} className="cell">
              {value(asset, name)}
            </span>
          ))}
          {shown.length > 2 && (
            <small>
              {shown.slice(2).map((name) => (
                <span key={name}>
                  {columns[name]} {value(asset, name)}
                </span>
              ))}
            </small>
          )}
          {sort === 'mood' && !text && (
            <small className="mood" style={{ '--long': up ?? 0.5 } as CSSProperties}>
              {up === undefined
                ? tr('Nikt nie ma tu pozycji')
                : tr`${Math.round(up * 100)}% na wzrost, ${100 - Math.round(up * 100)}% na spadek`}
            </small>
          )}
          {sort === 'popular' && !text && <small>{tr`Transakcje przez dobę: ${amount(pulse.trades)}`}</small>}
        </button>
        <button
          type="button"
          className="desk-star"
          aria-pressed={star}
          aria-label={tr`Ulubione: ${asset.name}`}
          title={star ? tr('Usuń z ulubionych') : tr('Dodaj do ulubionych')}
          onClick={() =>
            change({ stars: star ? stars.filter((other) => other !== asset.id) : [...stars, asset.id] })
          }
        >
          <Star />
        </button>
      </li>
    )
  }
  // Opis pod filtrem jednej grupy.
  const story = (group: Group) => {
    const { text } = stateOf(group, view),
      from = tr`Prawdziwe kursy z ${group === 'Krypto' ? tr('giełdy Kraken') : group === 'Waluty' ? 'Yahoo Finance' : tr('Yahoo Finance i Hyperliquid')}, ${pace[group]}.`
    return text === pace[group] ? from : `${text[0].toUpperCase()}${text.slice(1)}. ${from}`
  }
  const chips: [Sort, string][] = [
    ...(Object.entries(sorts) as [Sort, string][]),
    ...groups.map((group): [Sort, string] => [group, tr(group)]),
  ]
  return (
    <nav className="desk-assets" aria-label={tr('Instrumenty')}>
      <div className="desk-find">
        <label>
          <Search />
          <input
            type="search"
            value={text}
            placeholder={tr('Szukaj instrumentu')}
            aria-label={tr('Szukaj instrumentu')}
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && list[0]) pick(list[0].id)
              if (e.key === 'Escape' && text) {
                e.stopPropagation()
                setText('')
              }
            }}
          />
          {text && (
            <button type="button" aria-label={tr('Wyczyść szukanie')} onClick={() => setText('')}>
              <X />
            </button>
          )}
        </label>
        <Menu name={tr('Personalizuj Market Watch')} icon={<Settings />} pop="personal">
          {(close) => <Personal {...{ watch, close }} save={(watch) => change({ watch })} />}
        </Menu>
      </div>
      <div className="desk-tabs desk-sorts" role="group" aria-label={tr('Sortowanie i filtry')} ref={strip}>
        {chips.map(([key, name]) => (
          <button type="button" key={key} aria-pressed={sort === key} onClick={() => change({ sort: key })}>
            {name}
          </button>
        ))}
      </div>
      {/* Po zmianie filtra lista zaczyna się od początku. */}
      <div className="desk-rows" key={sort}>
        {grouped ? (
          groups.map((group) => {
            const { open, text } = stateOf(group, view)
            return (
              <section key={group} aria-label={tr(group)}>
                <h2>
                  {long[group] ? (
                    tr(group)
                  ) : (
                    <button
                      className="market-expand"
                      type="button"
                      aria-label={tr`Pokaż wszystkie ${tr(group).toLowerCase()} (${membersOf(group).length})`}
                      onClick={() => change({ sort: group })}
                    >
                      {tr(group)} <span>{membersOf(group).length}</span>
                    </button>
                  )}
                  <small className={open ? 'open' : undefined}>
                    {!open && <MoonStar />}
                    {text}
                  </small>
                </h2>
                <ul>
                  {list.filter((asset) => asset.group === group).map(row)}
                  {long[group] && (
                    <li className="desk-more">
                      <button
                        type="button"
                        onClick={() => change({ sort: group })}
                      >{tr`Pokaż wszystkie ${long[group]} (${membersOf(group).length})`}</button>
                    </li>
                  )}
                </ul>
              </section>
            )
          })
        ) : (
          <section aria-label={tr('Wybrane instrumenty')}>
            {(!text || !list.length) && (
              <p className="desk-hint">
                {!list.length && text
                  ? tr`Nie ma instrumentu „${text.trim()}”.`
                  : (hints[sort] ?? story(sort as Group)) +
                    (sample && (sort === 'mood' || sort === 'popular') ? tr(' Rywale są wymyśleni.') : '')}
              </p>
            )}
            {!text && venues.length > 1 && (
              <div className="venue-filters" role="group" aria-label={tr('Rynek')}>
                {[undefined, ...venues].map((m) => (
                  <button
                    type="button"
                    key={m ?? 'all'}
                    aria-pressed={venue === m}
                    onClick={() => setVenue(m)}
                  >
                    {m ? places[m] : tr('Wszystkie')}
                  </button>
                ))}
              </div>
            )}
            <ul>{list.map(row)}</ul>
          </section>
        )}
      </div>
    </nav>
  )
}
