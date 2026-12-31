import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  useSyncExternalStore,
} from 'react'
import { flushSync } from 'react-dom'
import { ArrowUp, ArrowUpRight, Menu, X, UserRound } from 'lucide-react'
import { register, savedAccount } from './account'
import { calm, glide } from './glide'
import { CompanyMarks } from './Mark'
import { Hero } from './components/ui/Hero'
import { Game, Accounts } from './Game'
import { Dashboard } from './components/ui/web3-bento'
import { MatrixRain } from './components/ui/matrix-code-rain'
import { WildAce } from './components/ui/WildAce'
import { MarketTapes } from './components/ui/market-tape'
import { CompanyBubble } from './components/ui/CompanyBubble'
import { Rules } from './Rules'
import { Signup } from './Signup'
import { Finale } from './Finale'
import { Powered } from './Powered'
import { PRIVACY, TERMS } from './terms'
import { simulate } from './simulation'
import { demo, direct, leaveDemo, VISITOR } from './demo'
import { Guest } from './Guest'
import { Languages } from './Languages'
import { season, useSeason, useSignupOpen } from './stage'
import { useComparison } from './components/ui/Comparisons'
import { Panel, Profile } from './Panel'
import { profileLink } from './profile'
import { Login, useKonto } from './Login'
import { GUEST, konto, landing, learn, live, nickAt, quit, recognize, returned, served } from './konto'
import type { Me } from './cfd/wire'
import { arrive, curtain, type Route } from './curtain'
import { dip } from './dip'
import { flyHome } from './flight'
import { prepareVoice } from './voice'
import { Film, type Spot } from './Film'
import { crews, empty, load, platforms, store, STORE, type Entry } from './model'
import { EMAIL } from './streamers'
import { deskTitle, joined } from './cfd/pass'
import { language, tr, words } from './lang'
import { wildLabel } from './wild'

// Animacja CFD i gra mają własne sceny, więc wczytują się dopiero po wejściu.
const cfdIntro = () => import('./cfd/Intro')
const cfdPrime = () => import('./cfd/prime')
// Po nowym wdrożeniu pliki starej wersji znikają z serwera, więc karta otwarta wcześniej musi się odświeżyć.
const Stale = () => (
  <main className="cfd-wait">
    <p>{tr('Ta część strony się nie wczytała. Pewnie jest już nowsza wersja.')}</p>
    <button className="pill solid" onClick={() => location.reload()}>
      {tr('Odśwież stronę')}
    </button>
  </main>
)
const Regulamin = lazy(() => import('./Regulamin').catch(() => ({ default: Stale })))
const CfdIntro = lazy(() => cfdIntro().catch(() => ({ default: Stale })))
const CfdWatcher = lazy(() => import('./cfd/Watcher').catch(() => ({ default: () => null })))
const CfdBell = lazy(() => import('./cfd/Bell').catch(() => ({ default: () => null })))
const CfdMail = lazy(() => import('./cfd/MailKnob').catch(() => ({ default: () => null })))
// Gra musi być gotowa przed zasłoną, bo nazwa z zasłony siada w nagłówku gry. Skrzynka tak samo.
type Desk = typeof import('./cfd/Desk')
let CfdDesk: Desk['default'] | undefined, CfdInbox: Desk['Inbox'] | undefined
const cfdDesk = () =>
  import('./cfd/Desk').then(
    (module) => {
      CfdDesk = module.default
      CfdInbox = module.Inbox
    },
    () => {
      CfdDesk = CfdInbox = Stale
    },
  )

const routes: Record<string, Omit<Route, 'go'>> = words({
  ranking: { word: 'Ranking', tone: '#d0ff63', from: 'left' },
  wykresy: { word: 'Notowania', tone: '#a8dcff', from: 'center' },
  porownania: { word: 'Porównania', tone: '#d3c8ff', from: 'center' },
  spolecznosci: { word: 'Społeczności', tone: '#ffa1d6', from: 'edges' },
  zasady: { word: 'Zasady gry', tone: '#d0ff63', from: 'right' },
})
const PANEL = '#panel'
// Link dla gościa (?demo=true#cfd) otwiera od razu grę, a strona o niej ma wtedy własny adres.
const CFD = demo ? '#poznaj-cfd' : '#cfd'
const DESK = '#cfd-gra'
const INBOX = '#skrzynka'
function readNick(view: string) {
  try {
    return decodeURIComponent(view.slice('#gracz/'.length))
  } catch {
    return ''
  }
}

