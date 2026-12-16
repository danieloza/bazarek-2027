import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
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
import { simulate } from './simulation'
import { useSeason, useSignupOpen } from './stage'
import { useComparison } from './components/ui/Comparisons'
import { Panel, Profile } from './Panel'
import { profileLink } from './profile'
import { curtain, type Route } from './curtain'
import { flyHome } from './flight'
import { prepareVoice } from './voice'
import { Film, type Spot } from './Film'
import { crews, empty, load, platformNick, platforms, store, type Entry } from './model'
import { EMAIL } from './streamers'

const routes: Record<string, Omit<Route, 'go'>> = {
  ranking: { word: 'Ranking', tone: '#d0ff63', from: 'left' },
  porownania: { word: 'Porównania', tone: '#d3c8ff', from: 'center' },
  spolecznosci: { word: 'Społeczności', tone: '#ffa1d6', from: 'edges' },
  spolki: { word: 'Spółki', tone: '#a8dcff', from: 'center' },
  zasady: { word: 'Zasady gry', tone: '#d0ff63', from: 'right' },
}
const PANEL = '#panel'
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
      aria-label="Bazarek 2.0, początek"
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
      Bazarek<sup>2.0</sup>
    </a>
  )
}
export default function App() {
  const [dialog, setDialog] = useState<'play' | 'account' | ''>('')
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
  const [account, setAccount] = useState(savedAccount)
  const { via, streamer } = signed
  // Skład zatwierdzony w tej przeglądarce. Należy do konta, z którego powstał.
  const [saved, setEntry] = useState<Entry | null>(() => load('entry', null))
  // Szkic gościa. Po zatwierdzeniu składu zaczyna się od nowa, żeby nie zdradzał wyboru po wylogowaniu.
  const [draft, setDraft] = useState<Entry>(() => (load('entry', null) ? empty : load('draft', empty)))
  const [step, setStep] = useState(0)
  // Kreator otwarty na zatwierdzonym składzie, żeby go zmienić. Działa do końca zapisów.
  const [editing, setEditing] = useState(false)
  const { phase, stage, month } = useSeason()
  const registrationOpen = useSignupOpen()
  const provider = (via && saved?.provider) || via
  // Strona główna i panel gracza to dwa widoki pod jednym adresem. O wyborze decyduje końcówka adresu.
  const [view, setView] = useState(location.hash)
  const player = platforms.includes(provider) || (provider === EMAIL && !!streamer)
  // Po wylogowaniu strona wygląda jak dla gościa. Skład zostaje w pamięci i wraca po zalogowaniu.
  const entry = player ? saved : null
  const nick = entry?.nick || streamer || platformNick(provider)
  const panel = view === PANEL && player
  const players = useMemo(() => simulate(entry, month), [entry, month])
  const comparison = useComparison(players)
  const [notice, notify] = useState(false)
  const visiting = view.startsWith('#gracz/')
  const profile = visiting
    ? players.find((p) => profileLink(p.nick) === view || p.nick === readNick(view))
    : undefined
  const mine = !!profile?.self || (player && visiting && readNick(view) === nick)
  const separate = panel || !!profile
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
  const enter = (as = provider, asStreamer = streamer) => {
    const go = () => {
      if (location.hash !== PANEL) history.pushState(null, '', PANEL)
      flushSync(() => {
        if (as !== provider) login(as, asStreamer)
        setDialog('')
        setMenu(false)
        setView(PANEL)
      })
      return document.querySelector<HTMLElement>(PANEL + ' h1')
    }
    if (calm()) return void go()
    curtain({ word: saved?.nick || asStreamer || platformNick(as), tone: '#a8dcff', from: 'center', go })
  }
  const leave = () => setView('#start')
  const logout = () => {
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
  const label = entry ? 'Mój skład' : registrationOpen ? 'Zbuduj skład' : 'Zapisy zamknięte'
  useEffect(() => {
    const ids = ['zapisy', 'ranking', 'porownania', 'spolecznosci', 'zasady']
    const visibleSection = () => {
      const styles = getComputedStyle(document.documentElement)
      const offset =
        parseFloat(styles.getPropertyValue('--mast')) + parseFloat(styles.getPropertyValue('--tape'))
      return Math.max(130, offset + 8)
    }
    let threshold = visibleSection()
    const check = () =>
      setActive(
        ids
          .filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? 1000) < threshold)
          .at(-1) || '',
      )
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
      if (!e.key || e.key === 'bazarek.27.entry') setEntry(load('entry', null))
      if (!e.key || e.key === 'bazarek.27.account') setAccount(savedAccount())
    }
    window.addEventListener('storage', sync)
    const restore = () => setEntry(load('entry', null))
    // WebKit po odświeżeniu potrafi zostać na górze. Przy pagehide rozmiar strony
    // może być już inny, więc zapamiętujemy ostatnią pozycję z przewijania.
    const key = 'bazarek.27.scrollY'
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
    const restorePosition = (e: PageTransitionEvent) => {
      if (e.persisted || location.hash) return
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
    const follow = () => setView(location.hash)
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  const screen = profile ? view : panel ? PANEL : ''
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
    // Adres panelu bez zalogowania prowadzi do okna konta.
    if (view === PANEL && !player) setDialog('account')
  }, [view, player])
  return (
    <CompanyMarks active={!!here || !!dialog}>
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
          className={'mast' + (here ? ' dark' : '') + (handy ? ' handy' : '')}
          onClick={(e) => e.stopPropagation()}
        >
          <div onClick={() => setMenu(false)}>
            <Logo home={leave} />
          </div>
          <nav className={menu ? 'open' : ''} aria-label="Nawigacja główna" onClick={() => setMenu(false)}>
            <a className={here === 'ranking' ? 'active' : ''} href="#ranking" onClick={travel}>
              Ranking
            </a>
            <a className={here === 'porownania' ? 'active' : ''} href="#porownania" onClick={travel}>
              Porównania
            </a>
            <a className={here === 'spolecznosci' ? 'active' : ''} href="#spolecznosci" onClick={travel}>
              Społeczności
            </a>
            <button
              className="nav-stocks"
              onClick={() => {
                if (calm()) return play()
                curtain({ ...routes.spolki, go: () => void play() })
              }}
            >
              Spółki
            </button>
            <a className={here === 'zasady' ? 'active' : ''} href="#zasady" onClick={travel}>
              Zasady
            </a>
            {menu && <button onClick={play}>{label} ↗</button>}
            {menu && !profile && player && <button onClick={logout}>Wyloguj się</button>}
          </nav>
          <div className="mast-actions">
            <button
              className="pill solid login"
              aria-current={panel ? 'page' : undefined}
              onClick={() => (!player ? open('account') : panel ? glide(() => 0) : enter())}
            >
              <span>{provider ? nick : 'Zaloguj się'}</span>
              {provider ? <UserRound /> : <ArrowUpRight />}
              {!provider && <UserRound className="who" />}
            </button>
            {here && (
              <button className="pill lime login extra" onClick={play}>
                {label} <ArrowUpRight />
              </button>
            )}
            <button
              className="hamburger"
              aria-label="Menu"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </header>
        <MarketTapes shown={!!here && here !== 'zapisy' && !separate} covered={!!dialog || !!film} />
        {notice && (
          <div role="status" className="profile-notice">
            Nie znaleziono gracza. Sprawdź nick w rankingu.
          </div>
        )}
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
            open={(step) => open('play', step)}
            edit={entry && registrationOpen ? () => edit() : undefined}
          />
        )}
        {landed.current && (
          <main hidden={separate}>
            <Hero
              play={play}
              film={setFilm}
              label={label}
              covered={!!dialog || !!film || separate}
              next={
                stage === 'before' ? { id: 'zapisy', name: 'Zapisy' } : { id: 'ranking', name: 'Ranking' }
              }
            />
            {stage === 'before' && (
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
            />
            <section className="wild-promo">
              <MatrixRain />
              <div className="wrap">
                <WildAce {...(entry ?? draft)} locked={!!entry} />
                <div>
                  <h2>Dzika karta</h2>
                  <p>
                    Karta kolekcjonerska, kryptowaluta czy cena metra kwadratowego mieszkania? Wybierz jeden
                    dodatkowy typ i sprawdź, kto ma najlepsze oko.
                  </p>
                  {entry && (
                    <p>
                      {entry.wild ? (
                        <>
                          Twoja dzika karta: <b>{entry.wild}</b>
                        </>
                      ) : (
                        'Grasz bez dzikiej karty.'
                      )}
                    </p>
                  )}
                  <button className="pill lime" onClick={() => open('play', 1)}>
                    {entry || !registrationOpen
                      ? label
                      : draft.wild
                        ? 'Zmień dziką kartę'
                        : 'Dodaj dziką kartę'}
                    <ArrowUpRight />
                  </button>
                </div>
              </div>
            </section>
            <Rules play={play} label={label} />
          </main>
        )}
        <footer>
          <div className="wrap">
            <Logo home={leave} />
            <a href="https://bazarekfinansowy.pl/" target="_blank" rel="noreferrer">
              Archiwum 2025 i 2026 <ArrowUpRight size={17} />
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
              Na górę <ArrowUp size={17} />
            </a>
          </div>
          <div className="wrap">
            <p>
              Wersja pokazowa. Bezpłatna gra edukacyjna. Wyniki są symulacją. Składy nie są rekomendacjami
              inwestycyjnymi. Wyniki historyczne nie gwarantują przyszłych zysków.
            </p>
            <span className="mono">#bajka #zabawa #gra</span>
          </div>
        </footer>
        <dialog
          ref={modal}
          aria-label={dialog === 'account' ? 'Konto' : 'Twój skład'}
          onCancel={() => setDialog('')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDialog('')
          }}
        >
          {dialog && (
            <div className={'sheet ' + dialog}>
              <button className="close" aria-label="Zamknij" onClick={() => setDialog('')}>
                <X size={21} />
              </button>
              {dialog === 'account' ? (
                <Accounts {...{ streamer, account }} entry={saved} login={enter} proceed={play} />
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
