import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, LayoutGrid, Users } from 'lucide-react'
import { Mark } from '../../Mark'
import { stockId, type Stock } from '../../model'
import './atlas-heat.css'
import { tr } from '../../lang'

type Cell = { stock: Stock; count: number }
type Rect = { left: number; top: number; width: number; height: number }

// Dzielimy dłuższy bok tak, by obie grupy miały podobną liczbę wyborów.
// Dolna granica pola zachowuje czytelność pojedynczych typów na telefonie.
function treemap(cells: Cell[], frame: Rect) {
  const tiles: (Cell & Rect)[] = []
  const total = cells.reduce((sum, cell) => sum + cell.count, 0)
  const min = (total / cells.length) * 0.58
  const weight = (cell: Cell) => Math.max(min, cell.count)
  function split(group: Cell[], box: Rect) {
    if (group.length === 1) {
      tiles.push({ ...group[0], ...box })
      return
    }
    const sum = group.reduce((n, cell) => n + weight(cell), 0)
    let cut = 1
    let a = weight(group[0])
    while (cut < group.length - 1 && a + weight(group[cut]) / 2 < sum / 2) {
      a += weight(group[cut++])
    }
    const { left, top, width, height } = box
    if (width > height) {
      const w = Math.round((width * a) / sum)
      split(group.slice(0, cut), { ...box, width: w })
      split(group.slice(cut), { ...box, left: left + w, width: width - w })
    } else {
      const h = Math.round((height * a) / sum)
      split(group.slice(0, cut), { ...box, height: h })
      split(group.slice(cut), { ...box, top: top + h, height: height - h })
    }
  }
  split(cells, frame)
  return tiles
}

export function AtlasHeat({
  rows,
  early,
  onPick,
}: {
  rows: Cell[]
  // Nikt jeszcze nie grał, więc brak pól nie jest winą filtra.
  early: boolean
  onPick: (stock: Stock) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => {
      setSize({ width: Math.floor(contentRect.width), height: Math.floor(contentRect.height) })
    })
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])
  const cells = rows.filter((s) => s.count > 0).sort((a, b) => b.count - a.count)
  const most = cells[0]?.count
  const least = cells.at(-1)?.count ?? 0
  const height = Math.max(size.height, Math.ceil((cells.length * 4900) / Math.max(1, size.width)))
  const tiles = cells.length && size.width ? treemap(cells, { ...size, left: 0, top: 0, height }) : []
  const showLogos = tiles.filter((t) => t.width >= 55 && t.height >= 66).length > tiles.length * 0.75
  return (
    <div className="atlas-heat">
      <div className="atlas-heat-scroll" ref={host}>
        {!cells.length ? (
          <div className="atlas-heat-empty">
            <LayoutGrid aria-hidden size={30} />
            <strong>{early ? tr('Heatmapa czeka na pierwsze składy') : tr('Brak typów graczy')}</strong>
            <span>
              {early
                ? tr('Im więcej osób wybierze spółkę, tym większe będzie jej pole.')
                : tr('Zmień filtr, żeby zobaczyć inne spółki.')}
            </span>
          </div>
        ) : (
          <div
            className="atlas-heat-grid"
            style={{ height }}
            role="group"
            aria-label={tr('Popularność spółek')}
          >
            {tiles.map(({ stock, count, width, height, left, top }, i) => {
              const heat = most === least ? 1 : (count - least) / (most - least)
              const tone = heat === 1 ? 4 : Math.floor(heat * 4)
              const large = width >= 132 && height >= 115
              const logo = large || (showLogos && width >= 55 && height >= 66)
              const fontSize = Math.max(
                10,
                Math.min(58, (width - 10) / (stock.symbol.length * 0.61), height * 0.29),
              )
              return (
                <button
                  key={stockId(stock)}
                  type="button"
                  className="atlas-heat-tile"
                  data-tone={tone}
                  style={{
                    left,
                    top,
                    width: width - 3,
                    height: height - 3,
                    fontSize,
                    animationDelay: Math.min(i, 30) * 4 + 'ms',
                  }}
                  onClick={() => onPick(stock)}
                  aria-label={tr`${stock.name} (${stock.symbol}), liczba graczy ${count}. Otwórz notowania`}
                  title={stock.name + ' · ' + stock.market}
                >
                  {logo && <Mark name={stock.symbol} country={stock.country} />}
                  <b>{stock.symbol}</b>
                  {large && <span className="atlas-heat-name">{stock.name}</span>}
                  <span className="atlas-heat-count">
                    <Users aria-hidden size={12} />
                    {count}
                  </span>
                  {width >= 85 && <ArrowUpRight aria-hidden size={16} />}
                </button>
              )
            })}
          </div>
        )}
      </div>
      {!!cells.length && (
        <div className="atlas-heat-key">
          <span>{tr('Im więcej graczy, tym większe pole')}</span>
          {most !== least && (
            <span>
              {least}
              <i aria-hidden />
              {most}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
