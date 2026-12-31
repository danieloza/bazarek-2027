import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  ArrowLeft,
  Flag,
  SendHorizontal,
  Settings,
  Smile,
  UserRound,
  UserRoundCheck,
  UserRoundX,
} from 'lucide-react'
import { fold } from '../names'
import { From } from './Board'
import { clock, dayName } from './format'
import { mail, type Pal } from './mail'
import { Item, Menu } from './Pop'
import { insertAt, Smiles } from './Smiles'
import { inkOf, LONG, why } from './speech'
import type { Face, Letter } from './wire'
import { Words } from './Words'
import { tr } from '../lang'

type Side = {
  // Czy okno czatu jest rozwinięte.
  open: boolean
  // Gracze tej rundy i czatu, do podpowiedzi.
  players: Face[]
  back: () => void
  show?: (nick: string) => void
}
// Dopóki rozmowy są na ekranie, lista jest świeża, a nowe wiadomości od razu przeczytane.
export function useMail(open: boolean) {
  useEffect(() => {
    if (!open) return
    mail.watch(true)
    const look = () => !document.hidden && mail.watch(true)
    document.addEventListener('visibilitychange', look)
    return () => {
      document.removeEventListener('visibilitychange', look)
      mail.watch(false)
    }
  }, [open])
}
// Prywatne wiadomości w oknie czatu: lista rozmów albo jedna rozmowa.
export function Private(props: Side) {
  const { pal } = useSyncExternalStore(mail.subscribe, mail.view),
    { open, show } = props
  useMail(open)
  return (
    <section className="chat-side" aria-label={tr('Prywatne wiadomości')}>
      {pal ? <Talk key={pal.id ?? pal.nick} {...{ pal, open, show }} /> : <Inbox {...props} />}
    </section>
  )
}

