import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Bell,
  BellRing,
  Briefcase,
  CircleHelp,
  CircleUserRound,
  Clock3,
  GraduationCap,
  House,
  LogOut,
  MessageCircle,
  NotebookPen,
  Pin,
  PinOff,
  Settings,
  Trophy,
  Wifi,
  WifiOff,
} from 'lucide-react'
import type { View } from './engine'
import { offline } from './feed'

// Stan połączenia: internet w przeglądarce i oba źródła kursów.
export function useLink({
  feed,
  shares,
  delay,
  server,
}: Pick<View, 'feed' | 'shares' | 'delay'> & Partial<Pick<View, 'server'>>) {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const check = () => setOnline(navigator.onLine)
    addEventListener('online', check)
    addEventListener('offline', check)
    return () => {
      removeEventListener('online', check)
      removeEventListener('offline', check)
    }
  }, [])
  if (offline) return { tone: 'bad', text: 'Kopia bez internetu', short: 'offline' }
  if (!online) return { tone: 'bad', text: 'Brak internetu', short: 'offline' }
  if (server === 'off') return { tone: 'bad', text: 'Serwer gry nie odpowiada', short: 'przerwa' }
  if (feed === 'off') return { tone: 'bad', text: 'Giełda Kraken nie odpowiada', short: 'przerwa' }
  if (shares === 'off') return { tone: 'bad', text: 'Yahoo Finance nie odpowiada', short: 'przerwa' }
  if (server === 'wait') return { tone: 'wait', text: 'Łączę się z serwerem gry', short: 'łączę się' }
  if (feed === 'wait' || shares === 'wait')
    return { tone: 'wait', text: 'Łączę się z giełdą', short: 'łączę się' }
  return {
    tone: 'good',
    text: delay === undefined ? 'Połączono z giełdą' : `Połączono, ${delay} ms`,
    short: delay === undefined ? 'online' : `${delay} ms`,
  }
}
export type Link = ReturnType<typeof useLink>
export const Signal = ({ link }: { link: Link }) => (link.tone === 'bad' ? <WifiOff /> : <Wifi />)

export type Drawer = 'journal' | 'alarms' | 'news' | 'hours'
const drawers = new Set<Goal>(['journal', 'alarms', 'news', 'hours'])
export type Goal =
  'start' | 'mine' | 'rank' | 'drill' | 'about' | 'tour' | 'look' | 'account' | 'logout' | Drawer

// Boczny pasek. Na komputerze zwija się do ikon, a na mniejszym ekranie otwiera się z przycisku „Menu gry”.
export function Rail({
  go,
  drawer,
  link,
  news,
  alarms,
  pinned,
  pin,
  guest = false,
  sheet = false,
}: {
  go: (goal: Goal) => void
  drawer: Drawer | ''
  link: Link
  // Ile jest nieprzeczytanych powiadomień i czekających alarmów.
  news: number
  alarms: number
  pinned: boolean
  pin: () => void
  // Gra bez konta, na stronie, na której można je mieć.
  guest?: boolean
  sheet?: boolean
}) {
  const [open, setOpen] = useState(false)
  const nav = useRef<HTMLElement>(null)
  const item = (goal: Goal, icon: ReactNode, text: string, count = 0) => (
    <button
      type="button"
      key={goal}
      aria-label={count ? `${text}: ${count}` : text}
      aria-expanded={drawers.has(goal) ? drawer === goal : undefined}
      data-goal={goal}
      onClick={() => {
        // Po wyborze pasek zwija się od razu, a nie dopiero, gdy kursor z niego zjedzie.
        if (!pinned) setOpen(false)
        go(goal)
      }}
    >
      {icon}
      <span>{text}</span>
      {count > 0 && <i>{count > 99 ? '99+' : count}</i>}
    </button>
  )
  return (
    <nav
      ref={nav}
      className={'desk-rail' + (sheet ? ' pocket' : '') + (open || pinned || sheet ? ' open' : '')}
      aria-label="Menu gry"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      // Klawiszem Tab pasek się rozwija. Gdy fokus tylko wraca tu z zamkniętego panelu, zostaje zwinięty.
      onKeyUp={(e) => e.key === 'Tab' && setOpen(true)}
      onBlur={(e) => !nav.current?.contains(e.relatedTarget) && setOpen(false)}
    >
      <div>
        {item('start', <House />, 'Start')}
        {item('mine', <Briefcase />, 'Moje pozycje')}
        {item('rank', <Trophy />, 'Ranking')}
        {item('journal', <NotebookPen />, 'Dziennik')}
        {item('drill', <GraduationCap />, 'Trening na historii')}
        <hr />
        {item('alarms', <BellRing />, 'Alarmy cenowe', alarms)}
        {item('news', <Bell />, 'Powiadomienia', news)}
        {item('hours', <Clock3 />, 'Godziny rynków')}
        {item('about', <CircleHelp />, 'Jak to działa')}
        {item('tour', <MessageCircle />, 'Samouczek')}
        <hr />
        {item('look', <Settings />, 'Ustawienia')}
        {item('account', <CircleUserRound />, guest ? 'Zaloguj się' : 'Moje konto')}
        <p className={'desk-link-state ' + link.tone}>
          <Signal link={link} />
          <span>{link.text}</span>
        </p>
        {!guest && item('logout', <LogOut />, 'Wyloguj')}
        {!sheet && (
          <button
            type="button"
            className="desk-pinned"
            aria-pressed={pinned}
            aria-label="Zablokuj pasek"
            onClick={pin}
          >
            {pinned ? <PinOff /> : <Pin />}
            <span>{pinned ? 'Zwijaj pasek' : 'Zablokuj pasek'}</span>
          </button>
        )}
      </div>
    </nav>
  )
}
