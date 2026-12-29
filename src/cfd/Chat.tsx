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
import { flushSync } from 'react-dom'
import {
  ArrowDown,
  ArrowRightToLine,
  Ban,
  Eraser,
  EyeOff,
  Flag,
  Mail,
  MessagesSquare,
  Mic,
  Pin,
  PinOff,
  Reply,
  Settings,
  ShieldBan,
  ShieldMinus,
  ShieldPlus,
  Smile,
  Timer,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { calm } from '../glide'
import { konto } from '../konto'
import { load, percent, store } from '../model'
import { fold } from '../names'
import { plural } from '../season'
import { From } from './Board'
import { ChatDeed, ChatLine, type Tool } from './ChatLine'
import { ChatPin, ChatStrip } from './ChatTop'
import { hints, read, type Hint } from './commands'
import { imageOf } from './emotes'
import { clock, dayName } from './format'
import { Blocks, Mutes } from './Gavel'
import type { Round } from './ledger'
import { mail } from './mail'
import { Floating, Item, Menu, useLeave } from './Pop'
import { Private } from './Private'
import { ProfileLink } from './ProfileLink'
import type { Row } from './rivals'
import { insertAt, Smiles } from './Smiles'
import { countdown, inkOf, LONG, why } from './speech'
import { chat, PACE, unseen } from './talk'
import { RULES, type ChatAct, type ChatActName, type Face, type Post } from './wire'
import './chat.css'
import { tr } from '../lang'

const LOOK = 'czat.wyglad'
const paces = [3, 10, 30, 60, 120]
const onlyEmotes = (text: string) =>
  /^(\p{Extended_Pictographic}|[\u200d\ufe0f\u{1f3fb}-\u{1f3ff}\s])+$/u.test(text)

// Przycisk na górnym pasku.
export function ChatKnob({ open, flip }: { open: boolean; flip: () => void }) {
  const talk = useSyncExternalStore(chat.subscribe, chat.view),
    { me } = useSyncExternalStore(konto.subscribe, konto.view),
    { unread } = useSyncExternalStore(mail.subscribe, mail.view),
    fresh = open ? 0 : unseen(talk, me?.id),
    letters = open ? 0 : unread,
    count = fresh + letters
  return (
    <button
      type="button"
      className="desk-talk"
      data-goal="chat"
      aria-label={tr`Czat${fresh ? tr`, nowe wpisy: ${fresh}` : ''}${letters ? tr`, prywatne: ${letters}` : ''}`}
      aria-expanded={open}
      aria-controls="desk-chat"
      title={open ? tr('Schowaj czat') : tr('Pokaż czat')}
      onClick={flip}
    >
      <MessagesSquare />
      <b>{tr('Czat')}</b>
      {count > 0 && (
        <i key={count} data-mail={letters > 0 || undefined}>
          {count > 99 ? '99+' : count}
        </i>
      )}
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
  round,
  show,
}: {
  open: boolean
  narrow: boolean
  close: () => void
  login: () => void
  // Czy gracz ma kartę, bo gra w tej rundzie.
  rows: Row[]
  outside: Row[]
  round: Round
  show: (nick: string) => void
}) {
  const talk = useSyncExternalStore(chat.subscribe, chat.view),
    { me } = useSyncExternalStore(konto.subscribe, konto.view),
    { unread } = useSyncExternalStore(mail.subscribe, mail.view)
  const box = useRef<HTMLElement>(null),
    list = useRef<HTMLDivElement>(null),
    field = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState('')
  const [refusal, setRefusal] = useState('')
  const [note, setNote] = useState('')
  // Co stoi w oknie zamiast czatu: prywatne wiadomości albo lista zablokowanych.
  const [side, setSide] = useState<'mail' | 'blocks'>()
  // Zaznaczona podpowiedź i tekst, przy którym gracz je schował.
  const [aim, setAim] = useState(-1)
  const [hushed, setHushed] = useState('')
  const [smiles, setSmiles] = useState(false)
  const [busy, setBusy] = useState(false)
  // Kiedy tryb wolny pozwoli na następny wpis.
  const [until, setUntil] = useState(0)
  const [now, setNow] = useState(Date.now)
  const [picked, setPicked] = useState<{ who: Face; post?: Post; node: { current: HTMLButtonElement } }>()
  // Dopóki okno się rozwija, wpisy wpadają po kolei.
  const [rolling, setRolling] = useState(false)
  // Na który wpis gracz właśnie odpowiada i który wpis mignie, bo gracz kliknął jego cytat.
  const [goal, setGoal] = useState<number>()
  const [lit, setLit] = useState<number>()
  // Ostatni wpis, który gracz znał, gdy otwierał czat. Po nim stoi kreska „Nowe”.
  const [mark, setMark] = useState<number>()
  const [look, setLook] = useState(() => load(LOOK, { hours: true, big: false }))
  // Gracz czyta starsze wpisy: from to ostatni, który był wtedy na dole.
  const [from, setFrom] = useState<number>()
  const { posts, pin, link, online, rank, pace, block, acts, blocks, fresh } = talk
  const latest = posts.at(-1)?.id ?? 0,
    left = Math.max(0, until - now),
    ready = !!me?.nick && me.rules === RULES,
    // Bana nie widać po czasie, a wyciszenie mija samo.
    muted = !!block && (!block.until || block.until > now),
    target = posts.find(({ id }) => id === goal)
  // Wszyscy, do których można napisać albo których można zawołać: gracze tej rundy i czatu.
  const people = new Map<number, Face>()
  for (const { id, nick, platform = '' } of [...rows, ...outside])
    if (id && id !== me?.id) people.set(id, { id, nick, platform })
  for (const { who, nick, platform } of posts)
    if (who !== me?.id) people.set(who, { id: who, nick, platform })
  const players = [...people.values()],
    nicks = players.map(({ nick }) => nick),
    offers = text === hushed ? [] : hints(text, rank, nicks)

  useEffect(() => {
    setSide(undefined)
    return chat.run()
  }, [me?.id])
  const down = () => {
    const node = list.current!
    node.scrollTop = node.scrollHeight
  }
  useLayoutEffect(() => {
    if (open && from === undefined) down()
  }, [open, latest, acts.length, from, mark, look])
  useEffect(() => {
    if (!open) return setMark(undefined)
    if (link === 'wait') return
    const { seen } = chat.view()
    setMark((known) => known ?? seen)
    chat.seenAll()
  }, [open, latest, link])
  useEffect(() => {
    if (!lit) return
    const timer = setTimeout(() => setLit(undefined), 1600)
    return () => clearTimeout(timer)
  }, [lit])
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
  // Do końca wyciszenia pole odlicza czas.
  useEffect(() => {
    if (!open || !block?.until) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [open, block])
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
  const say = async (words: string) => {
    if (until > Date.now()) return
    setBusy(true)
    const { powod, za } = await chat.say(words, target?.id)
    setBusy(false)
    if (!powod) {
      setText('')
      setGoal(undefined)
      setSmiles(false)
      setFrom(undefined)
      wait(rank ? PACE : pace)
    } else if (powod === 'wolniej') wait(za ?? pace)
    else setRefusal(why(powod, za))
  }
  const send = async () => {
    if (busy || !text.trim()) return
    const order = read(text, rank, nicks)
    if (order.do === 'say') return say(order.text)
    if (order.do === 'wrong') return setRefusal(order.text)
    setBusy(true)
    const powod =
      order.do === 'whisper'
        ? (await mail.write({ nick: order.nick }, order.text)).powod
        : await chat.act(order.act, order.nick === undefined ? undefined : { nick: order.nick }, order.ile)
    setBusy(false)
    if (powod) return setRefusal(why(powod))
    setText('')
    if (order.do === 'whisper') setNote(tr`Wysłane prywatnie do: ${order.nick}.`)
  }
  const write = (next: string) => {
    setText(next)
    setAim(-1)
    setRefusal('')
  }
  const take = ({ fill }: Hint) => {
    // Kursor od razu na koniec, żeby szybkie pisanie nie trafiło w środek podpowiedzi.
    flushSync(() => write(fill))
    field.current!.focus({ preventScroll: true })
    field.current!.setSelectionRange(fill.length, fill.length)
  }
  const answer = (id: number) => {
    setGoal(id)
    requestAnimationFrame(() => field.current?.focus({ preventScroll: true }))
  }
  // Od odpowiedzi do wpisu, na który odpowiada.
  const jump = (id: number) => {
    list.current!.querySelector(`[data-post='${id}']`)?.scrollIntoView({
      block: 'center',
      behavior: calm() ? 'instant' : 'smooth',
    })
    setLit(id)
  }
  const dress = (part: Partial<typeof look>) => {
    const next = { ...look, ...part }
    setLook(next)
    store(LOOK, next)
  }
  const leave = () => {
    document.querySelector<HTMLElement>('.desk-talk')?.focus({ preventScroll: true })
    close()
  }
  const act = async (job: Promise<boolean>, done: string) =>
    setNote((await job) ? done : tr('Serwer nie odpowiada. Spróbuj jeszcze raz.'))

  // Polecenia moderatora. Moderator nie rusza moderatora, a właściciel czatu może wszystko.
  const command = async (what: ChatActName, who?: Face, ile?: number) => {
    const powod = await chat.act(what, who, ile)
    if (powod) setNote(why(powod))
  }
  const rules = (post: Post) =>
    ready && rank > 0 && post.who !== me?.id && (rank > 1 ? !post.boss : !post.mod)
  const barOf = (post: Post): Tool[] =>
    ready ? ['reply', ...(rules(post) ? (['hide', 'mute', 'ban'] as const) : [])] : []
  const use = (post: Post, tool: Tool) => {
    const who = { id: post.who, nick: post.nick, platform: post.platform }
    if (tool === 'reply') answer(post.id)
    else if (tool === 'hide') void act(chat.order(post.id, 'ukryj'), tr('Wpis zniknął z czatu.'))
    else void command(tool === 'ban' ? 'ban' : 'cisza', who, tool === 'mute' ? 600 : undefined)
  }
  const blockOf = (id?: number) =>
    blocks.find((one) => one.id === id && (!one.until || one.until > Date.now()))
  const whisper = (who: Face) => {
    mail.open(who)
    setSide('mail')
  }
  // Co można zrobić po kliknięciu nicka. Przy poleceniu moderatora wpisu już nie ma, więc zostaje sam gracz.
  const place = picked ? rows.findIndex((row) => row.id === picked.who.id) : -1
  const player = rows[place] ?? (picked && outside.find((row) => row.id === picked.who.id))
  const touch = !!picked && picked.who.id !== me?.id && (picked.post ? rules(picked.post) : ready && rank > 0)
  const choices = ({ who, post }: { who: Face; post?: Post }) => {
    const list: [icon: ReactNode, text: string, run: () => void][] = [],
      own = who.id === me?.id
    if (ready && post) list.push([<Reply />, tr('Odpowiedz'), () => answer(post.id)])
    if (ready && !own) list.push([<Mail />, tr('Napisz prywatnie'), () => whisper(who)])
    if (player) list.push([<UserRound />, tr('Karta gracza'), () => show(player.nick)])
    if (ready && !own && post)
      list.push([<Flag />, tr('Zgłoś wpis'), () => void act(chat.report(post.id), tr('Zgłoszone. Dzięki.'))])
    if (ready && post && (own || touch))
      list.push([
        <EyeOff />,
        own ? tr('Usuń wpis') : tr('Ukryj wpis'),
        () => void act(chat.order(post.id, 'ukryj'), tr('Wpis zniknął z czatu.')),
      ])
    if (ready && rank && post)
      list.push(
        pin?.id === post.id
          ? [
              <PinOff />,
              tr('Odepnij'),
              () => void act(chat.order(post.id, 'odepnij'), tr('Wpis nie jest już przypięty.')),
            ]
          : [
              <Pin />,
              tr('Przypnij'),
              () => void act(chat.order(post.id, 'przypnij'), tr('Wpis jest przypięty.')),
            ],
      )
    if (touch) {
      const held = blockOf(who.id)
      if (held)
        list.push([
          <Mic />,
          held.until ? tr('Cofnij wyciszenie') : tr('Cofnij bana'),
          () => void command(held.until ? 'glos' : 'odban', who),
        ])
      if (!held || held.until) list.push([<Ban />, tr('Zbanuj'), () => void command('ban', who)])
      if (rank > 1)
        list.push(
          post?.mod
            ? [<ShieldMinus />, tr('Odwołaj moderatora'), () => void command('odmod', who)]
            : [<ShieldPlus />, tr('Mianuj moderatorem'), () => void command('mod', who)],
        )
    }
    return list
  }
  const nick = me?.nick ? fold(me.nick) : undefined
  const missed = from === undefined ? 0 : posts.filter(({ id }) => id > from).length
  const letters = [...text].length,
    // Pierwszy wpis, którego gracz jeszcze nie widział.
    news = mark === undefined ? -1 : posts.findIndex(({ id, who }) => id > mark && who !== me?.id),
    medals = new Map(rows.slice(0, 3).map(({ id }, i) => [id, i + 1])),
    hello = <p className="chat-hello">{tr('Siema na czacie graczy!')}</p>
  // Wpisy i polecenia moderatorów w kolejności, w jakiej się działy.
  const log = [
    ...posts.map((post) => ({ t: post.t, post, act: undefined })),
    ...acts.map((act: ChatAct) => ({ t: act.t, act, post: undefined })),
  ].sort((a, b) => a.t - b.t)
  const today = Date.now()
  let dayOf = dayName(today, today)
  const gear = (
    <Menu name={tr('Ustawienia czatu')} icon={<Settings />} className="chat-gear" pop="chat-menu">
      {(close) => (
        <>
          <Item
            text={tr('Godziny przy wpisach')}
            note={look.hours ? tr('Widać') : tr('Schowane')}
            pressed={look.hours}
            run={() => dress({ hours: !look.hours })}
          />
          <Item
            text={tr('Większe litery')}
            note={look.big ? tr('Tak') : tr('Nie')}
            pressed={look.big}
            run={() => dress({ big: !look.big })}
          />
          {ready && rank > 0 && (
            <>
              <div className="chat-mutes" role="group" aria-label={tr('Tryb wolny')}>
                <small>{tr('Tryb wolny: wpis co')}</small>
                {paces.map((seconds) => (
                  <button
                    key={seconds}
                    type="button"
                    aria-pressed={pace === seconds * 1000}
                    onClick={() => void command('wolno', undefined, seconds)}
                  >
                    {seconds} s
                  </button>
                ))}
              </div>
              <Item
                icon={<ShieldBan />}
                text={tr('Zablokowani')}
                note={blocks.length || undefined}
                run={() => {
                  close()
                  setSide('blocks')
                }}
              />
              <Item
                icon={<Eraser />}
                text={tr('Wyczyść czat')}
                run={() => {
                  close()
                  void command('czysc')
                }}
              />
            </>
          )}
        </>
      )}
    </Menu>
  )
  return (
    <aside
      ref={box}
      id="desk-chat"
      className={'desk-chat' + (rolling ? ' rolling' : '')}
      data-open={open || undefined}
      aria-label={tr('Stream Chat')}
      inert={!open}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || narrow) return
        e.stopPropagation()
        if (side) setSide(undefined)
        else leave()
      }}
    >
      {open && narrow && <Outside {...{ box, close }} />}
      <div className="chat-room" inert={!!side}>
        <header>
          <button type="button" aria-label={tr('Zamknij: Czat')} title={tr('Schowaj czat')} onClick={leave}>
            {narrow ? <X /> : <ArrowRightToLine />}
          </button>
          <h2>{tr('Stream Chat')}</h2>
          <div>
            <p data-link={link} title={link === 'on' ? tr('Tyle osób ma teraz otwartą grę') : undefined}>
              {link !== 'on' ? (
                <>
                  {tr('Łączę się')}
                  <span className="sr-only"> {tr('z czatem')}</span>
                </>
              ) : (
                online && (
                  <>
                    <Users />
                    {online}
                    <span className="sr-only"> {plural(online, tr('osoba'), tr('osoby'), tr('osób'))}</span>
                  </>
                )
              )}
            </p>
            {ready && (
              <button
                type="button"
                className="chat-mail"
                aria-label={tr`Prywatne wiadomości${unread ? tr`, nowe: ${unread}` : ''}`}
                title={tr('Prywatne wiadomości')}
                onClick={() => setSide('mail')}
              >
                <Mail />
                {unread > 0 && <i key={unread}>{unread > 99 ? '99+' : unread}</i>}
              </button>
            )}
          </div>
        </header>
        <ChatStrip {...{ rows, outside, round, show }} />
        <ChatPin
          key={pin?.id}
          pin={pin}
          unpin={
            pin && ready && rank
              ? () => void act(chat.order(pin.id, 'odepnij'), tr('Wpis nie jest już przypięty.'))
              : undefined
          }
        />
        <div
          className="chat-log"
          data-big={look.big || undefined}
          ref={list}
          role="log"
          aria-label={tr('Wpisy')}
          tabIndex={0}
          onScroll={({ currentTarget: node }) => {
            const low = node.scrollHeight - node.scrollTop - node.clientHeight < 48
            if (low) setFrom(undefined)
            else if (from === undefined && !rolling && open) setFrom(latest)
          }}
        >
          <ol>
            {log.map(({ post, act }, at) => {
              if (act) {
                const who =
                    act.who === undefined ? undefined : { id: act.who, nick: act.nick!, platform: '' },
                  held = act.what === 'ban' || act.what === 'cisza' ? blockOf(act.who) : undefined
                return (
                  <li key={`${act.t}-${act.what}-${act.who}`} data-new="" className="chat-event">
                    <ChatDeed
                      act={act}
                      pick={who && ((node) => setPicked({ who, node: { current: node } }))}
                      undo={
                        ready && rank > 0 && who && held
                          ? () => void command(held.until ? 'glos' : 'odban', who)
                          : undefined
                      }
                    />
                  </li>
                )
              }
              const i = posts.indexOf(post),
                day = dayName(post.t, today),
                turn = day !== dayOf
              dayOf = day
              return (
                <li
                  key={post.id}
                  data-post={post.id}
                  data-new={(post.id > fresh && !rolling) || undefined}
                  data-own={post.who === me?.id || undefined}
                  data-hit={
                    (post.who !== me?.id &&
                      ((me && post.re?.who === me.id) || (nick && fold(post.text).includes('@' + nick)))) ||
                    undefined
                  }
                  data-lit={lit === post.id || undefined}
                  data-big={
                    onlyEmotes(post.text) ||
                    post.text.split(/\s+/).every((word) => imageOf(word)) ||
                    undefined
                  }
                  style={{ '--i': Math.max(0, 14 - (log.length - at)) } as CSSProperties}
                >
                  {turn && <p className="chat-day">{day}</p>}
                  {i === news && (
                    <>
                      {hello}
                      <p className="chat-new">{tr('Nowe')}</p>
                    </>
                  )}
                  <ChatLine
                    {...{ post, day, jump }}
                    medal={medals.get(post.who)}
                    hours={look.hours}
                    bar={muted ? [] : barOf(post)}
                    pick={(node) =>
                      setPicked({
                        who: { id: post.who, nick: post.nick, platform: post.platform },
                        ...{ post, node: { current: node } },
                      })
                    }
                    use={(tool) => use(post, tool)}
                  />
                </li>
              )
            })}
          </ol>
          {news < 0 && hello}
          {link === 'on' && !posts.length && (
            <p className="chat-none">{tr('Nikt jeszcze nic nie napisał. Zacznij!')}</p>
          )}
        </div>
        <div className="chat-foot">
          {from !== undefined && (
            <button
              type="button"
              className="chat-back"
              aria-label={missed ? tr`Najnowsze wpisy, nowe: ${missed}` : tr('Najnowsze wpisy')}
              onClick={() => {
                setFrom(undefined)
                down()
              }}
            >
              <ArrowDown /> {missed ? tr`Nowe wpisy: ${missed}` : tr('Na dół')}
            </button>
          )}
          {refusal && <p role="alert">{refusal}</p>}
          <p role="status">{note}</p>
          {ready && muted ? (
            <div className="chat-muted">
              <span>
                {block.until ? (
                  <>
                    {tr('Wyciszenie mija za')} <b>{countdown(block.until - now)}</b>
                  </>
                ) : (
                  <>
                    <b>{tr('Masz bana na tym czacie.')}</b> {tr('Cofnąć go może moderator.')}
                  </>
                )}
              </span>
              {gear}
            </div>
          ) : ready ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void send()
              }}
            >
              {target && (
                <div className="chat-goal">
                  <Reply />
                  <span>
                    {tr('Odpowiadasz:')} <b>@{target.nick}</b>
                    <small>{target.text}</small>
                  </span>
                  <button type="button" aria-label={tr('Nie odpowiadaj')} onClick={() => setGoal(undefined)}>
                    <X />
                  </button>
                </div>
              )}
              <Smiles open={smiles} pick={(word) => insertAt(field.current!, word, write)} />
              {offers.length > 0 && (
                // data-pop: Escape zamyka najpierw podpowiedzi, a dopiero potem czat.
                <ul
                  className="chat-hints"
                  id="chat-hints"
                  role="listbox"
                  aria-label={tr('Podpowiedzi')}
                  data-pop=""
                >
                  {offers.map((hint, i) => (
                    <li
                      key={hint.key}
                      id={'chat-hint-' + i}
                      role="option"
                      aria-selected={i === aim}
                      onPointerDown={(e) => {
                        e.preventDefault()
                        take(hint)
                      }}
                    >
                      <b>{hint.text}</b>
                      {hint.note && <small>{hint.note}</small>}
                    </li>
                  ))}
                </ul>
              )}
              <div className="chat-field">
                <textarea
                  ref={field}
                  rows={1}
                  value={text}
                  aria-label={tr('Napisz na czacie')}
                  placeholder={tr('Napisz coś')}
                  aria-controls={offers.length ? 'chat-hints' : undefined}
                  aria-activedescendant={offers[aim] ? 'chat-hint-' + aim : undefined}
                  enterKeyHint="send"
                  autoComplete="off"
                  maxLength={LONG * 2}
                  onChange={(e) => write(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && (offers.length || target)) {
                      e.stopPropagation()
                      return offers.length ? setHushed(text) : setGoal(undefined)
                    }
                    if (offers.length) {
                      // Strzałki wybierają podpowiedź, a Tab albo Enter ją wpisuje.
                      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
                      if (step) {
                        e.preventDefault()
                        return setAim((aim + step + offers.length + +(aim < 0 && step < 0)) % offers.length)
                      }
                      if ((e.key === 'Tab' && !e.shiftKey) || (e.key === 'Enter' && offers[aim])) {
                        e.preventDefault()
                        return take(offers[Math.max(0, aim)])
                      }
                    }
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                    e.preventDefault()
                    void send()
                  }}
                />
                {letters > LONG - 60 && (
                  <small data-over={letters > LONG || undefined}>{LONG - letters}</small>
                )}
                <button
                  type="button"
                  aria-label={tr('Emotki')}
                  title={tr('Emotki')}
                  aria-expanded={smiles}
                  onClick={() => setSmiles(!smiles)}
                >
                  <Smile />
                </button>
              </div>
              <div className="chat-bar">
                <span title={tr`Tryb wolny: po każdym wpisie jest ${pace / 1000} s przerwy`}>
                  <Timer /> {tr`co ${pace / 1000} s`}
                </span>
                {gear}
                <button
                  className="chat-send"
                  aria-label={
                    left ? tr`Wyślij na czat, za ${Math.ceil(left / 1000)} s` : tr('Wyślij na czat')
                  }
                  aria-disabled={left > 0}
                  disabled={!text.trim() || busy}
                  style={{ '--part': Math.min(1, left / (rank ? PACE : pace)) } as CSSProperties}
                >
                  {left ? `${Math.ceil(left / 1000)} s` : tr('Czat')}
                </button>
              </div>
            </form>
          ) : (
            <div className="chat-bar">
              <button type="button" className="chat-login" onClick={login}>
                {tr('Zaloguj się i pisz')}
              </button>
              {gear}
            </div>
          )}
        </div>
      </div>
      {side === 'mail' && ready && <Private {...{ open, players, show }} back={() => setSide(undefined)} />}
      {side === 'blocks' && ready && rank > 0 && (
        <Blocks
          list={blocks}
          undo={(one) => void command(blockOf(one.id)?.until ? 'glos' : 'odban', one)}
          back={() => setSide(undefined)}
        />
      )}
      {picked && (
        <Floating
          label={(picked.post ? tr('Wpis: ') : tr('Gracz: ')) + picked.who.nick}
          anchor={picked.node}
          className="chat-menu"
          close={() => setPicked(undefined)}
        >
          <div className="chat-identity" style={{ '--nick': inkOf(picked.who.id) } as CSSProperties}>
            <strong>
              <From platform={picked.who.platform} />
              {picked.who.nick}
            </strong>
            {picked.post && (
              <small>
                {picked.post.platform} ·{' '}
                {picked.post.boss ? tr('Właściciel czatu') : picked.post.mod ? tr('Moderator') : tr('Gracz')}{' '}
                · {clock(picked.post.t)}
              </small>
            )}
            {player && (
              <span>{tr`${place >= 0 ? '#' + (place + 1) : tr('Poza rankingiem')} · ${percent(player.result)} · Transakcje: ${player.trades}`}</span>
            )}
            {picked.who.platform && (
              <ProfileLink key={picked.who.id} id={picked.who.id} platform={picked.who.platform} />
            )}
          </div>
          {touch && (
            <Mutes
              mute={(seconds) => {
                setPicked(undefined)
                void command('cisza', picked.who, seconds)
              }}
            />
          )}
          {choices(picked).map(([icon, text, run]) => (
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