const Name = ({ who }: { who: Pal }) => (
  <b style={{ color: inkOf(who.id ?? 0) }}>
    <From platform={who.platform} />
    {who.nick}
  </b>
)
// Czy gracz przyjmuje wiadomości i kogo zablokował.
export function Doors() {
  const { walls, closed } = useSyncExternalStore(mail.subscribe, mail.view)
  return (
    <Menu name={tr('Ustawienia wiadomości')} icon={<Settings />} pop="chat-menu">
      {(close) => (
        <>
          <Item
            text={tr('Wiadomości od innych')}
            note={closed ? tr('Nie przyjmuję') : tr('Przyjmuję')}
            pressed={!closed}
            run={() => void mail.wall(0, !closed)}
          />
          {walls.map((who) => (
            <Item
              key={who.id}
              icon={<UserRoundCheck />}
              text={tr`Odblokuj: ${who.nick}`}
              run={() => {
                void mail.wall(who.id, false)
                close()
              }}
            />
          ))}
        </>
      )}
    </Menu>
  )
}
// Nowa rozmowa: nick gracza i podpowiedzi.
export function Finder({ players }: { players: Face[] }) {
  const [name, setName] = useState('')
  const low = fold(name.replace(/^@/, '')),
    found = low ? players.filter(({ nick }) => fold(nick).startsWith(low)).slice(0, 5) : []
  const go = (who: Pal) => {
    setName('')
    mail.open(who)
  }
  return (
    <form
      className="mail-find"
      onSubmit={(e) => {
        e.preventDefault()
        const nick = name.replace(/^@/, '').trim()
        if (nick) go(players.find((one) => fold(one.nick) === low) ?? { nick })
      }}
    >
      <input
        value={name}
        aria-label={tr('Nick gracza')}
        placeholder={tr('Do kogo piszesz? Wpisz nick')}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={40}
        onChange={(e) => setName(e.target.value)}
      />
      <button aria-label={tr('Zacznij rozmowę')} title={tr('Zacznij rozmowę')} disabled={!low}>
        <SendHorizontal />
      </button>
      {found.length > 0 && (
        <ul aria-label={tr('Pasujący gracze')}>
          {found.map((who) => (
            <li key={who.id}>
              <button type="button" onClick={() => go(who)}>
                <Name who={who} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
// Godzina, a przy starszej wiadomości dzień.
export function When({ t }: { t: number }) {
  const now = Date.now(),
    day = dayName(t, now)
  return <time dateTime={new Date(t).toISOString()}>{day === dayName(now, now) ? clock(t) : day}</time>
}
export const Missed = ({ n }: { n: number }): ReactNode =>
  n > 0 && (
    <i aria-label={tr`Nieprzeczytane: ${n}`} role="img">
      {n}
    </i>
  )
function Inbox({ players, back }: Side) {
  const { threads, closed, failed } = useSyncExternalStore(mail.subscribe, mail.view)
  return (
    <>
      <header>
        <button
          type="button"
          aria-label={tr('Wróć do czatu')}
          title={tr('Wróć do czatu')}
          onClick={back}
          autoFocus
        >
          <ArrowLeft />
        </button>
        <h2>{tr('Prywatne')}</h2>
        <Doors />
      </header>
      <Finder players={players} />
      {closed && (
        <p className="chat-empty">
          {tr('Nie przyjmujesz teraz wiadomości. Zmienisz to w ustawieniach obok.')}
        </p>
      )}
      {failed && !threads ? (
        <p className="chat-empty" role="alert">
          {tr('Serwer nie odpowiada. Rozmowy pojawią się, gdy wróci.')}
        </p>
      ) : threads?.length ? (
        <ul className="mail-list" aria-label={tr('Rozmowy')}>
          {threads.map(({ who, last, unread }) => (
            <li key={who.id}>
              <button type="button" data-unread={unread > 0 || undefined} onClick={() => mail.open(who)}>
                <Name who={who} />
                <When t={last.t} />
                <span>
                  {last.from.id === who.id ? '' : tr('Ty') + ': '}
                  {last.text}
                </span>
                <Missed n={unread} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        threads &&
        !closed && (
          <p className="chat-empty">{tr('Nie masz jeszcze żadnej rozmowy. Widzicie ją tylko Wy dwoje.')}</p>
        )
      )}
    </>
  )
}

export function Talk({
  pal,
  open = true,
  show,
  back = () => mail.open(),
  still = false,
}: Partial<Pick<Side, 'open' | 'show'>> & {
  pal: Pal
  // Skąd gracz przyszedł: zwykle z listy rozmów.
  back?: () => void
  // Na telefonie klawiatura czeka, aż gracz sam dotknie pola.
  still?: boolean
}) {
  const { letters, walls, failed } = useSyncExternalStore(mail.subscribe, mail.view),
    list = useRef<HTMLDivElement>(null),
    field = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState(''),
    [refusal, setRefusal] = useState(''),
    [note, setNote] = useState(''),
    [smiles, setSmiles] = useState(false),
    [busy, setBusy] = useState(false)
  const blocked = walls.some(({ id }) => id === pal.id),
    left = LONG - [...text].length,
    today = Date.now()
  useLayoutEffect(() => {
    list.current!.scrollTop = list.current!.scrollHeight
  }, [letters?.length, open])
  useEffect(() => {
    if (!still) field.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(''), 4000)
    return () => clearTimeout(timer)
  }, [note])
  const write = (next: string) => {
    setText(next)
    setRefusal('')
  }
  const send = async () => {
    if (busy || !text.trim()) return
    setBusy(true)
    const { powod, za } = await mail.send(text)
    setBusy(false)
    if (powod) return setRefusal(why(powod, za))
    setText('')
    setSmiles(false)
  }
  const wall = async () => {
    const done = await mail.wall(pal.id!, !blocked)
    setNote(
      !done
        ? tr('Serwer nie odpowiada.')
        : blocked
          ? tr('Możecie znowu pisać.')
          : tr`${pal.nick} już tu nie napisze.`,
    )
  }
  let dayOf = ''
  return (
    <>
      <header>
        <button
          type="button"
          aria-label={tr('Wszystkie rozmowy')}
          title={tr('Wszystkie rozmowy')}
          onClick={back}
        >
          <ArrowLeft />
        </button>
        <h2 className="mail-with">
          <From platform={pal.platform} />
          {pal.nick}
        </h2>
        {pal.id !== undefined && (
          <Menu name={tr('Opcje rozmowy')} icon={<Settings />} pop="chat-menu">
            {(close) => (
              <>
                {show && (
                  <Item
                    icon={<UserRound />}
                    text={tr('Karta gracza')}
                    run={() => {
                      close()
                      show(pal.nick)
                    }}
                  />
                )}
                <Item
                  icon={blocked ? <UserRoundCheck /> : <UserRoundX />}
                  text={blocked ? tr('Odblokuj') : tr('Zablokuj')}
                  run={() => {
                    close()
                    void wall()
                  }}
                />
              </>
            )}
          </Menu>
        )}
      </header>
      <div className="mail-log" ref={list} role="log" aria-label={tr`Rozmowa: ${pal.nick}`} tabIndex={0}>
        {(letters?.length === 0 || pal.id === undefined) && (
          <p className="chat-empty">{tr('Tu pojawi się Wasza rozmowa. Widzicie ją tylko Wy dwoje.')}</p>
        )}
        <ol>
          {letters?.map((one: Letter) => {
            const day = dayName(one.t, today),
              turn = day !== dayOf,
              theirs = one.from.id === pal.id
            dayOf = day
            return (
              <li key={one.id} data-own={!theirs || undefined}>
                {turn && <p className="chat-day">{day}</p>}
                <div>
                  <p>
                    <Words text={one.text} />
                  </p>
                  <time dateTime={new Date(one.t).toISOString()}>{clock(one.t)}</time>
                  {theirs && (
                    <button
                      type="button"
                      aria-label={tr('Zgłoś wiadomość')}
                      title={tr('Zgłoś wiadomość organizatorowi')}
                      onClick={async () =>
                        setNote(
                          (await mail.complain(one.id))
                            ? tr('Zgłoszone. Organizator zobaczy tylko tę wiadomość.')
                            : tr('Serwer nie odpowiada.'),
                        )
                      }
                    >
                      <Flag />
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      </div>
      <div className="chat-foot">
        {(refusal || (failed && !letters)) && (
          <p role="alert">{refusal || tr('Serwer nie odpowiada. Rozmowa pojawi się, gdy wróci.')}</p>
        )}
        <p role="status">{note}</p>
        {blocked ? (
          <div className="chat-bar">
            <button type="button" className="chat-login" onClick={() => void wall()}>
              {tr('Odblokuj i pisz')}
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void send()
            }}
          >
            <Smiles open={smiles} pick={(word) => insertAt(field.current!, word, write)} />
            <div className="chat-field">
              <textarea
                ref={field}
                rows={1}
                value={text}
                aria-label={tr('Napisz prywatnie')}
                placeholder={tr`Napisz do: ${pal.nick}`}
                enterKeyHint="send"
                autoComplete="off"
                maxLength={LONG * 2}
                onChange={(e) => write(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                  e.preventDefault()
                  void send()
                }}
              />
              {left < 60 && <small data-over={left < 0 || undefined}>{left}</small>}
              <button
                type="button"
                aria-label={tr('Emotki')}
                title={tr('Emotki')}
                aria-expanded={smiles}
                onClick={() => setSmiles(!smiles)}
              >
                <Smile />
              </button>
              <button
                className="mail-send"
                aria-label={tr('Wyślij prywatnie')}
                disabled={!text.trim() || busy}
              >
                <SendHorizontal />
              </button>
            </div>
          </form>
        )}
      </div>
    </>
  )
}
