import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  ArrowDown,
  AtSign,
  EyeOff,
  Flag,
  MessagesSquare,
  MicOff,
  SendHorizontal,
  ShieldCheck,
  Smile,
  UserRound,
  X,
} from 'lucide-react'
import { calm } from '../glide'
import { konto } from '../konto'
import { fold } from '../names'
import { plural } from '../season'
import { ProfileLink } from './ProfileLink'
import { imageOf, partsOf, sets } from './emotes'
import type { Row } from './rivals'
import { percent } from '../model'
import { From } from './Board'
import { chat, unseen } from './talk'
import { Floating, Item, useLeave } from './Pop'
import { RULES, type Post } from './wire'
import './chat.css'

const LONG = 300
const PACE = 3000
const emotes = ['🚀', '📈', '📉', '💎', '🔥', '💀', '😭', '🤡', '🙏', '🐂', '🐻', '🧠', '👀', 'GG', 'F', 'XD']
// Kolory nicków na ciemnym tle. Każdy gracz ma zawsze ten sam.
const inks = [
  ...['#ff8fa3', '#ffb35c', '#ffd84d', '#c9f25a', '#6fe39a', '#4fe0cf', '#6cc8ff'],
  ...['#9db4ff', '#c7a3ff', '#f49bff', '#ff9ad5', '#ffa98a', '#b9e07c', '#8ad8e8'],
]
const inkOf = (id: number) => inks[(id * 5) % inks.length]
const hour = (t: number) => new Date(t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })
const spell = (ms: number) =>
  ms < 90_000
    ? `${Math.ceil(ms / 1000)} s`
    : ms < 90 * 60_000
      ? `${Math.ceil(ms / 60_000)} min`
      : `${Math.ceil(ms / 36e5)} godz.`
const why = (powod: string, za?: number) =>
  ({
    zaloguj: 'Sesja wygasła. Zaloguj się jeszcze raz.',
    warunki: 'Najpierw przyjmij warunki gry.',
    cisza: za ? `To konto jest wyciszone jeszcze przez ${spell(za)}.` : 'To konto nie może pisać na czacie.',
    pusto: 'Wpis jest pusty.',
    dlugie: `Wpis może mieć najwyżej ${LONG} znaków.`,
    linki: 'Linków tu nie wysyłamy.',
    slowa: 'Tych słów czat nie przepuści.',
    powtorka: 'Ten wpis już jest na czacie.',
    pelny: 'Czat przyjął już dzisiaj najwięcej wpisów, ile może. Jutro działa dalej.',
    'cisza-serwera': 'Serwer nie odpowiada. Wpis czeka w polu.',
  })[powod] ?? 'Wpis nie przeszedł. Spróbuj jeszcze raz.'
const onlyEmotes = (text: string) =>
  /^(\p{Extended_Pictographic}|[\u200d\ufe0f\u{1f3fb}-\u{1f3ff}\s])+$/u.test(text)

function Emote({ word }: { word: string }) {
  const [failed, setFailed] = useState(false)
  const src = imageOf(word)
  return !src || failed ? (
    <>{word}</>
  ) : (
    <img
      alt={word}
      title={word}
      src={src}
      className="stream-emote"
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  )
}
const Words = ({ text }: { text: string }) =>
  partsOf(text).map((part, i) =>
    i % 2 === 0 ? part : part.startsWith('@') ? <b key={i}>{part}</b> : <Emote key={i + part} word={part} />,
  )

// Przycisk na górnym pasku.
export function ChatKnob({ open, flip }: { open: boolean; flip: () => void }) {
  const talk = useSyncExternalStore(chat.subscribe, chat.view),
    { me } = useSyncExternalStore(konto.subscribe, konto.view),
    count = open ? 0 : unseen(talk, me?.id)
  return (
    <button
      type="button"
      className="desk-talk"
      data-goal="chat"
      aria-label={count ? `Czat, nowe wpisy: ${count}` : 'Czat'}
      aria-expanded={open}
      aria-controls="desk-chat"
      title={open ? 'Schowaj czat' : 'Pokaż czat'}
      onClick={flip}
    >
      <MessagesSquare />
      <b>Czat</b>
      {count > 0 && <i key={count}>{count > 99 ? '99+' : count}</i>}
    </button>
  )
}

