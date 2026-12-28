import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { ask } from '../konto'
import { socialUrl } from './social'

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
      title={platform === 'YouTube' ? 'Kanał wskazany przez gracza' : undefined}
    >
      {platform === 'YouTube' ? 'Kanał gracza' : 'Profil'} na {platform} <ArrowUpRight size={15} />
    </a>
  )
}
