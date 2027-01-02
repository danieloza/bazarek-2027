import {
  ArrowDown,
  ArrowUp,
  Atom,
  Bell,
  Bot,
  Building2,
  Candy,
  ChartCandlestick,
  Dna,
  Droplet,
  Factory,
  Fuel,
  Globe,
  HeartPulse,
  Landmark,
  Leaf,
  LockKeyhole,
  Pickaxe,
  Plane,
  Rocket,
  ScrollText,
  Shield,
  ShoppingBasket,
  Sparkles,
  Sprout,
  Store,
  TriangleAlert,
  Trophy,
  Wheat,
  Wifi,
  Wind,
} from 'lucide-react'
import { countryName, Flag } from '../countries'
import { WildMark } from '../WildMark'
import type { Asset } from './market'
import type { Topic } from './notices'
import './icon.css'

// Znaki funduszy i towarów, które nie mają ani logo, ani flagi.
const glyphs: Record<string, typeof Bell> = {
  ...{ globe: Globe, wifi: Wifi, rocket: Rocket, sparkles: Sparkles, fuel: Fuel, bank: Landmark },
  ...{ heart: HeartPulse, dna: Dna, building: Building2, shield: Shield, lock: LockKeyhole, bot: Bot },
  ...{ atom: Atom, wind: Wind, plane: Plane, pickaxe: Pickaxe, scroll: ScrollText, sprout: Sprout },
  ...{ wheat: Wheat, candy: Candy, leaf: Leaf, factory: Factory, basket: ShoppingBasket },
}
// flag: na liście mała flaga w rogu mówi, że spółka jest z innego kraju niż Polska i Stany.
export function Icon({ asset, flag = false }: { asset: Asset; flag?: boolean }) {
  if (flag && asset.land)
    return (
      <span className="desk-abroad" title={countryName(asset.land)}>
        <Icon asset={asset} />
        <Flag code={asset.land} />
      </span>
    )
  if (asset.icon === 'oil')
    return (
      <i aria-hidden="true" className="stamp desk-oil">
        <Droplet />
      </i>
    )
  if (asset.icon.startsWith('glyph:')) {
    const Glyph = glyphs[asset.icon.slice(6)]
    return (
      <i aria-hidden="true" className="stamp desk-glyph">
        <Glyph />
      </i>
    )
  }
  if (/^[A-Z]{2}(,[A-Z]{2})?$/.test(asset.icon))
    return (
      <span className="desk-flags" aria-hidden="true">
        {asset.icon.split(',').map((code) => (
          <Flag key={code} code={code} />
        ))}
      </span>
    )
  return <WildMark id={asset.icon} />
}
export const topicIcons: Record<Topic, typeof Bell> = {
  trade: ChartCandlestick,
  risk: TriangleAlert,
  alert: Bell,
  market: Store,
  link: Wifi,
  rank: Trophy,
}
// Znak rodzaju powiadomienia, gdy nie dotyczy ono żadnego instrumentu.
export const TopicTile = ({ topic }: { topic: Topic }) => {
  const Icon = topicIcons[topic]
  return (
    <i className="topic-tile" data-topic={topic} aria-hidden="true">
      <Icon />
    </i>
  )
}
// Symbol instrumentu z powiadomienia. W rogu ma strzałkę: w górę przy longu, w dół przy shorcie, a przy alarmie
// i ostrzeżeniu znak ich rodzaju.
export const Sign = ({ asset, long, topic = 'trade' }: { asset: Asset; long?: boolean; topic?: Topic }) => {
  const Badge = topic !== 'trade' ? topicIcons[topic] : long ? ArrowUp : ArrowDown
  return (
    <span
      className="news-sign"
      data-way={long === undefined ? undefined : long ? 'long' : 'short'}
      data-topic={topic}
    >
      <Icon asset={asset} />
      {(topic !== 'trade' || long !== undefined) && (
        <b aria-hidden="true">
          <Badge />
        </b>
      )}
    </span>
  )
}
export const toned = (n: number) => (n < 0 ? 'minus' : n > 0 ? 'plus' : undefined)
