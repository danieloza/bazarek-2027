import { ArrowDown, ArrowUp, Droplet } from 'lucide-react'
import { Flag } from '../countries'
import { WildMark } from '../WildMark'
import type { Asset } from './market'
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
// Symbol instrumentu z powiadomienia i strzałka: w górę przy longu, w dół przy shorcie.
export const Sign = ({ asset, long }: { asset: Asset; long?: boolean }) => (
  <span className="news-sign" data-way={long === undefined ? undefined : long ? 'long' : 'short'}>
    <Icon asset={asset} />
    {long !== undefined && <b aria-hidden="true">{long ? <ArrowUp /> : <ArrowDown />}</b>}
  </span>
)
export const toned = (n: number) => (n < 0 ? 'minus' : n > 0 ? 'plus' : undefined)
