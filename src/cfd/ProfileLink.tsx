import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { ask } from '../konto'
import { socialUrl } from './social'
import { tr } from '../lang'

export function ProfileLink({ id, platform }: { id?: number; platform: string }) {
  const [link, setLink] = useState<string>()
  useEffect(() => {
    if (!id) return
    let gone = false
    ask<{ platform: string; channel: string } | null>('cfd/profil/' + id)
      .then(({ data }) => {
        if (!gone && data?.platform === platform) setLink(socialUrl(platform, data.channel))
      })
      .catch(() => {})
    return () => {
      gone = true
    }
  }, [id, platform])
  if (!link) return null
  return (
    <a
      className="desk-social"
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      title={platform === 'YouTube' ? tr('Kanał wskazany przez gracza') : undefined}
    >
      {tr`${platform === 'YouTube' ? tr('Kanał gracza') : tr('Profil')} na ${platform}`}{' '}
      <ArrowUpRight size={15} />
    </a>
  )
}
