import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { ask } from '../konto'
import { socialUrl } from './social'
import { tr } from '../lang'

// Profile na platformach, które gracz sam pokazuje.
export function ProfileLinks({ id }: { id?: number }) {
  const [links, setLinks] = useState<{ platform: string; channel: string }[]>([])
  useEffect(() => {
    if (!id) return
    let gone = false
    ask<{ platform: string; channel: string }[]>('cfd/profil/' + id)
      .then(({ data }) => {
        if (!gone && Array.isArray(data)) setLinks(data)
      })
      .catch(() => {})
    return () => {
      gone = true
    }
  }, [id])
  return links.map(({ platform, channel }) => (
    <a
      className="desk-social"
      href={socialUrl(platform, channel)}
      target="_blank"
      rel="noopener noreferrer"
      title={platform === 'YouTube' ? tr('Kanał wskazany przez gracza') : undefined}
      key={platform}
    >
      {tr`${platform === 'YouTube' ? tr('Kanał gracza') : tr('Profil')} na ${platform}`}{' '}
      <ArrowUpRight size={15} />
    </a>
  ))
}