function Logo({ home }: { home: () => void }) {
  useEffect(() => void prepareVoice(), [])
  return (
    <a
      className="brand"
      href="#start"
      aria-label={tr('Bazarek 2.0, początek')}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        // Przy ograniczonym ruchu zostaje zwykły link.
        if (calm()) return
        e.preventDefault()
        flyHome(home)
      }}
    >
      <svg
        viewBox="0 0 42 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="5.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="M4 26 16 11l8 10L38 4m-13 1 13-1-.5 13" />
      </svg>
      {tr('Bazarek')}
      <sup>2.0</sup>
    </a>
  )
}
export default function App() {
  const [dialog, setDialog] = useState<'play' | 'account' | ''>('')
  // Czy logo są potrzebne już na górze strony, bo ktoś sięga po dzwonek z gry.
  const [marks, setMarks] = useState(false)
  const [film, setFilm] = useState<Spot | null>(null)
  const [menu, setMenu] = useState(false),
    [active, setActive] = useState('')
  const [signed, setSigned] = useState(() => {
    const streamer = load<string>('streamer', '')
    const via = load<string>('provider', '')
    // Wejście przez e-mail jest ważne tylko razem z nazwą streamera, a platforma tylko ta od konta.
    const known = via === EMAIL ? crews.includes(streamer) : via === savedAccount()?.provider
    return { via: known ? via : '', streamer: known && via === EMAIL ? streamer : '' }
  })
  const [own, setAccount] = useState(savedAccount)
  // Zmiana języka rysuje całą stronę od nowa, ale niczego nie zeruje: wybory i rachunek zostają.
  const lang = useSyncExternalStore(language.subscribe, language.view)
  // Strona z serwerem gry zna gracza z serwera. Bez serwera konto jest tylko w tej przeglądarce.
  const { me, down } = useKonto()
  const account = live
    ? me
      ? { provider: me.platform, since: new Date(me.joined).toISOString() }
      : null
    : own
  const via = live ? (me?.nick ? me.platform : '') : demo ? VISITOR : signed.via,
    streamer = live ? '' : signed.streamer
  // Gra bez konta: rachunek w przeglądarce, bez miejsca w rankingu.
  const [guest, setGuest] = useState(() => live && joined(GUEST))
  // Kto wraca z platformy, czeka pod zasłoną. Dopiero pod nią otwiera się okno albo gra.
  const [hidden, setHidden] = useState(landing)
  useEffect(() => {
    if (!live) return
    const known = learn()
    if (!landing) return
    const scene = () => {
      const { me } = konto.view(),
        fresh = returned === 'ok' && me
      return {
        word: fresh ? me.nick || tr('Jeszcze nick') : '',
        go() {
          flushSync(() => {
            setHidden(false)
            if (me ? !me.nick : returned !== 'ok') setDialog('account')
          })
          return document.querySelector<HTMLElement>(me?.nick ? PANEL + ' h1' : 'dialog h2')
        },
      }
    }
    const ready = () => !document.querySelector('.cfd-wait, .desk-load')
    void arrive(Promise.all([known, [DESK, INBOX].includes(location.hash) && cfdDesk()]), scene, ready)
  }, [])
  // Skład zatwierdzony w tej przeglądarce. Należy do konta, z którego powstał.
  const [saved, setEntry] = useState<Entry | null>(() => load('entry', null))
  // Szkic gościa. Po zatwierdzeniu składu zaczyna się od nowa, żeby nie zdradzał wyboru po wylogowaniu.
  const [draft, setDraft] = useState<Entry>(() => (load('entry', null) ? empty : load('draft', empty)))
  const [step, setStep] = useState(0)
  // Kreator otwarty na zatwierdzonym składzie, żeby go zmienić.
  const [editing, setEditing] = useState(false)
  const { phase, stage, month } = useSeason()
  const registrationOpen = useSignupOpen()
  const provider = (!live && via && saved?.provider) || via
  // Strona główna i panel gracza to dwa widoki pod jednym adresem. O wyborze decyduje końcówka adresu.
  const [view, setView] = useState(direct)
  // Link do logowania dla streamerów wyśle dopiero serwer, więc na razie ma go tylko tryb pokazowy.
  const player = platforms.includes(provider) || demo || (season && provider === EMAIL && !!streamer)
  // Po wylogowaniu strona wygląda jak dla gościa. Skład zostaje w pamięci i wraca po zalogowaniu.
  const entry = player && (!live || saved?.provider === provider) ? saved : null
  const nick = live ? nickAt(provider) : entry?.nick || streamer || nickAt(provider)
  // Kto właśnie wraca z logowania, czeka chwilę na odpowiedź serwera.
  const asking =
    live && me === undefined && !down && ((!guest && (view === PANEL || view === DESK)) || view === INBOX)
  const gamer = player || guest
  const panel = view === PANEL && player
  const desk = view === DESK && gamer
  // Prywatne wiadomości ma tylko gracz z konta, który przyjął warunki gry.
  const writes = live && !!me?.nick && me.rules > 0
  const inbox = view === INBOX && writes
  // Gra jest tylko dla zalogowanych. Gość pod jej adresem trafia na stronę, która ją tłumaczy.
  const cfd = view === CFD || ((view === DESK || view === INBOX) && !gamer && !asking)
  const terms = view === TERMS || (served && view === PRIVACY)
  const [bright, setBright] = useState(true)
  const mast = useRef<HTMLElement>(null)
  const players = useMemo(() => simulate(entry, month), [entry, month, lang])
  const comparison = useComparison(players)
  const [notice, notify] = useState(false)
  const visiting = view.startsWith('#gracz/')
  const profile = visiting
    ? players.find((p) => profileLink(p.nick) === view || p.nick === readNick(view))
    : undefined
  const mine = !!profile?.self || (player && visiting && readNick(view) === nick)
  const separate = panel || desk || inbox || cfd || terms || asking || !!profile
  const here = separate ? 'panel' : active
  // Na telefonie główny przycisk stoi w nagłówku, gdy ma dokąd prowadzić. Konto zwija się wtedy do ikony.
  const handy = !separate && !!active && (registrationOpen || !!entry)
  // Własny nick prowadzi do panelu. Powrót ma wtedy trafić w to samo miejsce listy, jak po cudzym profilu.
  const viaNick = useRef(false)
  useLayoutEffect(() => {
    if (!visiting || (profile && !mine)) return
    viaNick.current = mine
    const dest = mine ? PANEL : '#ranking'
    history.replaceState(null, '', dest)
    setView(dest)
    if (!mine) {
      notify(true)
      document.getElementById('ranking')?.scrollIntoView({ behavior: 'instant' })
    }
  }, [visiting, profile, mine])
  // Kto nie ma jeszcze skrzynki, zaczyna od gry i jej warunków.
  useLayoutEffect(() => {
    if (view !== INBOX || inbox || asking || cfd) return
    const dest = live ? DESK : CFD
    history.replaceState(null, '', dest)
    setView(dest)
  }, [view, inbox, asking, cfd])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => notify(false), 4600)
    return () => clearTimeout(id)
  }, [notice])
  // Strona główna powstaje przy pierwszym wejściu, a potem tylko chowa się za panelem.
  const landed = useRef(false)
  if (!separate) landed.current = true
  const modal = useRef<HTMLDialogElement>(null)
  const open = (page: 'play' | 'account', i = 0) => {
    setMenu(false)
    setStep(i)
    setDialog(page)
  }
  const login = (via: string, streamer = '') => {
    if (platforms.includes(via)) {
      const own = register(via)
      setAccount(own)
      // Inna karta mogła przed chwilą założyć konto przez inną platformę.
      if (own.provider !== via) return
    }
    store('provider', via)
    store('streamer', streamer)
    setSigned({ via, streamer })
  }
  const play = () => open('play')
  // Zmiana składu zaczyna się od tego, co zatwierdzone. Nick i konto zostają.
  const edit = (i = 0) => {
    if (!entry) return
    setDraft({ ...entry, accepted: false })
    setEditing(true)
    open('play', i)
  }
  // Ekipa wybrana na stronie czeka już w kreatorze.
  const join = (team: string) => {
    setDraft({ ...draft, team })
    open('play', draft.picks.length === 4 ? 2 : 0)
  }
  // Wejście do panelu. Nick wyrasta na świecach i siada w nagłówku.
  const enter = (as = provider, asStreamer = streamer, to = PANEL) => {
    const go = () => {
      if (location.hash !== to) history.pushState(null, '', to)
      flushSync(() => {
        if (as !== provider) login(as, asStreamer)
        setDialog('')
        setMenu(false)
        setView(to)
      })
      return document.querySelector<HTMLElement>(to + ' h1')
    }
    if (calm()) return void go()
    const nick = (!live && (saved?.nick || asStreamer)) || nickAt(as)
    curtain(
      to === DESK
        ? { word: live && plays ? tr('Gra CFD') : deskTitle(nick), tone: '#d0ff63', from: 'edges', go }
        : to === INBOX
          ? { word: tr('Skrzynka'), tone: '#ffa1d6', from: 'right', go }
          : { word: nick, tone: '#a8dcff', from: 'center', go },
    )
  }
  // Logowanie zaczęte na stronie CFD wraca do CFD.
  const loginFrom = (as: string, asStreamer?: string) => enter(as, asStreamer, cfd ? DESK : PANEL)
  const trade = () => (gamer ? void cfdDesk().then(() => enter(provider, streamer, DESK)) : open('account'))
  const read = () => void cfdDesk().then(() => enter(provider, streamer, INBOX))
  const playAsGuest = () => {
    setGuest(true)
    void cfdDesk().then(() => enter(provider, streamer, DESK))
  }
  const [, deskReady] = useState(0)
  useEffect(() => {
    if ((desk || inbox || cfd) && !CfdDesk) void cfdDesk().then(() => deskReady(1))
  }, [desk, inbox, cfd])
  const discover = (e?: MouseEvent) => {
    const go = () => {
      history.pushState(null, '', CFD)
      setMenu(false)
      setView(CFD)
    }
    const prepare = () =>
      void cfdPrime().then(
        ({ prime }) => prime(),
        () => {},
      )
    void dip(go, prepare, e?.currentTarget)
  }
  const plays = live && me?.nick ? me.rules > 0 : gamer && joined(nick)
  const toCfd = plays ? trade : discover
  const cfdDoor = {
    label: plays ? tr('Graj w CFD') : tr('Poznaj grę CFD'),
    go: toCfd,
    warm: () => void Promise.all([cfdIntro(), cfdPrime()]).catch(() => {}),
  }
  const leave = () => setView('#start')
  // Wyjście z gry na stronę główną, tak żeby przycisk „wstecz” wracał do gry.
  const home = () => {
    history.pushState(null, '', '#start')
    leave()
    scrollTo({ top: 0, behavior: 'instant' })
  }
  const [stuck, setStuck] = useState(false)
  const logout = async () => {
    if (demo) return leaveDemo('#start')
    // Wylogowanie kończy sesję na serwerze. Bez jego odpowiedzi gracz dalej byłby zalogowany.
    if (live && !(await quit())) {
      setStuck(true)
      setTimeout(() => setStuck(false), 4600)
      return
    }
    history.replaceState(null, '', '#start')
    setMenu(false)
    login('')
    leave()
  }
  // Klik w menu. Otwieranie w nowej karcie i ograniczony ruch zostają przy zwykłym linku.
  const travel = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || calm()) return
    e.preventDefault()
    const { hash } = e.currentTarget
    curtain({
      ...routes[hash.slice(1)],
      go: () => {
        // Z panelu najpierw trzeba odsłonić stronę główną.
        flushSync(() => setView(hash))
        const section = document.querySelector(hash)!
        if (location.hash === hash) section.scrollIntoView({ behavior: 'instant' })
        else location.hash = hash
        return section.querySelector('h2')
      },
    })
  }
  const label = entry ? tr('Mój skład') : registrationOpen ? tr('Zbuduj skład') : tr('Zapisy zamknięte')
  useEffect(() => {
    // Pod notowaniami jest tabela graczy, czyli dalej ranking.
    const ids = ['kropka', 'zapisy', 'ranking', 'wykresy', 'gracze', 'porownania', 'spolecznosci', 'zasady']
    const visibleSection = () => {
      const styles = getComputedStyle(document.documentElement)
      const offset =
        parseFloat(styles.getPropertyValue('--mast')) + parseFloat(styles.getPropertyValue('--tape'))
      return Math.max(130, offset + 8)
    }
    let threshold = visibleSection()
    const check = () => {
      const id = ids
        .filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? 1000) < threshold)
        .at(-1)
      setActive(id === 'gracze' ? 'ranking' : id || '')
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false)
    }
    const resize = () => {
      threshold = visibleSection()
      check()
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', resize)
    check()
    return () => {
      window.removeEventListener('scroll', check)
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  useEffect(() => {
    if (!dialog) setEditing(false)
    if (!dialog) return
    const d = modal.current!
    d.showModal()
    // Okno samo zaznacza krzyżyk, a kto ma wpisać nick, chce od razu pisać.
    d.querySelector<HTMLElement>('.join-field input')?.focus({ preventScroll: true })
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = ''
    }
  }, [dialog])
  useEffect(() => {
    // Szkic do zmiany składu jest tylko w tym oknie.
    if (!editing) store('draft', draft)
  }, [draft, editing])
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (!e.key || e.key === STORE + 'entry') setEntry(load('entry', null))
      if (!e.key || e.key === STORE + 'account') setAccount(savedAccount())
    }
    window.addEventListener('storage', sync)
    const restore = () => setEntry(load('entry', null))
    // WebKit po odświeżeniu potrafi zostać na górze. Przy pagehide rozmiar strony
    // może być już inny, więc zapamiętujemy ostatnią pozycję z przewijania.
    const key = STORE + 'scrollY'
    let position = scrollY
    const track = () => {
      position = scrollY
    }
    const savePosition = () => {
      try {
        if (!location.hash) sessionStorage.setItem(key, String(position))
        else sessionStorage.removeItem(key)
      } catch {
        // Przeglądarka może zablokować pamięć karty.
      }
    }
    const restorePosition = ({ persisted }: { persisted: boolean }) => {
      if (persisted || location.hash) return
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      if (nav?.type !== 'reload') return
      try {
        const y = Number(sessionStorage.getItem(key))
        if (y > 0)
          requestAnimationFrame(() => {
            if (!location.hash && !scrollY) scrollTo({ top: y, behavior: 'instant' })
          })
      } catch {
        // Zostaje domyślne zachowanie przeglądarki.
      }
    }
    window.addEventListener('scroll', track, { passive: true })
    window.addEventListener('pageshow', restorePosition)
    // Strona, która czekała na słownik, powstaje już po tym zdarzeniu.
    if (document.readyState === 'complete') restorePosition({ persisted: false })
    window.addEventListener('pagehide', savePosition)
    window.addEventListener('pageshow', restore)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('scroll', track)
      window.removeEventListener('pageshow', restorePosition)
      window.removeEventListener('pagehide', savePosition)
      window.removeEventListener('pageshow', restore)
    }
  }, [])
  useEffect(() => {
    const follow = () => setView(direct())
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  const screen = profile || terms ? view : panel ? PANEL : desk ? DESK : inbox ? INBOX : cfd ? CFD : ''
  const was = useRef(screen)
  useLayoutEffect(() => {
    if (was.current === screen) return
    const visited = was.current.startsWith('#gracz/') || viaNick.current
    const back = visited && !screen ? history.state?.listY : undefined
    if (!screen) viaNick.current = false
    was.current = screen
    // Ukryte sekcje miały zerowy rozmiar, więc muszą zmierzyć się od nowa.
    window.dispatchEvent(new Event('resize'))
    if (typeof back === 'number') {
      scrollTo({ top: back, behavior: 'instant' })
      return
    }
    const target = screen ? null : document.getElementById(location.hash.slice(1))
    if (target) target.scrollIntoView({ behavior: 'instant' })
    else scrollTo({ top: 0, behavior: 'instant' })
  }, [screen])
  useEffect(() => {
    // Adres panelu, gry albo skrzynki bez zalogowania prowadzi do okna konta.
    if (!hidden && !asking && (view === PANEL ? !player : (view === DESK || view === INBOX) && !gamer))
      setDialog('account')
  }, [view, player, gamer, asking, hidden])
  useEffect(() => {
    // Po nieudanym logowaniu okno mówi, co się stało, a po pierwszym udanym pyta o nick, jeśli platforma go nie dała.
    if (live && !hidden && ((returned && returned !== 'ok' && !me) || (me && !me.nick))) setDialog('account')
  }, [me?.id, me?.nick, hidden])
  // Wybrany nick wyrasta na świecach, a pod nimi zamyka się okno. Kto szedł do gry, już w niej jest.
  const settle = async (me: Me) => {
    const go = () => {
      flushSync(() => {
        recognize(me)
        setDialog('')
      })
      return document.querySelector<HTMLElement>(PANEL + ' h1')
    }
    if (view === DESK) await cfdDesk()
    if (calm() || !(await curtain({ word: me.nick!, tone: '#d0ff63', from: 'edges', go }))) go()
  }
  const named = useRef(!!me?.nick)
  useEffect(() => {
    if (live && me?.nick && !named.current) setDialog((now) => (now === 'account' ? '' : now))
    named.current = !!me?.nick
  }, [me?.nick])
  return (
    <CompanyMarks active={!!here || !!dialog || marks}>
      <div
        id="start"
        onClick={(e) => {
          setMenu(false)
          if (
            !separate &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.shiftKey &&
            (e.target as Element).closest('a[href^="#gracz/"]')
          )
            history.replaceState({ ...history.state, listY: scrollY }, '')
        }}
      >
        <header
          ref={mast}
          className={
            'mast' +
            (here && !(cfd && bright) ? ' dark' : '') +
            (handy ? ' handy' : '') +
            (plays && !desk ? ' belled' : '') +
            (writes ? ' mailed' : '')
          }
          onClick={(e) => e.stopPropagation()}
        >
          <div onClick={() => setMenu(false)}>
            <Logo home={leave} />
          </div>
          <nav
            className={menu ? 'open' : ''}
            aria-label={tr('Nawigacja główna')}
            onClick={() => setMenu(false)}
          >
            <a className={here === 'ranking' ? 'active' : ''} href="#ranking" onClick={travel}>
              {tr('Ranking')}
            </a>
            <a className={here === 'wykresy' ? 'active' : ''} href="#wykresy" onClick={travel}>
              {tr('Notowania')}
            </a>
            <a className={here === 'porownania' ? 'active' : ''} href="#porownania" onClick={travel}>
              {tr('Porównania')}
            </a>
            <a className={here === 'spolecznosci' ? 'active' : ''} href="#spolecznosci" onClick={travel}>
              {tr('Społeczności')}
            </a>
            <a className={here === 'zasady' ? 'active' : ''} href="#zasady" onClick={travel}>
              {tr('Zasady')}
            </a>
            {menu && <button onClick={play}>{label} ↗</button>}
            {menu && !profile && player && (
              <button onClick={logout}>{demo ? tr('Wyjdź z demo') : tr('Wyloguj się')}</button>
            )}
            {menu && <Languages />}
          </nav>
          <div className="mast-actions">
            {writes && (
              <Suspense fallback={<span className="cfd-mail" />}>
                <CfdMail near={desk || inbox} here={inbox} visit={read} />
              </Suspense>
            )}
            <Languages />
            {/* Gra ma własny dzwonek na swoim pasku. */}
            {plays && !desk && (
              <Suspense fallback={<span className="cfd-bell" />}>
                <CfdBell key={nick} nick={nick} visit={trade} warm={() => setMarks(true)} />
              </Suspense>
            )}
            {demo ? (
              <Guest panel={panel ? undefined : () => enter()} login={() => leaveDemo(desk ? DESK : PANEL)} />
            ) : (
              <button
                className="pill solid login"
                aria-current={panel ? 'page' : undefined}
                // Z dzwonkiem przycisk bywa samą ikoną.
                title={provider ? nick : undefined}
                onClick={() => (!player ? open('account') : panel ? glide(() => 0) : enter())}
              >
                <span>{provider ? nick : me ? tr('Wybierz nick') : tr('Zaloguj się')}</span>
                {provider ? <UserRound /> : <ArrowUpRight />}
                {!provider && <UserRound className="who" />}
              </button>
            )}
            {here && !cfd && !desk && !inbox && (
              <button className="pill lime login extra" onClick={play}>
                {label} <ArrowUpRight />
              </button>
            )}
            <button
              className="hamburger"
              aria-label={tr('Menu')}
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </header>
        <MarketTapes
          shown={!!here && here !== 'zapisy' && here !== 'kropka' && !separate}
          covered={!!dialog || !!film}
        />
        {notice && (
          <div role="status" className="profile-notice">
            {tr('Nie znaleziono gracza. Sprawdź nick w rankingu.')}
          </div>
        )}
        {stuck && (
          <div role="alert" className="profile-notice">
            {tr('Serwer gry nie odpowiada, więc dalej jesteś w grze. Spróbuj wylogować się za chwilę.')}
          </div>
        )}
        {asking && <main className="cfd-wait" aria-busy="true" />}
        {profile && !mine && (
          <Profile
            key={profile.nick + phase}
            players={players}
            self={profile}
            compare={player && entry ? () => comparison.pair(profile) : undefined}
          />
        )}
        {panel && (
          <Panel
            key={phase}
            {...{ entry, draft, provider, nick, account, logout }}
            cfd={toCfd}
            open={(step) => open('play', step)}
            edit={entry && registrationOpen ? () => edit() : undefined}
          />
        )}
        {terms && (
          <Suspense fallback={<main className="cfd-wait" />}>
            <Regulamin privacy={view === PRIVACY} key={view} />
          </Suspense>
        )}
        {cfd && (
          <Suspense fallback={<div className="cfd-wait" />}>
            <CfdIntro
              header={mast}
              bright={setBright}
              start={trade}
              label={plays ? tr('Wejdź do gry') : tr('Zagraj za fake money')}
              home={home}
            />
          </Suspense>
        )}
        {desk &&
          (CfdDesk ? (
            <CfdDesk
              key={nick}
              nick={nick}
              doors={{
                about: () => discover(),
                leave: home,
                account: () => (demo ? leaveDemo(DESK) : player ? enter() : open('account')),
                logout,
              }}
            />
          ) : (
            <main className="cfd-wait" />
          ))}
        {inbox && (CfdInbox ? <CfdInbox nick={nick} leave={trade} /> : <main className="cfd-wait" />)}
        {/* Pozycje, zlecenia i alarmy działają na całej stronie, więc powiadomienia też. */}
        {(desk || plays) && (
          <Suspense>
            <CfdWatcher key={nick} nick={nick} inside={!!desk} visit={trade} warm={() => setMarks(true)} />
          </Suspense>
        )}
        {landed.current && (
          <main hidden={separate}>
            <Hero
              play={play}
              film={setFilm}
              label={label}
              cfd={cfdDoor}
              covered={!!dialog || !!film || separate}
              next={
                !season
                  ? { id: 'kropka', name: tr('Co dalej') }
                  : stage === 'before'
                    ? { id: 'zapisy', name: tr('Zapisy') }
                    : { id: 'ranking', name: tr('Ranking') }
              }
            />
            {!season && (
              <Finale {...{ entry, play, join, label }} team={(entry ?? draft).team} cfd={cfdDoor} />
            )}
            {season && stage === 'before' && (
              <Signup
                {...{ entry, play, join, label }}
                team={entry?.team || streamer || draft.team}
                fixed={!!entry || !!streamer}
              />
            )}
            {/* Zmiana etapu zaczyna wykresy i listy od nowa, na właściwym miesiącu. */}
            <Dashboard
              key={phase}
              {...{ players, comparison, play, label, provider, nick }}
              mine={player ? () => enter() : undefined}
              join={entry || streamer || !registrationOpen ? undefined : join}
            />
            <section className="wild-promo">
              <MatrixRain />
              <div className="wrap">
                <WildAce {...(entry ?? draft)} locked={!!entry} />
                <div>
                  <h2>{tr('Dzika karta')}</h2>
                  <p>
                    {tr(
                      'Karta kolekcjonerska, kryptowaluta czy cena metra kwadratowego mieszkania? Wybierz jeden dodatkowy typ i sprawdź, kto ma najlepsze oko.',
                    )}
                  </p>
                  {entry && (
                    <p>
                      {entry.wild ? (
                        <>
                          {tr('Twoja dzika karta:')} <b>{wildLabel(entry.wild)}</b>
                        </>
                      ) : (
                        tr('Grasz bez dzikiej karty.')
                      )}
                    </p>
                  )}
                  <button className="pill lime" onClick={() => open('play', 1)}>
                    {entry || !registrationOpen
                      ? label
                      : draft.wild
                        ? tr('Zmień dziką kartę')
                        : tr('Dodaj dziką kartę')}
                    <ArrowUpRight />
                  </button>
                </div>
              </div>
            </section>
            <Rules play={play} label={label} />
          </main>
        )}
        {/* Gra CFD ma całą stronę dla siebie, więc stopka Bazarka zostaje poza nią. */}
        {!desk && !inbox && (
          <footer>
            <div className="wrap">
              <Logo home={leave} />
              <a href={TERMS}>{tr('Regulamin')}</a>
              {served && <a href={PRIVACY}>{tr('Prywatność')}</a>}
              <a href="https://bazarekfinansowy.pl/" target="_blank" rel="noreferrer">
                {'bazarekfinansowy.pl'} <ArrowUpRight size={17} />
              </a>
              <a
                href={separate ? view : '#start'}
                onClick={(e) => {
                  if (profile) {
                    e.preventDefault()
                    glide(() => 0)
                  }
                }}
              >
                {tr('Na górę')} <ArrowUp size={17} />
              </a>
            </div>
            <div className="wrap">
              <p>
                {tr(
                  'Bezpłatna gra edukacyjna. Składy nie są rekomendacjami inwestycyjnymi. Wyniki historyczne nie gwarantują przyszłych zysków.',
                )}
              </p>
              <span className="mono">{tr('#bajka #zabawa #gra')}</span>
              <Powered />
            </div>
          </footer>
        )}
        <dialog
          ref={modal}
          aria-label={dialog === 'account' ? tr('Konto') : tr('Twój skład')}
          onCancel={() => setDialog('')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDialog('')
          }}
        >
          {dialog && (
            <div className={'sheet ' + dialog}>
              <button className="close" aria-label={tr('Zamknij')} onClick={() => setDialog('')}>
                <X size={21} />
              </button>
              {dialog === 'account' && live ? (
                <Login
                  place={view === INBOX ? INBOX : cfd || desk ? DESK : PANEL}
                  guest={cfd ? playAsGuest : undefined}
                  proceed={cfd || desk ? undefined : play}
                  named={settle}
                />
              ) : dialog === 'account' ? (
                <Accounts
                  {...{ streamer, account }}
                  entry={saved}
                  login={loginFrom}
                  proceed={cfd ? undefined : play}
                />
              ) : (
                <Game
                  {...{ provider, streamer, account, login, entry, draft, setDraft, step, setStep, editing }}
                  owner={saved}
                  save={(next) => {
                    setEditing(false)
                    setEntry(next)
                    setDraft(empty)
                  }}
                  panel={player ? (panel ? () => setDialog('') : () => enter()) : undefined}
                  close={() => setDialog('')}
                />
              )}
            </div>
          )}
        </dialog>
        {film && <Film from={film} close={() => setFilm(null)} />}
        <CompanyBubble />
      </div>
    </CompanyMarks>
  )
}
