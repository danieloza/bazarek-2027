import { lazy, Suspense, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { LogOut, RotateCw, Share2 } from 'lucide-react'
import type { Account } from './account'
import { live } from './konto'
import { Mark } from './Mark'
import { AccountMark } from './StreamerLogin'
import type { Stock } from './model'
import { Mystery, teamPhoto } from './Teams'
import { WildMark } from './WildMark'

import type { CardData } from './cardImage'
const Share = lazy(() => import('./Share'))
const day = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeZone: 'Europe/Warsaw' })

type Face = {
  nick: string
  team: string
  picks: Stock[]
  wild: string
  wildId?: string
  provider: string
  // Sezon trwa, a gracz nie zatwierdził składu na czas.
  stands?: boolean
}
// Przód karty. Ten sam w panelu i w oknie zaraz po zatwierdzeniu składu.
export function CardFace({ nick, team, picks, wild, wildId, provider, stands }: Face) {
  const local = picks.filter((p) => p.country === 'PL')
  const world = picks.filter((p) => p.country !== 'PL')
  const slots = [local[0], local[1], world[0], world[1]]
  const photo = teamPhoto(team)
  return (
    <>
      <span className="me-card-head">
        Bazarek 2027
        <AccountMark provider={provider} />
      </span>
      <span className="me-art" aria-hidden="true">
        {photo ? <img src={photo} alt="" draggable={false} /> : <Mystery />}
      </span>
      <div className="me-plate">
        <b style={{ '--len': Math.max(8, nick.length) } as CSSProperties}>{nick}</b>
        <small>{team ? 'Team ' + team : stands ? 'Na trybunach' : 'Team do wyboru'}</small>
        <span className="me-slots">
          {slots.map((s, i) =>
            s ? (
              <Mark key={i} name={s.symbol} country={s.country} />
            ) : (
              <i key={i} className="me-empty" aria-hidden="true">
                ?
              </i>
            ),
          )}
          <span className={'me-slot-wild' + (wild ? '' : ' off')} title={wild || undefined}>
            <WildMark id={wild ? wildId : undefined} />
          </span>
        </span>
      </div>
      <i className="me-foil" aria-hidden="true" />
    </>
  )
}

// Karta kolekcjonerska gracza. Wypełnia się razem ze składem, a z tyłu ma dane konta.
export function PlayerCard({
  nick,
  team,
  picks,
  wild,
  wildId,
  provider,
  account,
  lockedAt,
  share,
  stands = false,
  logout,
}: Face & {
  account: Account | null
  lockedAt?: string
  share?: CardData
  logout: () => void
}) {
  const [sharing, setSharing] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const [turned, turn] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  // Karta pochyla się za myszką, a folia łapie światło po tej samej stronie.
  const lean = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !card.current) return
    const box = card.current.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width
    const y = (e.clientY - box.top) / box.height
    const set = (name: string, value: string) => card.current!.style.setProperty(name, value)
    set('--rx', (0.5 - y) * 18 + 'deg')
    set('--ry', (x - 0.5) * 22 + 'deg')
    set('--mx', x * 100 + '%')
    set('--my', y * 100 + '%')
  }
  const rest = () => {
    for (const name of ['--rx', '--ry', '--mx', '--my']) card.current?.style.removeProperty(name)
  }
  const rows = [
    ['Konto', provider],
    ['Założone', account?.since ? day.format(new Date(account.since)) : ''],
    [
      'Skład',
      lockedAt
        ? 'zatwierdzony ' + day.format(new Date(lockedAt))
        : stands
          ? 'bez składu w sezonie 2027'
          : 'jeszcze nie zatwierdzony',
    ],
    ['Team', team],
  ].filter(([, value]) => value)
  return (
    <div className="me-card">
      <div
        className={'me-card-in' + (turned ? ' turned' : '')}
        ref={card}
        onPointerMove={lean}
        onPointerLeave={rest}
      >
        <div
          className="me-front"
          inert={turned}
          onClick={(e) => {
            // Dotknięcie logo otwiera dymek spółki, a nie tył karty.
            if (!(e.target as Element).closest('[data-stock]')) turn(true)
          }}
        >
          <CardFace {...{ nick, team, picks, wild, wildId, provider, stands }} />
        </div>
        <div className="me-back" inert={!turned}>
          <h3>Twoje konto</h3>
          <dl>
            {rows.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p>
            {provider === 'E-mail'
              ? 'Wracaj przez link w wiadomości.'
              : 'Konto jest jedno i zostaje przy tej platformie.'}{' '}
            {live ? 'Skład jest tylko w tej przeglądarce.' : 'Dane są tylko w tej przeglądarce.'}
          </p>
          <button type="button" className="pill" onClick={logout}>
            <LogOut /> Wyloguj
          </button>
        </div>
      </div>
      <button type="button" className="me-turn" aria-pressed={turned} onClick={() => turn(!turned)}>
        <RotateCw size={16} /> {turned ? 'Pokaż kartę' : 'Dane konta'}
      </button>
      {share && (
        <button className="me-share pill" ref={trigger} onClick={() => setSharing(true)}>
          <Share2 size={16} />
          Udostępnij kartę
        </button>
      )}
      {share && sharing && (
        <Suspense fallback={<span role="status">Przygotowuję kartę…</span>}>
          <Share
            data={share}
            close={() => {
              setSharing(false)
              requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
