import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Bell,
  BellRing,
  ChartCandlestick,
  Store,
  TrendingUp,
  TriangleAlert,
  Trophy,
  Wifi,
  X,
} from 'lucide-react'
import { GlassNotification, GlassNotificationStack } from '../components/ui/glass-notification'
import { deskOf } from './engine'
import { ago } from './format'
import { Sign } from './Icon'
import { assetOf } from './market'
import { announce, noticesOf, topics, type Notice, type Topic } from './notices'
import './watcher.css'

const icons: Record<Topic, typeof Bell> = {
  trade: ChartCandlestick,
  risk: TriangleAlert,
  alert: BellRing,
  market: Store,
  link: Wifi,
  rank: Trophy,
}
const iconOf = ({ topic, tone }: Notice) => (topic === 'risk' && tone === 'good' ? TrendingUp : icons[topic])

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
  // Znika samo, ale nie wtedy, gdy gracz właśnie je czyta albo jeszcze go nie widział.
  useEffect(() => {
    if (held) return
    const timer = setTimeout(hide, 6500)
    return () => clearTimeout(timer)
  }, [held, notice.id])
  const Icon = iconOf(notice)
  return (
    <GlassNotification
      className={'watch-note ' + notice.tone}
      // Przy pozycji i zleceniu stoi symbol tego, czym gracz handluje.
      sign={
        notice.topic === 'trade' && notice.asset ? (
          <Sign asset={assetOf(notice.asset)} long={notice.long} />
        ) : undefined
      }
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

const onAway = (notify: () => void) => {
  document.addEventListener('visibilitychange', notify)
  return () => document.removeEventListener('visibilitychange', notify)
}
// Miejsce dymków, w najwyższej warstwie przeglądarki. Otwarte okno blokuje wszystko poza sobą, więc dymki
// stają wtedy w nim, a gdy zniknie, wracają na stronę. Mają własny element, bo zamykane okno czyści swoje wnętrze.
function useTop(shown: boolean) {
  const [top] = useState(() => {
    const top = document.createElement('div')
    top.className = 'watch-top'
    top.setAttribute('popover', 'manual')
    return top
  })
  useLayoutEffect(() => {
    document.body.append(top)
    return () => top.remove()
  }, [top])
  useLayoutEffect(() => {
    if (!shown) return
    let host: Element | undefined
    const place = () => {
      const next = [...document.querySelectorAll('dialog:modal')].at(-1) ?? document.body
      if (next === host && top.parentNode === host) return
      host = next
      host.append(top)
      top.showPopover?.()
    }
    place()
    const watcher = new MutationObserver(place)
    watcher.observe(document.body, { subtree: true, childList: true, attributeFilter: ['open'] })
    return () => {
      watcher.disconnect()
      top.hidePopover?.()
    }
  }, [top, shown])
  return top
}

// Powiadomienia zalogowanego gracza, na każdej stronie Bazarka. Poza grą pilnuje też pozycji, zleceń i alarmów.
export default function Watcher({
  nick,
  inside,
  visit,
  warm,
}: {
  nick: string
  // Czy gracz jest teraz w grze.
  inside: boolean
  visit: () => void
  // Wczytuje logo instrumentów, bo na górze strony głównej jeszcze ich nie ma.
  warm: () => void
}): ReactNode {
  const desk = deskOf(nick),
    notices = noticesOf(nick)
  const { shown, far } = useSyncExternalStore(notices.subscribe, notices.view)
  const busy = useSyncExternalStore(desk.subscribe, desk.busy)
  const away = useSyncExternalStore(onAway, () => document.hidden)
  const [open, setOpen] = useState(false)
  const top = useTop(shown.length > 0)
  const go = (notice: Notice) => {
    notices.visit(notice.asset)
    if (!inside) visit()
  }
  useEffect(() => {
    if (!inside && busy) return desk.run(false)
  }, [desk, inside, busy])
  useEffect(() => {
    if (shown.length) warm()
    else setOpen(false)
  }, [shown.length])
  // O tym, co stało się przy schowanej karcie, mówi system, jeśli gracz tego chce.
  const told = useRef(new Set(shown.map((notice) => notice.id)))
  useEffect(() => {
    for (const notice of [...shown].reverse()) {
      if (told.current.has(notice.id)) continue
      told.current.add(notice.id)
      if (away && far) announce(notice, () => go(notice))
    }
  }, [shown])
  return createPortal(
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
          held={open || away}
          hide={() => notices.hide(notice.id)}
          go={() => go(notice)}
        />
      ))}
    </GlassNotificationStack>,
    top,
  )
}
