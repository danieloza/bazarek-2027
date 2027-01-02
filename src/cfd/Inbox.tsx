import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react'
import { ArrowLeft, Settings } from 'lucide-react'
import { konto } from '../konto'
import { From } from './Board'
import { useKeys } from './keys'
import { useAccount } from './Line'
import { useArrival } from './Loading'
import { readLook } from './look'
import { mail, type Pal } from './mail'
import { Finder, Missed, Talk, useMail, useNote, When } from './Private'
import { Setup } from './Setup'
import { chat } from './talk'
import { Called, ThreadMenu } from './Thread'
import type { Face } from './wire'
import './inbox.css'
import { tr } from '../lang'

const slim = matchMedia('(max-width: 819px)')
const onSlim = (notify: () => void) => {
  slim.addEventListener('change', notify)
  return () => slim.removeEventListener('change', notify)
}
// Każdy rozmówca ma swój kolor: na liście, w nagłówku rozmowy i w dymkach.
const tones = ['#d0ff63', '#d3c8ff', '#ffa1d6', '#a8dcff']
const toned = ({ id = 1 }: Pal) => ({ '--tone': tones[id % tones.length] }) as CSSProperties
const Tile = ({ who }: { who: Pal }) => (
  <span className="inbox-tile" style={toned(who)} aria-hidden="true">
    {[...who.nick][0]?.toUpperCase()}
  </span>
)

// Dwa dymki, w których zamiast słów stoją świece.
const sticks = [
  [54, 74, 96, 60, 108],
  [92, 58, 84, 46, 98],
  [130, 66, 80, 54, 92],
  [168, 42, 70, 32, 82],
  [206, 30, 50, 20, 62],
]
const Bubbles = () => (
  <svg viewBox="0 0 440 250" aria-hidden="true">
    <g>
      <path
        fill="#ffa1d6"
        d="M30 0h206a30 30 0 0 1 30 30v72a30 30 0 0 1-30 30H8a8 8 0 0 1-8-8V30A30 30 0 0 1 30 0Z"
      />
      {sticks.map(([x, top, bottom, high, low]) => (
        <path key={x} stroke="#101015" strokeWidth="4" d={`M${x} ${high}V${low}`} />
      ))}
      {sticks.map(([x, top, bottom]) => (
        <rect key={x} x={x - 9} y={top} width="18" height={bottom - top} rx="4" fill="#101015" />
      ))}
    </g>
    <g>
      <path
        fill="#101015"
        d="M244 146h166a30 30 0 0 1 30 30v66a8 8 0 0 1-8 8H244a30 30 0 0 1-30-30v-44a30 30 0 0 1 30-30Z"
      />
      <circle cx="288" cy="198" r="11" fill="#d0ff63" />
      <circle cx="327" cy="198" r="11" fill="#d0ff63" />
      <circle cx="366" cy="198" r="11" fill="#d0ff63" />
    </g>
  </svg>
)

// Rozmowa i ustawienia na telefonie zakrywają listę, więc „wstecz” w przeglądarce wraca do listy, a nie od razu do gry.
const deep = () => !!history.state?.rozmowa
function useDepth(narrow: boolean, talking: boolean) {
  useEffect(() => {
    if (deep() && !mail.view().pal && !mail.view().setup) history.replaceState(null, '')
    const follow = () => {
      if (!deep()) mail.open()
    }
    addEventListener('popstate', follow)
    return () => removeEventListener('popstate', follow)
  }, [])
  useEffect(() => {
    if (narrow && talking && !deep()) history.pushState({ rozmowa: true }, '')
  }, [narrow, talking])
}

