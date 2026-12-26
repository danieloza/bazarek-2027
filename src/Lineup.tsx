import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, Lock, LockKeyhole, Share2 } from 'lucide-react'
import { info, isCash, type Entry } from './model'
import { Mark } from './Mark'
import { TERMS } from './terms'
import { WildMark } from './WildMark'
import { CardFace } from './PlayerCard'
import { seal } from './Rules'
import { entriesOpen, sample } from './stage'
import { TeamFace, teamTone } from './Teams'
import './lineup.css'

const Share = lazy(() => import('./Share'))

const day = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeZone: 'Europe/Warsaw' })

function Ticket({ entry }: { entry: Entry }) {
  return (
    <div className="ticket">
      {entry.picks.map((p, i) => (
        <div key={i}>
          <Mark name={p.symbol} country={p.country} />
          <b>{p.symbol || p.name}</b>
          <span>{!isCash(p) ? p.name : sample ? '0% przez cały rok' : 'Bez spółki'}</span>
          <small>25%</small>
        </div>
      ))}
      {entry.wild && (
        <div>
          <WildMark id={entry.wildId} />
          <b>Dzika karta</b>
          <span>{entry.wild}</span>
          <small>Osobno</small>
        </div>
      )}
      <div>
        <TeamFace team={entry.team} />
        <b>Team</b>
        <span>{entry.team}</span>
        <small />
      </div>
    </div>
  )
}

// Świece, które rozsypują się spod pieczęci. Układ jest stały, więc za każdym razem wygląda tak samo.
const sparks = Array.from({ length: 18 }, (_, i) => {
  const a = ((i * 137.5) % 360) * (Math.PI / 180)
  const far = 130 + ((i * 47) % 120)
  return {
    '--x': Math.round(Math.cos(a) * far) + 'px',
    '--y': Math.round(Math.sin(a) * far) + 'px',
    '--turn': ((i * 71) % 240) - 120 + 'deg',
    '--c': ['#d0ff63', '#ffa1d6', '#d3c8ff', '#a8dcff', '#fff'][i % 5],
  } as CSSProperties
})

// Zatwierdzony skład. Tuż po zatwierdzeniu albo zmianie (fresh) karta wyskakuje na środek i dostaje pieczęć.
// Zmiana składu do końca zapisów jest w panelu gracza i streamera, nie w tym oknie.
export function Locked({
  entry,
  fresh,
  close,
  panel,
}: {
  entry: Entry
  fresh: '' | 'new' | 'change'
  close: () => void
  panel?: () => void
}) {
  const body = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [sharing, share] = useState(false)
  useEffect(() => body.current?.focus({ preventScroll: true }), [])
  return (
    <div
      className={'lineup' + (fresh ? ' fresh' : '')}
      tabIndex={-1}
      ref={body}
      style={{ '--tone': teamTone(entry.team) } as CSSProperties}
    >
      <div className="lineup-stage">
        <div className="lineup-card">
          <div className="me-front" aria-hidden="true">
            <CardFace {...entry} provider={entry.provider ?? ''} />
          </div>
          <span className="lineup-seal" aria-hidden="true">
            {fresh && sparks.map((style, i) => <i key={i} style={style} />)}
            <svg viewBox="0 0 100 100" fill="currentColor">
              <path d={seal} />
            </svg>
            <LockKeyhole />
            <b>Zatwierdzone</b>
          </span>
        </div>
      </div>
      <div className="lineup-head">
        <h2>
          {fresh === 'change'
            ? 'Zmiany zapisane'
            : !fresh
              ? 'Twój skład'
              : sample
                ? 'Wchodzisz do gry'
                : 'Skład gotowy'}
        </h2>
        <p>
          <span className="sr-only">{entry.nick}. </span>
          {entry.lockedAt && <>Zatwierdzono {day.format(new Date(entry.lockedAt))}. </>}
          {sample ? (
            <>
              {entriesOpen()
                ? 'Do końca 30 grudnia zmienisz go w swoim panelu. Potem zostaje na cały sezon.'
                : 'Skład jest zamknięty na cały sezon.'}{' '}
              Wynik liczymy od ceny otwarcia giełd 4&nbsp;stycznia do końca 2027 roku.
            </>
          ) : (
            'Zmienisz go w swoim panelu, kiedy chcesz. Kartę możesz od razu zapisać i pokazać innym.'
          )}
        </p>
      </div>
      <div className="lineup-list">
        <Ticket entry={entry} />
        {entry.reason && <p className="reason">{entry.reason}</p>}
      </div>
      <div className="lineup-go">
        {panel && (
          <>
            <button className="pill lime" ref={trigger} onClick={() => share(true)}>
              <Share2 size={18} /> Udostępnij kartę
            </button>
            <button className="pill soft" onClick={panel}>
              Wejdź do swojego panelu <ArrowRight />
            </button>
          </>
        )}
        <a className={panel ? '' : 'pill lime'} href="#ranking" onClick={close}>
          Zobacz ranking {!panel && <ArrowRight />}
        </a>
      </div>
      {sharing && (
        <Suspense fallback={<span role="status">Przygotowuję kartę…</span>}>
          <Share
            data={{ entry }}
            close={() => {
              share(false)
              requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
            }}
          />
        </Suspense>
      )}
    </div>
  )
}