// Na telefonie czat zamyka też stuknięcie obok niego.
function Outside({ box, close }: { box: RefObject<HTMLElement | null>; close: () => void }) {
  useLeave(
    box,
    close,
    (target) => !!target.closest(`[data-goal='chat'], [data-pop], dialog`),
    () => document.querySelector<HTMLElement>('.desk-talk'),
  )
  return null
}

export function Chat({
  open,
  narrow,
  close,
  login,
  rows,
  outside,
  show,
}: {
  open: boolean
  narrow: boolean
  close: () => void
  login: () => void
  // Czy gracz ma kartę, bo gra w tej rundzie.
  rows: Row[]
  outside: Row[]
  show: (nick: string) => void
}) {
  const talk = useSyncExternalStore(chat.subscribe, chat.view),
    { me } = useSyncExternalStore(konto.subscribe, konto.view)
  const box = useRef<HTMLElement>(null),
    list = useRef<HTMLDivElement>(null),
    field = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState('')
  const [refusal, setRefusal] = useState('')
  const [note, setNote] = useState('')
  const [category, setCategory] = useState<'Twitch' | 'Kick' | 'Emoji'>('Emoji')
  const [smiles, setSmiles] = useState(false)
  const [busy, setBusy] = useState(false)
  // Kiedy tryb wolny pozwoli na następny wpis.
  const [until, setUntil] = useState(0)
  const [now, setNow] = useState(Date.now)
  const [picked, setPicked] = useState<{ post: Post; node: { current: HTMLButtonElement } }>()
  // Dopóki okno się rozwija, wpisy wpadają po kolei.
  const [rolling, setRolling] = useState(false)
  // Gracz czyta starsze wpisy: from to ostatni, który był wtedy na dole.
  const [from, setFrom] = useState<number>()
  const { posts, link, online, mod, fresh } = talk
  const latest = posts.at(-1)?.id ?? 0,
    left = Math.max(0, until - now),
    ready = !!me?.nick && me.rules === RULES

  useEffect(() => chat.run(), [me?.id])
  const down = () => {
    const node = list.current!
    node.scrollTop = node.scrollHeight
  }
  useLayoutEffect(() => {
    if (open && from === undefined) down()
  }, [open, latest, from])
  useEffect(() => {
    if (open) chat.seenAll()
  }, [open, latest])
  // Zmiana wysokości okna nie może zostawić gracza w połowie listy.
  const stuck = useRef(true)
  stuck.current = from === undefined
  useEffect(() => {
    const watcher = new ResizeObserver(() => stuck.current && down())
    watcher.observe(list.current!)
    return () => watcher.disconnect()
  }, [])
  const first = useRef(true)
  useEffect(() => {
    // Czat otwarty już po wczytaniu strony po prostu jest na miejscu.
    if (first.current) return void (first.current = false)
    if (!open) return
    setFrom(undefined)
    if (narrow) box.current!.focus({ preventScroll: true })
    else (field.current ?? box.current!).focus({ preventScroll: true })
    if (calm()) return
    setRolling(true)
    const timer = setTimeout(() => setRolling(false), 1100)
    return () => {
      clearTimeout(timer)
      setRolling(false)
    }
  }, [open])
  useEffect(() => {
    if (left <= 0) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [until, left > 0])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(''), 4000)
    return () => clearTimeout(timer)
  }, [note])
  // Klawiatura telefonu zasłania dół strony, więc okno staje nad nią.
  useEffect(() => {
    const view = window.visualViewport
    if (!open || !narrow || !view) return
    const node = box.current!,
      put = () => {
        const keys = Math.max(0, innerHeight - view.height - view.offsetTop)
        node.style.setProperty('--keys', (keys > 80 ? keys : 0) + 'px')
      }
    view.addEventListener('resize', put)
    view.addEventListener('scroll', put)
    return () => {
      view.removeEventListener('resize', put)
      view.removeEventListener('scroll', put)
      node.style.removeProperty('--keys')
    }
  }, [open, narrow])

  const wait = (ms: number) => {
    setNow(Date.now())
    setUntil(Date.now() + ms)
  }
  const send = async () => {
    if (busy || !text.trim() || until > Date.now()) return
    setBusy(true)
    const { powod, za } = await chat.say(text)
    setBusy(false)
    if (!powod) {
      setText('')
      setSmiles(false)
      setFrom(undefined)
      wait(PACE)
    } else if (powod === 'wolniej') wait(za ?? PACE)
    else setRefusal(why(powod, za))
  }
  const write = (next: string) => {
    setText(next)
    setRefusal('')
  }
  // Dopisuje w miejscu kursora i oddaje mu pole.
  const insert = (word: string) => {
    const node = field.current!,
      { selectionStart: a, selectionEnd: b } = node,
      before = text.slice(0, a),
      made = (before && !/\s$/.test(before) ? ' ' : '') + word + ' '
    write(before + made + text.slice(b))
    requestAnimationFrame(() => {
      node.focus({ preventScroll: true })
      node.setSelectionRange(a + made.length, a + made.length)
    })
  }
  const leave = () => {
    document.querySelector<HTMLElement>('.desk-talk')?.focus({ preventScroll: true })
    close()
  }
  const act = async (job: Promise<boolean>, done: string) =>
    setNote((await job) ? done : 'Serwer nie odpowiada. Spróbuj jeszcze raz.')

  // Co można zrobić z wpisem po kliknięciu nicka.
  const place = picked ? rows.findIndex((row) => row.id === picked.post.who) : -1
  const player = rows[place] ?? (picked && outside.find((row) => row.id === picked.post.who))
  const choices = ({ id, who, nick, mod: boss }: Post) => {
    const list: [icon: ReactNode, text: string, run: () => void][] = [],
      own = who === me?.id
    if (ready) list.push([<AtSign />, 'Odpowiedz', () => insert('@' + nick)])
    if (player) list.push([<UserRound />, 'Karta gracza', () => show(player.nick)])
    if (ready && !own)
      list.push([<Flag />, 'Zgłoś wpis', () => void act(chat.report(id), 'Zgłoszone. Dzięki.')])
    if (ready && (own || (mod && !boss)))
      list.push([
        <EyeOff />,
        own ? 'Usuń wpis' : 'Ukryj wpis',
        () => void act(chat.order(id, 'ukryj'), 'Wpis zniknął z czatu.'),
      ])
    if (ready && mod && !own && !boss)
      list.push([
        <MicOff />,
        'Wycisz na godzinę',
        () => void act(chat.order(id, 'cisza'), `${nick} milczy przez godzinę.`),
      ])
    return list
  }
  const nick = me?.nick ? fold(me.nick) : undefined
  const missed = from === undefined ? 0 : posts.filter(({ id }) => id > from).length
  const letters = [...text].length
  let hourOf = 0
  return (
    <aside
      ref={box}
      id="desk-chat"
      className={'desk-chat' + (rolling ? ' rolling' : '')}
      data-open={open || undefined}
      aria-label="Czat"
      inert={!open}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || narrow) return
        e.stopPropagation()
        leave()
      }}
    >
      {open && narrow && <Outside {...{ box, close }} />}
      <header>
        <h2>Czat</h2>
        <p data-link={link}>
          {link === 'on'
            ? online && `${online} ${plural(online, 'osoba', 'osoby', 'osób')}`
            : 'Łączę się z czatem'}
        </p>
        <button type="button" aria-label="Zamknij: Czat" onClick={leave}>
          <X />
        </button>
      </header>
      <div
        className="chat-log"
        ref={list}
        role="log"
        aria-label="Wpisy"
        tabIndex={0}
        onScroll={({ currentTarget: node }) => {
          const low = node.scrollHeight - node.scrollTop - node.clientHeight < 48
          if (low) setFrom(undefined)
          else if (from === undefined && !rolling && open) setFrom(latest)
        }}
      >
        <p className="chat-hello">
          Siema na czacie graczy! Bez linków i wyzwisk. Po każdym wpisie są 3 sekundy przerwy.
        </p>
        <ol>
          {posts.map((post, i) => {
            const pause = post.t - hourOf > 15 * 60_000
            hourOf = post.t
            return (
              <li
                key={post.id}
                data-new={(post.id > fresh && !rolling) || undefined}
                data-own={post.who === me?.id || undefined}
                data-hit={(nick && post.who !== me?.id && fold(post.text).includes('@' + nick)) || undefined}
                data-big={
                  onlyEmotes(post.text) || post.text.split(/\s+/).every((word) => imageOf(word)) || undefined
                }
                style={{ '--i': Math.max(0, 14 - (posts.length - i)) } as CSSProperties}
              >
                {pause && <time dateTime={new Date(post.t).toISOString()}>{hour(post.t)}</time>}
                <button
                  type="button"
                  className="chat-nick"
                  aria-haspopup="dialog"
                  title={hour(post.t)}
                  style={{ color: inkOf(post.who) }}
                  onClick={(e) => setPicked({ post, node: { current: e.currentTarget } })}
                >
                  {post.mod && (
                    <i className="chat-mod" title="Moderator">
                      <ShieldCheck role="img" aria-label="Moderator" />
                    </i>
                  )}
                  <From platform={post.platform} />
                  {post.nick}
                </button>
                <span>
                  <Words text={post.text} />
                </span>
              </li>
            )
          })}
        </ol>
        {link === 'on' && !posts.length && (
          <p className="chat-none">Nikt jeszcze nic nie napisał. Zacznij!</p>
        )}
      </div>
      {from !== undefined && (
        <button
          type="button"
          className="chat-back"
          aria-label={missed ? `Najnowsze wpisy, nowe: ${missed}` : 'Najnowsze wpisy'}
          onClick={() => {
            setFrom(undefined)
            down()
          }}
        >
          <ArrowDown /> {missed ? `Nowe wpisy: ${missed}` : 'Na dół'}
        </button>
      )}
      <div className="chat-foot">
        {refusal && <p role="alert">{refusal}</p>}
        <p role="status">{note}</p>
        {ready ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void send()
            }}
          >
            <div className="chat-smiles" inert={!smiles}>
              <div>
                <div className="emote-tabs" role="group" aria-label="Zestawy emotek">
                  {(['Emoji', 'Twitch', 'Kick'] as const).map((name) => (
                    <button
                      type="button"
                      aria-pressed={category === name}
                      key={name}
                      onClick={() => setCategory(name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                {(category === 'Emoji' ? emotes : sets[category]).map((word) => (
                  <button key={word} type="button" title={word} onClick={() => insert(word)}>
                    <Emote word={word} />
                  </button>
                ))}
              </div>
            </div>
            <div className="chat-field">
              <textarea
                ref={field}
                rows={1}
                value={text}
                aria-label="Napisz na czacie"
                placeholder="Napisz coś"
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
              {letters > LONG - 60 && <small data-over={letters > LONG || undefined}>{LONG - letters}</small>}
              <button
                type="button"
                aria-label="Emotki"
                title="Emotki"
                aria-expanded={smiles}
                onClick={() => setSmiles(!smiles)}
              >
                <Smile />
              </button>
              <button
                className="chat-send"
                aria-label={left ? `Wyślij, za ${Math.ceil(left / 1000)} s` : 'Wyślij'}
                aria-disabled={left > 0}
                disabled={!text.trim() || busy}
                style={{ '--part': Math.min(1, left / PACE) } as CSSProperties}
              >
                {left ? <b>{Math.ceil(left / 1000)}</b> : <SendHorizontal />}
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="chat-login" onClick={login}>
            Zaloguj się i pisz
          </button>
        )}
      </div>
      {picked && (
        <Floating
          label={'Wpis: ' + picked.post.nick}
          anchor={picked.node}
          className="chat-menu"
          close={() => setPicked(undefined)}
        >
          <div className="chat-identity" style={{ '--nick': inkOf(picked.post.who) } as CSSProperties}>
            <strong>
              <From platform={picked.post.platform} />
              {picked.post.nick}
            </strong>
            <small>
              {picked.post.platform} · {picked.post.mod ? 'Moderator' : 'Gracz'} · {hour(picked.post.t)}
            </small>
            {player && (
              <span>
                {place >= 0 ? '#' + (place + 1) : 'Poza rankingiem'} · {percent(player.result)} · Transakcje:{' '}
                {player.trades}
              </span>
            )}
            <ProfileLink key={picked.post.who} id={picked.post.who} platform={picked.post.platform} />
          </div>
          {choices(picked.post).map(([icon, text, run]) => (
            <Item
              key={text}
              icon={icon}
              text={text}
              run={() => {
                setPicked(undefined)
                run()
              }}
            />
          ))}
        </Floating>
      )}
    </aside>
  )
}