// Skrzynka z prywatnymi wiadomościami na cały ekran: po lewej rozmowy, po prawej ta otwarta.
export function Inbox({ nick, leave }: { nick: string; leave: () => void }) {
  const { threads, pal, unread, kto, setup, failed } = useSyncExternalStore(mail.subscribe, mail.view),
    { me } = useSyncExternalStore(konto.subscribe, konto.view),
    narrow = useSyncExternalStore(onSlim, () => slim.matches),
    { view } = useAccount(nick)
  const box = useRef<HTMLElement>(null),
    last = useRef<number>(undefined)
  const arriving = useArrival(false),
    [note, setNote] = useNote(),
    back = () => (deep() ? history.back() : mail.open())
  useEffect(() => chat.run(), [me?.id])
  useMail(true)
  useEffect(() => () => mail.open(), [])
  useKeys(box, narrow)
  useDepth(narrow, !!pal || setup)
  // Zamknięte ustawienia oddają fokus przyciskowi, który je otworzył.
  const tuned = useRef(false)
  useEffect(() => {
    const closed = tuned.current && !setup && !pal
    tuned.current = setup
    if (!closed) return
    // Przeglądarka po „wstecz” sama zdejmuje fokus, więc wraca on dopiero w następnej klatce.
    const frame = requestAnimationFrame(() =>
      box.current?.querySelector<HTMLElement>('.inbox-gear')?.focus({ preventScroll: true }),
    )
    return () => cancelAnimationFrame(frame)
  }, [setup])
  // Po powrocie do listy zaznaczona zostaje rozmowa, z której gracz wyszedł.
  useEffect(() => {
    if (pal) last.current = pal.id
    if (pal || !last.current || !narrow) return
    const frame = requestAnimationFrame(() =>
      box.current?.querySelector<HTMLElement>(`[data-who='${last.current}']`)?.focus({ preventScroll: true }),
    )
    return () => cancelAnimationFrame(frame)
  }, [pal])
  const people = new Map<number, Face>()
  for (const { id, nick, platform = '' } of [...view.rows, ...view.outside])
    if (id && id !== me?.id) people.set(id, { id, nick, platform })
  const ranked = [...people.values()].slice(0, 6)
  for (const { who } of threads ?? []) people.set(who.id, who)
  const empty = threads?.length === 0
  return (
    <main
      id="skrzynka"
      ref={box}
      className={'desk inbox' + (arriving ? ' arriving' : '')}
      data-talking={pal || setup ? '' : undefined}
      style={{ '--zoom': readLook().size } as CSSProperties}
    >
      <header className="inbox-top">
        <h1>{tr('Skrzynka')}</h1>
        <Missed key={unread} n={unread} />
        <button
          type="button"
          className="pill inbox-gear"
          aria-label={tr('Ustawienia wiadomości')}
          aria-pressed={setup}
          onClick={() => (setup ? back() : mail.tune(true))}
        >
          <Settings /> {tr('Ustawienia')}
        </button>
        <button type="button" className="pill lime" onClick={leave}>
          <ArrowLeft /> {tr('Wróć do gry')}
        </button>
      </header>
      <div className="inbox-room">
        <div className="inbox-list" aria-busy={!threads && !failed}>
          <Finder players={[...people.values()]} />
          <p className="mail-note" role="status">
            {note}
          </p>
          {kto === 'nikt' && (
            <div className="inbox-shut">
              <p>{tr('Nie przyjmujesz teraz wiadomości.')}</p>
              <button type="button" onClick={() => void mail.door('wszyscy')}>
                {tr('Przyjmuj znowu')}
              </button>
            </div>
          )}
          {failed && !threads && (
            <p className="chat-empty" role="alert">
              {tr('Serwer nie odpowiada. Rozmowy pojawią się, gdy wróci.')}
            </p>
          )}
          {!!threads?.length && (
            <ul aria-label={tr('Rozmowy')}>
              {threads.map(({ who, last, unread, mute }) => (
                <li key={who.id} style={toned(who)} data-mute={mute || undefined}>
                  <button
                    type="button"
                    data-who={who.id}
                    data-unread={unread > 0 || undefined}
                    aria-current={who.id === pal?.id || undefined}
                    onClick={() => who.id !== pal?.id && mail.open(who)}
                  >
                    <Tile who={who} />
                    <b className="mail-name">
                      <Called who={who} mute={mute} />
                    </b>
                    <When t={last.t} />
                    <span>
                      {last.from.id === who.id ? '' : tr('Ty') + ': '}
                      {last.text}
                    </span>
                    <Missed n={unread} />
                  </button>
                  <ThreadMenu
                    row
                    who={who}
                    say={setNote}
                    gone={() => {
                      if (pal?.id === who.id) mail.open()
                      box.current?.querySelector<HTMLElement>('[data-who]')?.focus({ preventScroll: true })
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
        {pal ? (
          <div className="inbox-talk" style={toned(pal)}>
            <Talk key={pal.id ?? pal.nick} pal={pal} still={narrow} back={back} />
          </div>
        ) : setup ? (
          <div className="inbox-talk inbox-setup">
            <Setup back={back} />
          </div>
        ) : (
          threads &&
          (empty || !narrow) && (
            <div className="inbox-blank">
              <Bubbles />
              <h2>{empty ? tr('Cicho tu') : tr('Wybierz rozmowę')}</h2>
              <p>
                {empty && tr('Nikt jeszcze nie napisał.') + ' '}
                {ranked.length
                  ? tr('Nową rozmowę zaczniesz, gdy wpiszesz nick gracza albo wybierzesz kogoś z rankingu.')
                  : tr('Nową rozmowę zaczniesz, gdy wpiszesz nick gracza.')}{' '}
                {tr('Widzicie ją tylko Wy dwoje.')}
              </p>
              {ranked.length > 0 && (
                <ul aria-label={tr('Gracze z rankingu')}>
                  {ranked.map((who) => (
                    <li key={who.id}>
                      <button type="button" onClick={() => mail.open(who)}>
                        <Tile who={who} />
                        {who.nick}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        )}
      </div>
    </main>
  )
}
