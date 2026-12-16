import { House, Layers, Star } from 'lucide-react'
import { Mark, Tile, useCatalog } from './Mark'
import { counterStrike } from './glyphs'

const CounterStrike = () => (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <path d={counterStrike} />
  </svg>
)

const metals: Record<string, string> = {
  Au: '#f5c542',
  Ag: '#cfd3dc',
  Pt: '#dfe6ea',
  Pd: '#c9c2d8',
  Rh: '#b9cde0',
  Cu: '#e39a6b',
}
const kinds = {
  city: [House, '#d3c8ff'],
  card: [Layers, '#ffa1d6'],
  skin: [CounterStrike, '#a8dcff'],
} as const

// id ma postać „kraj:symbol”, np. crypto:BTC albo metal:Au.
export function WildMark({ id }: { id?: string }) {
  const icons = useCatalog()?.icons
  const at = id?.indexOf(':') ?? -1
  if (!id || at < 0) return <Star size={19} />
  const kind = id.slice(0, at)
  const symbol = id.slice(at + 1)
  if (kind === 'metal')
    return (
      <i aria-hidden="true" className="stamp" style={{ background: metals[symbol] }}>
        {symbol}
      </i>
    )
  if (kind in kinds) {
    const picture = icons?.get(id)
    if (picture !== undefined) return <Tile icon={picture} />
    const [Icon, background] = kinds[kind as keyof typeof kinds]
    return (
      <i aria-hidden="true" className="stamp" style={{ background }}>
        <Icon />
      </i>
    )
  }
  return <Mark name={symbol} country={kind} />
}
