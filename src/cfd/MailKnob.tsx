import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { Mail } from 'lucide-react'
import { konto } from '../konto'
import { mail } from './mail'
import { chat } from './talk'
import { tr } from '../lang'

const REST = 60_000

// Ikona prywatnych wiadomości w nagłówku strony. Prowadzi do skrzynki.
export default function MailKnob({
  near,
  here,
  visit,
}: {
  // W grze i w skrzynce wiadomości przychodzą na żywo. Gdzie indziej co minutę, bo łącze liczy się do osób na czacie.
  near: boolean
  here: boolean
  visit: () => void
}): ReactNode {
  const { unread } = useSyncExternalStore(mail.subscribe, mail.view),
    { me } = useSyncExternalStore(konto.subscribe, konto.view)
  useEffect(() => {
    if (near) return chat.run()
    const look = () => {
      if (!document.hidden) void mail.load()
    }
    look()
    const timer = setInterval(look, REST)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [near, me?.id])
  const name = unread ? tr`Wiadomości, nowe: ${unread}` : tr('Wiadomości')
  return (
    <button
      type="button"
      className="cfd-mail"
      aria-label={name}
      title={name}
      aria-current={here ? 'page' : undefined}
      // W otwartej skrzynce wraca do listy rozmów, na telefonie tak samo jak „wstecz” w przeglądarce.
      onClick={here ? () => (history.state?.rozmowa ? history.back() : mail.open()) : visit}
    >
      <Mail />
      {unread > 0 && <i key={unread}>{unread > 99 ? '99+' : unread}</i>}
    </button>
  )
}
