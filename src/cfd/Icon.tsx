import {
  ArrowDown,
  ArrowUp,
  Bell,
  ChartCandlestick,
  Droplet,
  Store,
  TriangleAlert,
  Trophy,
  Wifi,
} from 'lucide-react'
import { Flag } from '../countries'
import { WildMark } from '../WildMark'
import type { Asset } from './market'
import type { Topic } from './notices'
import './icon.css'

export function Icon({ asset }: { asset: Asset }) {
  if (asset.icon === 'oil')
    return (
      <i aria-hidden="true" className="stamp desk-oil">
        <Droplet />
      </i>
    )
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
