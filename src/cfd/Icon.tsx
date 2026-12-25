import { Droplet } from 'lucide-react'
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
export const toned = (n: number) => (n < 0 ? 'minus' : n > 0 ? 'plus' : undefined)
