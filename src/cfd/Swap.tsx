import { useRef, useState } from 'react'
import { ChevronDown, MoonStar, Search } from 'lucide-react'
import { percent } from '../model'
import { sourceOf } from './deal'
import type { View } from './engine'
import { quote } from './format'
import { Icon, toned } from './Icon'
import { groups, offered, type Asset, type Group } from './market'
import { Floating } from './Pop'
import { few, seek } from './Watch'
import './swap.css'
import { tr } from '../lang'

// Lista pod nazwą instrumentu nad wykresem: szukanie, grupy i kursy.
function List({
  view,
  asset,
  stars,
  pick,
}: {
  view: View
  asset: Asset
  stars: string[]
  pick: (id: string) => void
}) {
  const [text, setText] = useState('')
  const [group, setGroup] = useState<Group>()
  const box = useRef<HTMLDivElement>(null)
  const near = new Set([asset.id, ...stars, ...few]),
    list = text.trim()
      ? seek(text, offered)
      : offered.filter((one) => (group ? one.group === group : near.has(one.id)))
  return (
    <div
      ref={box}
      onKeyDown={(e) => {
        const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
        if (!by) return
        e.preventDefault()
        const rows = [...box.current!.querySelectorAll<HTMLElement>('.swap-row')],
          at = rows.indexOf(document.activeElement as HTMLElement)
        if (at < 1 && by < 0) box.current!.querySelector('input')!.focus()
        else rows[Math.min(at + by, rows.length - 1)]?.focus()
      }}
    >
      <label className="swap-find">
        <Search />
        <input
          type="search"
          value={text}
          placeholder={tr('Nazwa, skrót albo kraj')}
          aria-label={tr('Szukaj instrumentu do wykresu')}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !list[0]) return
            // Fokus wraca na nazwę, więc ten sam Enter otworzyłby listę jeszcze raz.
            e.preventDefault()
            pick(list[0].id)
          }}
        />
      </label>
      {!text.trim() && (
        <div className="swap-groups" role="group" aria-label={tr('Grupa')}>
          {[undefined, ...groups].map((one) => (
            <button
              type="button"
              key={one ?? 'near'}
              aria-pressed={group === one}
              onClick={() => setGroup(one)}
            >
              {one ? tr(one) : tr('Popularne')}
            </button>
          ))}
        </div>
      )}
      <ul key={text.trim() ? 'text' : (group ?? 'near')}>
        {list.map((one) => {
          const { price, day, open } = view.quotes.get(one.id)!
          return (
            <li key={one.id}>
              <button
                type="button"
                className="swap-row"
                aria-current={one.id === asset.id}
                onClick={() => pick(one.id)}
              >
                <Icon asset={one} flag />
                <b>{one.name}</b>
                {!open && <MoonStar aria-label={tr('Rynek zamknięty')} />}
                <span>{price ? quote(price, one) : '…'}</span>
                <em className={day === undefined ? undefined : toned(day)}>
                  {day === undefined ? '' : percent(day)}
                </em>
              </button>
            </li>
          )
        })}
      </ul>
      {!list.length && <p>{tr`Nie ma instrumentu „${text.trim()}”.`}</p>}
    </div>
  )
}

// Nazwa instrumentu nad wykresem. Kliknięta pokazuje listę, z której można wybrać inny.
export function Swap({
  view,
  asset,
  stars,
  pick,
}: {
  view: View
  asset: Asset
  stars: string[]
  pick: (id: string) => void
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        ref={button}
        className="swap"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={tr`Zmień instrument. Kursy z ${sourceOf(asset)}.`}
        onClick={() => setOpen(!open)}
      >
        <span key={asset.id}>{asset.name}</span>
        <ChevronDown />
      </button>
      {open && (
        <Floating
          label={tr('Zmień instrument')}
          anchor={button}
          className="swap-pop"
          // Na telefonie pole do szukania od razu wysunęłoby klawiaturę i zasłoniło listę.
          first={matchMedia('(pointer: coarse)').matches ? '.swap-row[aria-current="true"]' : 'input'}
          close={() => setOpen(false)}
        >
          <List
            {...{ view, asset, stars }}
            pick={(id) => {
              button.current?.focus({ preventScroll: true })
              setOpen(false)
              if (id !== asset.id) pick(id)
            }}
          />
        </Floating>
      )}
    </>
  )
}
