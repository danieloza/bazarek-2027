import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Bell, BellRing, ChartCandlestick, Store, Trophy, Wifi, X } from 'lucide-react'
import { GlassNotification, GlassNotificationStack } from '../components/ui/glass-notification'
import { deskOf } from './engine'
import { ago } from './format'
import { noticesOf, topics, type Notice, type Topic } from './notices'
import './watcher.css'

const icons: Record<Topic, typeof Bell> = {
  trade: ChartCandlestick,
  alert: BellRing,
  market: Store,
  link: Wifi,
  rank: Trophy,
}

function Note({
  notice,
  held,
  hide,
  go,
}: {
  notice: Notice
  held: boolean
  hide: () => void
  go: () => void
}) {
  // Znika samo, ale nie wtedy, gdy gracz właśnie je czyta.
  useEffect(() => {
    if (held) return
    const timer = setTimeout(hide, 6500)
    return () => clearTimeout(timer)
  }, [held, notice.id])
  const Icon = icons[notice.topic]
  return (
    <GlassNotification
      className={'watch-note ' + notice.tone}
      icon={
        <i data-topic={notice.topic}>
          <Icon />
        </i>
      }
      app={topics[notice.topic]}
      time={ago(Date.now() - notice.t)}
      title={
        <button type="button" onClick={go}>
          {notice.title}
        </button>
      }
      action={
        <button type="button" className="shut" aria-label="Zamknij powiadomienie" onClick={hide}>
          <X />
        </button>
      }
    >
      {notice.text}
    </GlassNotification>
  )
}

// Powiadomienia zalogowanego gracza, na każdej stronie Bazarka. Poza grą pilnuje też pozycji, zleceń i alarmów.
export default function Watcher({
  nick,
  inside,
  visit,
}: {
  nick: string
  // Czy gracz jest teraz w grze.
  inside: boolean
  visit: () => void
}): ReactNode {
  const desk = deskOf(nick),
    notices = noticesOf(nick)
  const { shown } = useSyncExternalStore(notices.subscribe, notices.view)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!inside && desk.busy()) return desk.run(false)
  }, [desk, inside])
  useEffect(() => {
    if (!shown.length) setOpen(false)
  }, [shown.length])
  return (
    <GlassNotificationStack
      open={open}
      className="watch-stack"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(false)}
      onPointerDown={(e) => e.pointerType !== 'mouse' && setOpen(true)}
      onFocus={(e) => e.target.matches(':focus-visible') && setOpen(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      {shown.map((notice) => (
        <Note
          key={notice.id}
          notice={notice}
          held={open}
          hide={() => notices.hide(notice.id)}
          go={() => {
            notices.visit(notice.asset)
            if (!inside) visit()
          }}
        />
      ))}
    </GlassNotificationStack>
  )
}