// Po terminie w trybie pokazowym. Strona dla graczy terminu nie ma.
export function Closed({ close }: { close: () => void }) {
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => body.current?.focus({ preventScroll: true }), [])
  return (
    <div className="summary" tabIndex={-1} ref={body}>
      <small className="kicker">
        <Lock size={15} /> Sezon 2027
      </small>
      <h2>Zapisy zamknięte</h2>
      <p className="sealed">
        Składy można było zatwierdzać i zmieniać do 30 grudnia 2026. Każda spółka startuje od ceny otwarcia
        giełdy 4 stycznia, takiej samej dla wszystkich, żeby szanse były równe.
      </p>
      <a className="pill solid w-full" href="#ranking" onClick={close}>
        Zobacz ranking <ArrowRight />
      </a>
    </div>
  )
}

export function Review({
  entry,
  account,
  reason,
  sure,
  setSure,
}: {
  entry: Entry
  account: ReactNode
  reason: (text: string) => void
  sure: boolean
  setSure: (sure: boolean) => void
}) {
  const [details, setDetails] = useState(!!entry.reason)
  return (
    <div className="review">
      <div>
        <Ticket entry={entry} />
        <button className="why" onClick={() => setDetails(!details)} aria-expanded={details}>
          {details ? '− Ukryj' : '+ Dodaj'} uzasadnienie (opcjonalne)
        </button>
        {details && (
          <textarea
            placeholder="Dlaczego właśnie te spółki?"
            aria-label="Uzasadnienie"
            maxLength={360}
            defaultValue={entry.reason}
            onChange={(e) => reason(e.target.value)}
          />
        )}
        <p className="fine">{info}</p>
      </div>
      <div>
        {account}
        <div className="vow">
          <h3>
            <Lock size={19} /> {sample ? 'Zmiany do 30 grudnia' : 'Zapis w tej przeglądarce'}
          </h3>
          <p>
            {sample
              ? 'Do końca 30 grudnia możesz zmienić spółki, dziką kartę i team. Potem skład zostaje na cały rok. Każda spółka startuje od ceny otwarcia giełdy 4 stycznia 2027, takiej samej dla wszystkich graczy.'
              : 'Spółki, dziką kartę i team zmienisz potem w swoim panelu, kiedy chcesz. Nick i konto zostają.'}
          </p>
          <label>
            <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
            <span>
              {sample ? (
                'Rozumiem zasady gry. Po 30 grudnia tego wyboru nie da się już zmienić.'
              ) : (
                <>
                  Znam{' '}
                  <a href={TERMS} target="_blank">
                    regulamin
                  </a>{' '}
                  i wiem, że to zabawa bez wyników i nagród.
                </>
              )}
            </span>
          </label>
        </div>
      </div>
    </div>
  )
}
