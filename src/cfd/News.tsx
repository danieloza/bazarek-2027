import { useState, type ReactNode } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { ago } from './format'
import { Sign } from './Icon'
import { assetOf } from './market'
import { announce, topics, type Box, type Notices, type Topic } from './notices'
import './news.css'

export function Switch({
  name,
  icon,
  on,
  disabled,
  flip,
}: {
  name: string
  // Ma ją tylko główny przełącznik.
  icon?: ReactNode
  on: boolean
  disabled?: boolean
  flip: () => void
}) {
  return (
    <button
      type="button"
      className={'desk-switch' + (icon ? ' main' : '')}
      role="switch"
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
      return setTrouble('Przeglądarka blokuje powiadomienia tej strony. Odblokujesz je w jej ustawieniach.')
    // Pierwsze przychodzi od razu, żeby było widać, że działa. Chrome na Androidzie mimo zgody go nie pokaże.
    const works = announce({
      id: 'próba',
      title: 'Gra CFD',
      text: 'Tak dam znać, gdy karta będzie schowana.',
    })
    if (works) notices.reach(true)
    else setTrouble('Ta przeglądarka nie pokazuje powiadomień poza kartą.')
  }
  return (
    <>
      <Switch
        name="Na pulpicie, gdy karta jest schowana"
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
        name="Powiadomienia na ekranie"
        icon={box.on ? <Bell /> : <BellOff />}
        on={box.on}
        flip={() => notices.flip()}
      />
      {names.map(([topic, name]) => (
        <Switch
          key={topic}
          name={name}
          on={box.on && !box.off.includes(topic)}
          disabled={!box.on}
          flip={() => notices.flip(topic)}
        />
      ))}
      <Far {...{ notices, box }} />
    </div>
  )
}

// Ostatnie zdarzenia. seen to chwila, do której gracz już czytał, więc nowsze mają kropkę.
export function Feed({
  box,
  seen,
  now,
  pick,
  other,
}: {
  box: Box
  seen: number
  now: number
  pick: (asset: string) => void
  // Dokąd prowadzi zdarzenie, które nie dotyczy żadnego instrumentu.
  other?: () => void
}) {
  if (!box.list.length)
    return <p className="desk-empty">Puste pole. Tu trafi wszystko, co stanie się na Twoim rachunku.</p>
  return (
    <ul className="desk-news">
      {box.list.map((notice) => (
        <li key={notice.id} className={notice.tone + (notice.got > seen ? ' fresh' : '')}>
          <button
            type="button"
            disabled={!notice.asset && !other}
            onClick={() => (notice.asset ? pick(notice.asset) : other?.())}
          >
            {notice.asset ? <Sign asset={assetOf(notice.asset)} long={notice.long} /> : <Bell />}
            <span>
              <b>{notice.title}</b>
              <small>{notice.text}</small>
            </span>
            <time>{ago(now - notice.t)}</time>
          </button>
        </li>
      ))}
    </ul>
  )
}
