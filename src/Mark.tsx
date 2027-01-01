import marks from './marks.json'
import { createContext, startTransition, useContext, useEffect, useState, type ReactNode } from 'react'
import { SquareDashed } from 'lucide-react'
import { getCatalog, WILD_ICONS, type Catalog } from './catalog'

// undefined: katalog się wczytuje, null: nie udało się.
const Stocks = createContext<Catalog | null | undefined>(undefined)
export const useCatalog = () => useContext(Stocks)
export function CompanyMarks({ active, children }: { active: boolean; children: ReactNode }) {
  const [catalog, setCatalog] = useState<Catalog | null>()
  useEffect(() => {
    if (!active || catalog) return
    // Dane potrafią dojść w środku zdarzenia, gdy ktoś właśnie pisze w wyszukiwarce. Zwykła zmiana stanu
    // dostaje wtedy priorytet tego zdarzenia, rysuje pole ze starą wartością i wpisana litera znika.
    getCatalog()
      .then((loaded) => startTransition(() => setCatalog(loaded)))
      // Keep the initials until the next entry into the panel or ranking.
      .catch(() => startTransition(() => setCatalog(null)))
  }, [active, catalog])
  return <Stocks.Provider value={catalog}>{children}</Stocks.Provider>
}

// Arkusz to 4 x 4 ikonki.
const perRow = 4
// Wersja w jednym pliku ma arkusze w środku.
let inlineSheets: Record<string, string> | null | undefined
export function sheetUrl(sheet: number) {
  if (inlineSheets === undefined) {
    const node = document.getElementById('local-icons')
    inlineSheets = node ? JSON.parse(node.textContent || '{}') : null
  }
  if (inlineSheets) return inlineSheets[sheet]
  const wild = sheet - WILD_ICONS / perRow ** 2
  return wild >= 0 ? `./dzikie/${wild}.webp` : `./ikony/${sheet}.webp${sheet === 0 ? '?v=ef3b55ad' : ''}`
}
const colors = ['#ffc8b4', '#d4c4fc', '#c4e6fa', '#f7aacf', '#d7ec9e', '#b9d1ff']

export function Tile({ icon, id, eager }: { icon: number; id?: string; eager?: boolean }) {
  const url = sheetUrl(Math.floor(icon / perRow ** 2))
  return (
    url && (
      <span className="company-logo" data-stock={id}>
        <img
          alt=""
          decoding="async"
          loading={eager ? 'eager' : 'lazy'}
          src={url}
          style={{
            left: -100 * (icon % perRow) + '%',
            top: -100 * (Math.floor(icon / perRow) % perRow) + '%',
          }}
        />
      </span>
    )
  )
}

// Bez kraju to logo platformy, a bez nazwy puste pole w składzie. Ten sam symbol na dwóch giełdach to dwie różne firmy.
export function Mark({
  name,
  country = '',
  eager,
}: {
  name: string
  country?: string
  // Na ruchomym pasku logo musi być gotowe, zanim wjedzie na ekran.
  eager?: boolean
}) {
  // Po tym znaczniku dymek poznaje, o którą spółkę chodzi.
  const id = country ? country + ':' + name : undefined
  const icon = useCatalog()?.icons.get(country + ':' + name)
  if (!name)
    return (
      <i className="stamp cash" aria-hidden="true">
        <SquareDashed />
      </i>
    )
  if (icon !== undefined && sheetUrl(Math.floor(icon / perRow ** 2)))
    return <Tile icon={icon} id={id} eager={eager} />
  const brand = country ? undefined : marks[name as keyof typeof marks]
  if (brand)
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill={brand.color === '#FFFFFF' || name === 'Kick' || name === 'X' ? 'currentColor' : brand.color}
        aria-hidden="true"
      >
        <path d={brand.d} />
      </svg>
    )
  return (
    <i
      aria-hidden="true"
      className="stamp"
      data-stock={id}
      style={{ background: colors[(name.charCodeAt(0) + name.length) % colors.length] }}
    >
      {name.slice(0, 2).toUpperCase()}
    </i>
  )
}
