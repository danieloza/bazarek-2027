import { useState, type CSSProperties, type ReactNode } from 'react'
import { Bell, BellOff, Eraser, MonitorUp } from 'lucide-react'
import { calm } from '../glide'
import { dayName, dayNumber, gain, lately } from './format'
import { Sign, topicIcons, TopicTile } from './Icon'
import { assetOf } from './market'
import { announce, topics, type Box, type Notice, type Notices, type Topic } from './notices'
import './news.css'
import { tr } from '../lang'

export function Switch({
  name,
  icon,
  className = '',
  topic,
  on,
  disabled,
  flip,
}: {
  name: string
  // Znak przed nazwą.
  icon?: ReactNode
  className?: string
  topic?: Topic
  on: boolean
  disabled?: boolean
  flip: () => void
}) {
  return (
    <button
      type="button"
      className={'desk-switch ' + className}
      role="switch"
      data-topic={topic}
      aria-checked={on}
      disabled={disabled}
      onClick={flip}
    >
      {icon}
      <span>{name}</span>
      <i />
    </button>
  )
}

// Dymek od systemu, gdy karta z Bazarkiem jest schowana. Pyta o zgodę dopiero po kliknięciu.
function Far({ notices, box }: { notices: Notices; box: Box }) {
  const [trouble, setTrouble] = useState('')
  if (typeof Notification === 'undefined') return null
  const on = !!box.far && Notification.permission === 'granted'
  const flip = async () => {
    setTrouble('')
    if (on) return notices.reach(false)
    if ((await Notification.requestPermission()) !== 'granted')
      return setTrouble(
        tr('Przeglądarka blokuje powiadomienia tej strony. Odblokujesz je w jej ustawieniach.'),
      )
    // Pierwsze przychodzi od razu, żeby było widać, że działa. Chrome na Androidzie mimo zgody go nie pokaże.
    const works = announce({
      id: 'próba',
      title: tr('Gra CFD'),
      text: tr('Tak dam znać, gdy karta będzie schowana.'),
    })
    if (works) notices.reach(true)
    else setTrouble(tr('Ta przeglądarka nie pokazuje powiadomień poza kartą.'))
  }
  return (
    <>
      <Switch
        name={tr('Na pulpicie, gdy karta jest schowana')}
        className="line"
        icon={<MonitorUp />}
        on={on}
        disabled={!box.on}
        flip={() => void flip()}
      />
      {trouble && <p role="status">{trouble}</p>}
    </>
  )
}

// Co ma się pokazywać na ekranie. Ten sam panel stoi w grze i w dzwonku na reszcie strony.
export function Switches({ notices, box }: { notices: Notices; box: Box }) {
  const names = Object.entries(topics) as [Topic, string][]
  return (
    <div className="desk-switches">
      <Switch
        name={tr('Powiadomienia na ekranie')}
        className="line main"
        icon={box.on ? <Bell /> : <BellOff />}
        on={box.on}
        flip={() => notices.flip()}
      />
      <div>
        {names.map(([topic, name]) => {
          const Icon = topicIcons[topic]
          return (
            <Switch
              key={topic}
              {...{ name, topic }}
              className="tile"
              icon={<Icon />}
              on={box.on && !box.off.includes(topic)}
              disabled={!box.on}
              flip={() => notices.flip(topic)}
            />
          )
        })}
      </div>
      <Far {...{ notices, box }} />
    </div>
  )
}

// Najpierw to, czego gracz jeszcze nie widział, a potem dzień po dniu, od najnowszego.
function groupsOf(list: Notice[], seen: number, now: number) {
  const fresh = list.filter((notice) => notice.got > seen),
    days = new Map<number, Notice[]>()
  for (const notice of list.filter((notice) => notice.got <= seen).sort((a, b) => b.t - a.t)) {
    const day = dayNumber(notice.t)
    days.set(day, [...(days.get(day) ?? []), notice])
  }
  return [
    ...(fresh.length ? [{ name: tr('Nowe'), list: fresh, fresh: true }] : []),
    ...[...days.values()].map((list) => ({ name: dayName(list[0].t, now), list, fresh: false })),
  ]
}

function Line({ notice, now, fresh }: { notice: Notice; now: number; fresh: boolean }) {
  const { asset, topic, long, pnl } = notice
  return (
    <>
      {asset ? <Sign asset={assetOf(asset)} {...{ long, topic }} /> : <TopicTile {...{ topic }} />}
      <span className="news-words">
        <span>
          <b>{notice.title}</b> <time>{lately(notice.t, now, fresh)}</time>
        </span>
        <span>
          <small>{notice.text}</small>{' '}
          {pnl !== undefined && <strong className={pnl < 0 ? 'minus' : 'plus'}>{gain(pnl, 2)}</strong>}
        </span>
      </span>
    </>
  )
}

// Świeca śpi, gdy nic się nie dzieje.
const Nap = () => (
  <svg className="news-nap" viewBox="0 0 120 96" aria-hidden="true">
    <path d="M46 6v84" />
    <rect x="22" y="20" width="48" height="58" rx="13" />
    <path className="eyes" d="M31 47c3 4 9 4 12 0M50 47c3 4 9 4 12 0" />
    <g>
      <path d="M80 34h10L80 46h10" />
      <path d="M97 14h13L97 30h13" />
    </g>
  </svg>
)

// Ostatnie zdarzenia. seen to chwila, do której gracz już czytał, więc nowsze stoją osobno na górze.
export function Feed({
  box,
  seen,
  now,
  pick,
  other,
  clear,
}: {
  box: Box
  seen: number
  now: number
  pick: (asset: string) => void
  // Dokąd prowadzi zdarzenie, które nie dotyczy żadnego instrumentu.
  other?: () => void
  clear: () => void
}) {
  // Wiersze wyjeżdżają w bok, a dopiero potem lista jest pusta.
  const [leaving, setLeaving] = useState(false)
  const sweep = () => {
    if (calm()) return clear()
    setLeaving(true)
    setTimeout(() => {
      setLeaving(false)
      clear()
    }, 420)
  }
  if (!box.list.length)
    return (
      <div className="news-none">
        <Nap />
        <b>{tr('Cisza na rynku')}</b>
        <p>{tr('Tu trafi wszystko, co stanie się na Twoim rachunku.')}</p>
      </div>
    )
  let serial = 0
  return (
    <div className="desk-news" data-leaving={leaving || undefined}>
      {groupsOf(box.list, seen, now).map(({ name, list, fresh }, i) => (
        <section key={name}>
          <header>
            <h3>{name}</h3>
            {!i && (
              <button type="button" onClick={sweep} disabled={leaving}>
                <Eraser /> {tr('Wyczyść')}
              </button>
            )}
          </header>
          <ul aria-label={name}>
            {list.map((notice) => (
              <li
                key={notice.id}
                className={(fresh ? 'fresh ' : '') + notice.tone}
                data-topic={notice.topic}
                // Dalsze wiersze są pod dolną krawędzią, więc nie ma na co czekać.
                style={{ '--i': Math.min(serial++, 9) } as CSSProperties}
              >
                <button
                  type="button"
                  disabled={!notice.asset && !other}
                  onClick={() => (notice.asset ? pick(notice.asset) : other?.())}
                >
                  <Line {...{ notice, now, fresh }} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
