import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Search, X } from 'lucide-react'
import { countryName, Flag } from '../countries'
import { percent } from '../model'
import { plural } from '../season'
import { covered } from './company'
import type { View } from './engine'
import { quote } from './format'
import { Icon, toned } from './Icon'
import { assetOf, homeOf, type Asset } from './market'
import { Floating } from './Pop'
import { sectorName, sectorOf } from './sectors'
import { seek } from './Watch'
import './firms.css'
import { language, tr } from '../lang'

type Quotes = View['quotes']
const sorted = () => {
  const { compare } = new Intl.Collator(language.view() === 'pl' ? 'pl' : 'en')
  return covered.map(assetOf).sort((a, b) => compare(a.name, b.name))
}

// Tabela spółek z raportami: szukanie, branże, kraj i dzisiejsza zmiana kursu.
function Table({
  quotes,
  asset,
  pick,
  close,
}: {
  quotes: Quotes
  asset: Asset
  pick: (id: string) => void
  close: () => void
}) {
  const [text, setText] = useState('')
  const [sector, setSector] = useState('')
  // Kolejność według dzisiejszej zmiany: 1 od największego wzrostu, -1 od największego spadku.
  const [order, setOrder] = useState<0 | 1 | -1>(0)
  const box = useRef<HTMLDivElement>(null)
  const [all] = useState(sorted)
  const sectors = [...new Set(all.map(sectorOf))].sort((a, b) => Number(a) - Number(b))
  const dayOf = ({ id }: Asset) => quotes.get(id)?.day
  let list = text.trim() ? seek(text, all) : sector ? all.filter((one) => sectorOf(one) === sector) : all
  // Spółki bez dzisiejszego kursu stoją zawsze na końcu.
  if (order)
    list = [...list].sort(
      (a, b) => ((dayOf(b) ?? -order * Infinity) - (dayOf(a) ?? -order * Infinity)) * order || 0,
    )
  // Wybrana spółka jest od razu w kadrze.
  useEffect(() => {
    const row = box.current!.querySelector<HTMLElement>('[aria-current="true"]'),
      rows = row?.closest('ul')
    if (row && rows) rows.scrollTop = row.offsetTop - (rows.clientHeight - row.offsetHeight) / 2
  }, [])
  const Order = order > 0 ? ArrowDown : order < 0 ? ArrowUp : ArrowUpDown
  return (
    <div
      ref={box}
      onKeyDown={(e) => {
        const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
        if (!by) return
        e.preventDefault()
        const rows = [...box.current!.querySelectorAll<HTMLElement>('.firm')],
          at = rows.indexOf(document.activeElement as HTMLElement)
        if (at < 1 && by < 0) box.current!.querySelector('input')!.focus()
        else rows[Math.min(at + by, rows.length - 1)]?.focus()
      }}
    >
      <header>
        <h3>{tr('Wybierz spółkę')}</h3>
        <span role="status">
          {list.length} {plural(list.length, tr('spółka'), tr('spółki'), tr('spółek'))}
        </span>
        <button type="button" aria-label={tr('Zamknij')} onClick={close}>
          <X />
        </button>
      </header>
      <label className="firms-find">
        <Search />
        <input
          type="search"
          value={text}
          placeholder={tr('Nazwa, skrót albo kraj')}
          aria-label={tr('Szukaj spółki')}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !list[0] || !text.trim()) return
            // Fokus wraca na nazwę, więc ten sam Enter otworzyłby tabelę jeszcze raz.
            e.preventDefault()
            pick(list[0].id)
          }}
        />
      </label>
      {!text.trim() && (
        <div className="firms-kinds" role="group" aria-label={tr('Branża')}>
          {['', ...sectors].map((one) => (
            <button type="button" key={one} aria-pressed={sector === one} onClick={() => setSector(one)}>
              {one ? sectorName(one) : tr('Wszystkie')}
            </button>
          ))}
        </div>
      )}
      <div className="firms-head">
        <span>{tr('Spółka')}</span>
        <span>{tr('Branża')}</span>
        <span>{tr('Kraj')}</span>
        <span>{tr('Kurs')}</span>
        <button
          type="button"
          data-on={order || undefined}
          title={
            order > 0
              ? tr('Od największego wzrostu')
              : order < 0
                ? tr('Od największego spadku')
                : tr('Ustaw według zmiany kursu')
          }
          onClick={() => setOrder(order > 0 ? -1 : order < 0 ? 0 : 1)}
        >
          {tr('Dziś')} <Order />
        </button>
      </div>
      <ul key={text.trim() ? 'text' : sector + order} aria-label={tr('Spółki')}>
        {list.map((one) => {
          const { price, day } = quotes.get(one.id) ?? {},
            home = homeOf(one)
          return (
            <li key={one.id}>
              <button
                type="button"
                className="firm"
                aria-current={one.id === asset.id}
                onClick={() => pick(one.id)}
              >
                <Icon asset={one} />
                <b>{one.name}</b>
                <span>{sectorName(sectorOf(one))}</span>
                <span className="firm-home">
                  {home && <Flag code={home} />}
                  {home && <span>{countryName(home)}</span>}
                </span>
                <strong>{price ? quote(price, one) : '…'}</strong>
                <em className={day === undefined ? undefined : toned(day)}>
                  {day === undefined ? '' : percent(day)}
                </em>
              </button>
            </li>
          )
        })}
      </ul>
      {!list.length && <p>{tr`Nie ma tu spółki „${text.trim()}”.`}</p>}
    </div>
  )
}

// Wielka nazwa spółki nad raportem. Kliknięta pokazuje tabelę, z której można wybrać inną.
export function Firms({ quotes, asset, pick }: { quotes: Quotes; asset: Asset; pick: (id: string) => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = () => {
    button.current?.focus({ preventScroll: true })
    setOpen(false)
  }
  return (
    <h2 className="firms">
      <button
        type="button"
        ref={button}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={tr('Wybierz spółkę')}
        onClick={() => setOpen(!open)}
      >
        <Icon asset={asset} />
        <span key={asset.id}>{asset.name}</span>
        <ChevronDown />
      </button>
      {open && (
        <Floating
          label={tr('Wybierz spółkę')}
          anchor={button}
          className="firms-pop"
          // Na telefonie pole do szukania od razu wysunęłoby klawiaturę i zasłoniło tabelę.
          first={matchMedia('(pointer: coarse)').matches ? '.firm[aria-current="true"]' : 'input'}
          close={() => setOpen(false)}
        >
          <Table
            {...{ quotes, asset, close }}
            pick={(id) => {
              close()
              if (id !== asset.id) pick(id)
            }}
          />
        </Floating>
      )}
    </h2>
  )
}
