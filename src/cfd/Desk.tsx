import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import {
  Bell,
  BellRing,
  Columns2,
  Expand,
  Grid2x2,
  LayoutPanelLeft,
  Maximize2,
  Menu as MenuIcon,
  Minimize2,
  Move,
  Pencil,
  PhoneCall,
  RotateCcw,
  Rows2,
  SlidersHorizontal,
  Square,
} from 'lucide-react'
import { fireworks } from '../components/ui/fireworks'
import { dip } from '../dip'
import { calm } from '../glide'
import { demo } from '../demo'
import { GUEST, konto, live } from '../konto'
import { load, percent, store } from '../model'
import { Arrange, plainTiles } from './Arrange'
import { lacking, Moves, Ranking, Tabs } from './Board'
import { Cell, Steps } from './Cell'
import { Chat, ChatKnob } from './Chat'
import { primeCandles } from './Chart'
import { moneyOf, originOf, useDeals, type Deal } from './deal'
import { AiMark } from './AiMark'
import { Alarms, Hours, News, Sheet } from './Drawers'
import { deskOf, type Desk as Store, type View } from './engine'
import { date, dollars, quote, remaining } from './format'
import { Grip } from './Grip'
import { Icon, toned } from './Icon'
import { Insight } from './Insight'
import { returnOf, START, triesOf } from './ledger'
import { Journal } from './Journal'
import { Leftovers } from './Leftovers'
import { Loading, useArrival } from './Loading'
import {
  counts,
  inkOn,
  intervals,
  panels,
  plans,
  readLook,
  saveLook,
  usual,
  type Count,
  type Look,
  type Panel,
  type Plan,
} from './look'
import { Looks } from './Looks'
import { assetOf } from './market'
import { Mine, type Shelf } from './Mine'
import { Switch } from './News'
import { noticesOf, unread } from './notices'
import type { Pal } from './mail'
import { Order, type Slip } from './Order'
import { Item, Menu, useLeave } from './Pop'
import { Analysis } from './Analysis'
import { Peek, PlayerCard } from './Player'
import { Practice } from './Practice'
import { Rail, Signal, useLink, type Drawer, type Goal } from './Rail'
import { Tour, tourFrom } from './Tour'
import { StudyMenu, type Report } from './StudyMenu'
import { Swap } from './Swap'
import { Terms } from './Terms'
import { inRow, zones, type Block, type Tile, type Zone } from './tiles'
import { guideOf, Tools, type Hand } from './Tools'
import { Watch } from './Watch'
import './desk.css'
import './terminal.css'
import './tiles.css'
import { tr, words, ordinal } from '../lang'

// Skrzynka przychodzi razem z grą: ma jej style, a przejście między nimi nie czeka na pobieranie.
export { Inbox } from './Inbox'

// Po przyjęciu warunków kwota na rachunku liczy się od zera.
function useFill(target: number, run: boolean) {
  const [part, setPart] = useState(run && !calm() ? 0 : 1)
  useEffect(() => {
    if (!run || calm()) return
    let frame = 0
    const began = performance.now()
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - began) / 1400))
      setPart(1 - (1 - k) ** 4)
      if (k < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [run])
  return target * part
}

export type Doors = {
  about: () => void
  leave: () => void
  account: () => void
  logout: () => void
}
const drawers: Record<Exclude<Drawer, 'news'>, string> = words({
  journal: 'Dziennik rundy',
  alarms: 'Alarmy cenowe',
  hours: 'Godziny rynków',
})
const countNames: Record<Count, string> = words({
  1: 'Jeden wykres',
  2: 'Dwa wykresy obok siebie',
  4: 'Cztery wykresy naraz',
})
const countIcons = { 1: Square, 2: Columns2, 4: Grid2x2 }
const planIcons = { usual: LayoutPanelLeft, tall: Columns2, flat: Rows2 }

// Na węższym ekranie kafelki stoją jeden pod drugim. Ta sama granica jest w stylach.
const slim = matchMedia('(max-width: 1139px)')
const onSlim = (notify: () => void) => {
  slim.addEventListener('change', notify)
  return () => slim.removeEventListener('change', notify)
}

// Menu gry na mniejszym ekranie, wysuwane z dołu.
function Pocket({ close, children }: { close: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current!.querySelector('button')?.focus({ preventScroll: true }), [])
  useLeave(
    box,
    close,
    (target) => !!target.closest('.desk-menu'),
    () => document.querySelector<HTMLElement>('.desk-menu'),
  )
  return <div ref={box}>{children}</div>
}

function Floor({
  desk,
  view,
  nick,
  doors,
  fresh,
  practise,
  probe,
  insight,
  setInsight,
}: {
  desk: Store
  view: View
  nick: string
  doors: Doors
  fresh: boolean
  // Otwiera trening na historii, od instrumentu z wykresu.
  practise: (asset: string, from?: Element) => void
  // Pełna analiza na całej stronie. Kafelek obok wykresu pamięta gra, więc po powrocie dalej jest otwarty.
  probe: (asset: string, tab: 'company' | 'mine', from: Element) => void
  insight: boolean
  setInsight: (open: boolean) => void
}) {
  const { account, round, now, burn } = view
  const notices = noticesOf(nick),
    box = useSyncExternalStore(notices.subscribe, notices.view)
  const link = useLink(view)
  const [look, setLook] = useState(readLook)
  const latest = useRef(look)
  const dress = (part: Partial<Look>) => {
    latest.current = { ...latest.current, ...part }
    setLook(latest.current)
    saveLook(latest.current)
  }
  const [peek, setPeek] = useState<boolean | null>(null)
  const [who, setWho] = useState<Pal>()
  const [dressing, setDressing] = useState(false)
  const [wide, setWide] = useState(false)
  const [spot, setSpot] = useState(0)
  const [hand, setHand] = useState<Hand>({ tool: 'cross' })
  const [kit, setKit] = useState(false)
  // Ile razy gracz zresetował każdy z wykresów i gdzie ostatnio.
  const [cleared, setCleared] = useState({ times: [0, 0, 0, 0], asset: '' })
  const [drawer, setDrawer] = useState<Drawer | ''>('')
  const [pocket, setPocket] = useState(false)
  const [shelf, setShelf] = useState<Shelf>('open')
  const { dealOf, drop } = useDeals(view, desk, () => setShelf('orders'))
  const [trial, setTrial] = useState<Report>()
  const on = (panel: Panel) => !look.off.includes(panel)
  const narrow = useSyncExternalStore(onSlim, () => slim.matches)
  // Czat na komputerze zostaje otwarty do następnego razu, a na telefonie zawsze zaczyna schowany.
  const [talk, setTalk] = useState<boolean>(() => live && !slim.matches && load('czat', false))
  const flipTalk = () => {
    // Czat i kafelek analizy stoją w tym samym miejscu, więc widać jedno z nich.
    const next = insight || !talk
    setInsight(false)
    setTalk(next)
    if (!narrow) store('czat', next)
  }
  // Czat czeka pod kafelkiem i wraca po jego zamknięciu.
  const flipInsight = () => {
    if (narrow) setTalk(false)
    setInsight(!insight)
  }
  const clearLane = () => {
    setTalk(false)
    setInsight(false)
  }
  // Tryb przesuwania kafelków.
  const [arranging, setArranging] = useState(false)
  // Zwinięte zlecenie wysuwa się, gdy gracz zaczyna coś ustawiać na wykresie, i chowa po transakcji.
  const [slip, setSlip] = useState<Slip>('')
  const settle = () => setTimeout(() => setSlip(''), calm() ? 0 : 650)
  const sliding = (deal: Deal, own = false): Deal => ({
    ...deal,
    change(part) {
      if (!own) setSlip((now) => now || 'auto')
      deal.change(part)
    },
    target(price) {
      if (!own && price !== null) setSlip((now) => now || 'auto')
      deal.target(price)
    },
    open(long) {
      deal.open(long)
      settle()
    },
    place() {
      deal.place()
      settle()
    },
  })
  useEffect(() => {
    if (!wide || dressing) return
    const shrink = (e: KeyboardEvent) => e.key === 'Escape' && setWide(false)
    document.addEventListener('keydown', shrink)
    return () => document.removeEventListener('keydown', shrink)
  }, [wide, dressing])

  const active = Math.min(spot, look.count - 1),
    cell = look.cells[active],
    asset = assetOf(cell.asset),
    { price, day: change, open: trading } = view.quotes.get(asset.id)!,
    origin = originOf(asset, view)
  const setCell = (i: number, part: Partial<Look['cells'][number]>) =>
    dress({ cells: latest.current.cells.map((c, j) => (j === i ? { ...c, ...part } : c)) })
  const choose = (id: string) => {
    setCell(active, { asset: id })
    drop()
  }
  // Wykres znowu wygląda jak na początku. Rysunki, wskaźniki, pozycje, instrument i czas świecy zostają.
  const untangle = () => {
    setHand({ tool: 'cross' })
    setKit(false)
    setCleared(({ times }) => ({ times: times.map((n, i) => n + +(i === active)), asset: asset.id }))
    dress({ slot: usual.slot, scale: usual.scale, hide: [] })
  }
  // Kliknięte powiadomienie pokazuje swój instrument na wykresie.
  const { asked } = box
  useEffect(() => {
    if (asked) choose(asked.asset)
  }, [asked])
  const deal = sliding(dealOf(asset.id), true)

  const reveal = (panel: 'mine' | 'rank') => {
    dress({ off: latest.current.off.filter((p) => p !== panel) })
    setWide(false)
    // Czat stoi na prawej kolumnie, więc oddaje ją panelowi, który w niej leży.
    if (!narrow && document.querySelector('.desk-side .desk-' + panel)) clearLane()
    requestAnimationFrame(() => {
      const node = document.querySelector<HTMLElement>('.desk-' + panel)
      node?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' })
      node?.focus({ preventScroll: true })
      if (!calm()) node?.animate([{ outlineColor: look.up }, { outlineColor: 'transparent' }], 1400)
    })
  }
  // Samouczek mówi o całej grze, więc zamyka wszystko, co ją zasłania.
  const teach = (from: number) => {
    setWide(false)
    setDrawer('')
    setDressing(false)
    setArranging(false)
    clearLane()
    setWho(undefined)
    setTour(from)
  }
  const go = (goal: Goal) => {
    setPocket(false)
    if (goal === 'start') doors.leave()
    else if (goal === 'about') doors.about()
    else if (goal === 'account') doors.account()
    else if (goal === 'logout') doors.logout()
    else if (goal === 'insight') flipInsight()
    else if (goal === 'drill')
      practise(asset.id, document.querySelector(".desk-rail:not(.pocket) [data-goal='drill']") ?? undefined)
    else if (goal === 'mine' || goal === 'rank') {
      if (goal === 'mine') setShelf('open')
      reveal(goal)
    } else if (goal === 'look') setDressing(!dressing)
    else if (goal === 'tour') teach(0)
    else setDrawer(drawer === goal ? '' : goal)
  }
  const total = useFill(view.value, fresh)
  // Po przyjęciu warunków panele siadają na swoich miejscach, a wykres rysuje się od lewej.
  const [landing, setLanding] = useState(fresh && !calm())
  useEffect(() => {
    if (!landing) return
    const timer = setTimeout(() => setLanding(false), 1800)
    return () => clearTimeout(timer)
  }, [landing])
  const arriving = useArrival(fresh)
  // Świeca czeka, aż panele usiądą na miejscach. Margin call jest ważniejszy niż samouczek.
  const [tour, setTour] = useState<number>()
  useEffect(() => {
    if (landing) return
    const from = tourFrom(fresh)
    if (from !== undefined) teach(from)
  }, [landing])
  useEffect(() => {
    if (burn) setTour(undefined)
  }, [burn])
  // Nowe podejście zaczyna się przyciskiem w miejscu zlecenia, więc czat go nie zasłania.
  useEffect(() => {
    if (account.out && !narrow) clearLane()
  }, [account.out])
  const place = view.rows.findIndex((row) => row.self) + 1
  // Na serwerze do rankingu wchodzi się po kilku zamkniętych pozycjach, a do końca 2026 roku z pierwszą otwartą.
  const idle =
    !view.server || !view.synced
      ? undefined
      : konto.view().me?.hidden
        ? tr('nick ukryty przez organizatora')
        : view.road
          ? tr`jeszcze ${lacking(view.road.lack)}`
          : !account.open.length && !account.closed.length
            ? tr('wejdziesz z pierwszą pozycją')
            : undefined
  const { own, free } = moneyOf(view)
  const tied = account.open.reduce((sum, p) => sum + p.stake, 0)
  const news = unread(box)
  const rail = (sheet: boolean) => (
    <Rail
      {...{ go, drawer, link, news, sheet }}
      alarms={view.alerts.length}
      pinned={look.rail}
      pin={() => dress({ rail: !look.rail })}
      guest={demo || (live && nick === GUEST)}
    />
  )
  const lonely = look.count === 1
  const CountIcon = countIcons[look.count]
  const PlanIcon = planIcons[look.plan]
  const guide = guideOf(hand.tool)
  // Wyzerowany rachunek zajmuje miejsce zlecenia, nawet gdy było schowane.
  const seen = (tile: Tile) => on(tile) || (tile === 'ticket' && !!account.out)
  const seats =
    look.plan === 'flat' ? { left: ['assets' as Tile], low: inRow(look.pile), right: [] } : look.seats
  const has = (zone: Zone) => seats[zone].some(seen)
  const tile = (name: Tile) => {
    if (!seen(name)) return null
    if (name === 'assets')
      return <Watch key={name} {...{ view, look }} id={asset.id} pick={choose} change={dress} />
    if (name === 'mine')
      return <Mine key={name} {...{ desk, view }} pick={choose} tab={shelf} setTab={setShelf} />
    if (name === 'rank') return <Ranking key={name} {...{ desk, view }} show={setWho} />
    if (name === 'moves') return <Moves key={name} {...{ desk, view, nick }} show={setWho} />
    if (!account.out)
      return (
        <Order
          key={name}
          {...{ deal, slip, setSlip }}
          pinned={look.pin}
          pin={() => {
            setSlip('')
            dress({ pin: !look.pin })
          }}
        />
      )
    return (
      <div className="desk-order" key={name}>
        <section className="desk-out">
          <h2>{tr('Rachunek wyzerowany')}</h2>
          <p>{tr`Możesz zacząć od nowa i dostać kolejne ${dollars(START)}. Wynik liczy się jednak od pieniędzy ze wszystkich podejść, więc następne zaczniesz od ${percent(returnOf(START, triesOf(account) + 1))}.`}</p>
          <button
            type="button"
            className="desk-open"
            onClick={desk.again}
          >{tr`Zacznij podejście nr ${triesOf(account) + 1}`}</button>
          <button type="button" className="desk-link" onClick={(e) => practise(asset.id, e.currentTarget)}>
            {tr('Poćwicz najpierw na historii')}
          </button>
          <p>{tr`Albo poczekaj na nową rundę, ${date(round.to)}. Zostało ${remaining(round.to - now).replace(/\.$/, '')}.`}</p>
        </section>
      </div>
    )
  }
  // Puste miejsce znika i oddaje wykresowi swoją przestrzeń, a przy przesuwaniu czeka na kafelek.
  const zone = (name: Zone, css: string) => {
    // Na prawej kolumnie stoi teraz czat albo analiza.
    const away = name === 'right' && (talk || insight) && !narrow
    return has(name) ? (
      <div className={css} inert={away} data-away={away || undefined}>
        {seats[name].map(tile)}
      </div>
    ) : (
      arranging && !narrow && look.plan !== 'flat' && <div className={css + ' desk-void'} data-zone={name} />
    )
  }
  const order = Object.fromEntries(look.pile.map((name: Block, i) => ['--at-' + name, i + 1]))
  return (
    <main
      id="cfd-gra"
      className={`desk ${wide ? 'wide' : look.plan}${look.rail ? ' railed' : ''}${landing ? ' landing' : arriving ? ' arriving' : ''}${arranging ? ' arranging' : ''}`}
      style={
        {
          '--up': look.up,
          '--on-up': inkOn(look.up),
          '--down': look.down,
          '--on-down': inkOn(look.down),
          '--back': look.back,
          '--zoom': look.size,
          '--low': look.low,
          ...order,
        } as CSSProperties
      }
    >
      {rail(false)}
      <header className="desk-top" inert={arranging}>
        <button
          type="button"
          className="desk-menu"
          aria-label={tr('Menu gry')}
          aria-expanded={pocket}
          onClick={() => setPocket(!pocket)}
        >
          <MenuIcon />
        </button>
        <h1>{tr('Gra CFD')}</h1>
        <dl>
          <div className={toned(view.result)}>
            <dt>{tr('Twój rachunek')}</dt>
            <dd>{dollars(total, 2)}</dd>
            <dd>
              {percent(view.result)}{' '}
              {triesOf(account) > 1 ? tr`w ${triesOf(account)}. podejściu` : tr('w tej rundzie')}
            </dd>
          </div>
          <div>
            <dt>{tr('Wolne środki')}</dt>
            <dd>{dollars(free)}</dd>
            <dd>
              {free > own ? tr`w tym ${dollars(free - own)} z zysku` : tr`w pozycjach ${dollars(tied)}`}
            </dd>
          </div>
          <div>
            <dt>{tr('Miejsce')}</dt>
            <dd>{place ? ordinal(place) : idle ? tr('brak') : '…'}</dd>
            <dd>
              {!place
                ? (idle ?? tr('liczę wyniki graczy'))
                : view.rows.length > 1
                  ? demo
                    ? tr`na ${view.rows.length}, rywale wymyśleni`
                    : tr`na ${view.rows.length} graczy`
                  : view.marks.length
                    ? tr`wyprzedzasz ${view.marks.filter((mark) => view.result > mark.result).length} z ${view.marks.length} rywali`
                    : tr('bez rywali')}
            </dd>
          </div>
          <div>
            <dt>{tr('Do końca rundy')}</dt>
            <dd>{remaining(round.to - now)}</dd>
            <dd>{tr`potem znowu od ${dollars(START)}`}</dd>
          </div>
        </dl>
        <div className="desk-status">
          {live && <ChatKnob open={talk && !insight} flip={flipTalk} />}
          <p className={'desk-link-state ' + link.tone} title={link.text}>
            <Signal link={link} />
            <span className="sr-only">{link.text}</span>
            <b aria-hidden="true">{link.short}</b>
          </p>
          <button
            type="button"
            data-goal="news"
            aria-label={news ? tr`Powiadomienia, nowe: ${news}` : tr('Powiadomienia')}
            aria-expanded={drawer === 'news'}
            title={tr('Powiadomienia')}
            onClick={() => go('news')}
          >
            <Bell />
            {news > 0 && <i>{news}</i>}
          </button>
          <Menu name={tr('Układ strony')} className="desk-plan" icon={<PlanIcon />} pop="plans">
            {(close) => (
              <>
                <h3>{tr('Co widać')}</h3>
                {(Object.entries(panels) as [Panel, string][]).map(([panel, name]) => (
                  <Switch
                    key={panel}
                    name={name}
                    on={on(panel)}
                    flip={() => {
                      setWide(false)
                      dress({ off: on(panel) ? [...look.off, panel] : look.off.filter((p) => p !== panel) })
                    }}
                  />
                ))}
                <Item
                  icon={<Move />}
                  text={tr('Przesuń kafelki')}
                  run={() => {
                    close()
                    setWide(false)
                    setDrawer('')
                    setDressing(false)
                    clearLane()
                    setArranging(true)
                  }}
                />
                <Item icon={<RotateCcw />} text={tr('Przywróć domyślne')} run={() => dress(plainTiles())} />
                {!narrow && (
                  <>
                    <hr />
                    {(Object.entries(plans) as [Plan, string][]).map(([plan, name]) => {
                      const Icon = planIcons[plan]
                      return (
                        <Item
                          key={plan}
                          icon={<Icon />}
                          text={name}
                          pressed={!wide && look.plan === plan}
                          run={() => {
                            dress({ plan })
                            setWide(false)
                            close()
                          }}
                        />
                      )
                    })}
                    <hr />
                    <Item
                      icon={<Maximize2 />}
                      text={tr('Pełny ekran')}
                      note={tr('sam wykres')}
                      pressed={wide}
                      run={() => {
                        setWide(!wide)
                        close()
                      }}
                    />
                  </>
                )}
                {document.fullscreenEnabled && (
                  <Item
                    icon={<Expand />}
                    text={tr('Fullscreen')}
                    note={tr('bez pasków przeglądarki')}
                    pressed={!!document.fullscreenElement}
                    run={() => {
                      close()
                      if (document.fullscreenElement) void document.exitFullscreen()
                      else void document.documentElement.requestFullscreen().catch(() => {})
                    }}
                  />
                )}
              </>
            )}
          </Menu>
        </div>
      </header>
      <div className="desk-floor" inert={arranging}>
        {zone('left', 'desk-wing')}
        <div className="desk-mid">
          <section className="desk-chart desk-pane" aria-labelledby="desk-asset">
            <header>
              <Icon asset={asset} />
              <div>
                <h2 id="desk-asset">
                  <Swap {...{ view, asset }} stars={look.stars} pick={choose} />
                </h2>
                {origin && <small>{origin}</small>}
              </div>
              <p>
                <strong>{price ? quote(price, asset) : tr('brak kursu')}</strong>
                {change !== undefined && (
                  <small className={toned(change)}>
                    {percent(change)}{' '}
                    <span>
                      {asset.pair || asset.market === 'xyz'
                        ? tr('przez dobę')
                        : trading
                          ? tr('dzisiaj')
                          : tr('na ostatniej sesji')}
                    </span>
                  </small>
                )}
              </p>
              <button
                type="button"
                className="desk-ai"
                data-goal="insight"
                aria-label={tr('Analiza AI')}
                aria-expanded={insight}
                aria-controls="desk-insight"
                title={insight ? tr('Schowaj analizę') : tr`Analiza AI: ${asset.name}`}
                onClick={flipInsight}
              >
                <AiMark /> <span>{tr('Analiza AI')}</span>
              </button>
              <div className="desk-bar">
                <Tabs
                  label={tr('Jedna świeca')}
                  list={intervals.map(([id, short, name]) => [id, short, name])}
                  value={cell.step}
                  pick={(step) => setCell(active, { step })}
                />
                <Steps value={cell.step} pick={(step) => setCell(active, { step })} />
                <div className="desk-tools">
                  <StudyMenu {...{ look, trial }} change={dress} />
                  <button
                    type="button"
                    data-goal="alarms"
                    aria-label={
                      view.alerts.length ? tr`Alarmy cenowe: ${view.alerts.length}` : tr('Alarmy cenowe')
                    }
                    title={tr('Alarmy cenowe')}
                    aria-expanded={drawer === 'alarms'}
                    onClick={() => go('alarms')}
                  >
                    <BellRing />
                    {view.alerts.length > 0 && <i>{view.alerts.length}</i>}
                  </button>
                  <button
                    type="button"
                    className="desk-pencil"
                    aria-label={tr('Rysowanie')}
                    title={tr('Rysowanie')}
                    aria-pressed={kit}
                    onClick={() => {
                      setKit(!kit)
                      setHand({ tool: 'cross' })
                    }}
                  >
                    <Pencil />
                  </button>
                  <Menu name={tr('Liczba wykresów')} icon={<CountIcon />}>
                    {(close) => (
                      <>
                        {counts.map((n) => {
                          const Icon = countIcons[n]
                          return (
                            <Item
                              key={n}
                              icon={<Icon />}
                              text={countNames[n]}
                              pressed={look.count === n}
                              run={() => {
                                dress({ count: n })
                                close()
                              }}
                            />
                          )
                        })}
                        <p>
                          {tr('Kliknij wykres, a potem instrument z listy, żeby zmienić, co na nim widać.')}
                        </p>
                      </>
                    )}
                  </Menu>
                  <button
                    type="button"
                    className="desk-look"
                    aria-label={tr('Wygląd')}
                    title={tr('Wygląd')}
                    aria-expanded={dressing}
                    onClick={() => setDressing(!dressing)}
                  >
                    <SlidersHorizontal /> <span>{tr('Wygląd')}</span>
                  </button>
                  <button
                    type="button"
                    className="desk-fresh"
                    aria-label={tr('Zresetuj wykres')}
                    title={tr('Zresetuj wykres: najnowsze świece, zwykłe powiększenie i skala')}
                    onClick={untangle}
                  >
                    <RotateCcw
                      key={cleared.times.join()}
                      data-turn={cleared.times.some(Boolean) || undefined}
                    />{' '}
                    <span>{tr('Zresetuj wykres')}</span>
                  </button>
                  <button
                    type="button"
                    className="desk-grow"
                    aria-label={wide ? tr('Zmniejsz wykres') : tr('Powiększ wykres')}
                    title={wide ? tr('Zmniejsz wykres') : tr('Powiększ wykres')}
                    onClick={() => setWide(!wide)}
                  >
                    {wide ? <Minimize2 /> : <Maximize2 />}
                  </button>
                </div>
              </div>
            </header>
            <div className={'desk-board' + (kit ? ' drawing' : '')}>
              {on('tools') && <Tools {...{ hand, look }} take={setHand} change={dress} asset={asset.id} />}
              <div className="desk-cells" data-count={look.count}>
                {look.cells.slice(0, look.count).map((own, i) => (
                  <Cell
                    key={i}
                    {...{ desk, view, look, hand, peek, setPeek }}
                    change={dress}
                    place={own}
                    set={(part) => setCell(i, part)}
                    many={!lonely}
                    active={i === active}
                    activate={() => setSpot(i)}
                    fresh={cleared.times[i]}
                    take={setHand}
                    deal={sliding(dealOf(own.asset))}
                    replay={(from) => practise(own.asset, from)}
                    report={setTrial}
                  />
                ))}
              </div>
              {guide ? (
                <p className="desk-guide" role="status">
                  {guide}
                </p>
              ) : (
                cleared.asset === asset.id && (
                  <Leftovers
                    key={cleared.times.join()}
                    look={look}
                    asset={asset.id}
                    change={dress}
                    close={() => setCleared(({ times }) => ({ times, asset: '' }))}
                  />
                )
              )}
            </div>
            {dressing && <Looks look={look} change={dress} close={() => setDressing(false)} />}
          </section>
          {has('low') && <Grip low={look.low} change={(low) => dress({ low })} />}
          {zone('low', 'desk-low')}
        </div>
        {zone('right', 'desk-side')}
        {live && (
          <Chat
            open={talk && !insight}
            narrow={narrow}
            close={flipTalk}
            login={doors.account}
            rows={view.rows}
            outside={view.outside}
            round={view.round}
            show={setWho}
            peek={(who) => <Peek {...{ desk, view, who }} />}
          />
        )}
        <Insight
          {...{ narrow, asset, view }}
          open={insight}
          behind={live && talk}
          close={() => setInsight(false)}
          pick={choose}
          full={(tab, from) => probe(asset.id, tab, from)}
        />
        {drawer === 'news' && <News {...{ notices, box, now }} pick={choose} close={() => setDrawer('')} />}
        {drawer && drawer !== 'news' && (
          <Sheet key={drawer} name={drawers[drawer]} goal={drawer} close={() => setDrawer('')}>
            {drawer === 'journal' ? (
              <Journal {...{ desk, view, nick }} />
            ) : drawer === 'alarms' ? (
              <Alarms {...{ desk, view, asset, look }} change={dress} pick={choose} />
            ) : (
              <Hours now={now} />
            )}
          </Sheet>
        )}
      </div>
      {pocket && <Pocket close={() => setPocket(false)}>{rail(true)}</Pocket>}
      {arranging && (
        <Arrange
          {...{ look, narrow }}
          change={dress}
          close={() => {
            setArranging(false)
            requestAnimationFrame(() => document.querySelector<HTMLElement>('.desk-plan')?.focus())
          }}
        />
      )}
      {tour !== undefined && (
        <Tour
          from={tour}
          show={(spot) => setSlip(spot === 'ticket' ? 'hand' : '')}
          close={() => setTour(undefined)}
        />
      )}
      {who && (
        <PlayerCard key={who.nick} {...{ desk, view, who }} pick={choose} close={() => setWho(undefined)} />
      )}
      {burn && (
        <div className="desk-burn" role="alert" key={burn.id}>
          <PhoneCall />
          <div>
            <strong>{tr('Margin call')}</strong>
            <p>
              {burn.count
                ? tr`Kurs zawrócił i zabrał zysk, za który grasz. Zamknięte pozycje: ${burn.count}.`
                : tr`${burn.name}: strata zjadła cały wkład, ${dollars(burn.loss, burn.loss % 1 ? 2 : 0)}.`}
            </p>
          </div>
          <button type="button" onClick={desk.hush}>
            {tr('Rozłącz się')}
          </button>
        </div>
      )}
    </main>
  )
}

// Gra po zalogowaniu: najpierw warunki, potem rachunek, wykres, zlecenia, ranking i ruchy wszystkich.
export default function Desk({ nick, doors }: { nick: string; doors: Doors }) {
  const [desk] = useState(() => deskOf(nick))
  const view = useSyncExternalStore(desk.subscribe, desk.view)
  const [fresh, setFresh] = useState(false)
  // Instrument, od którego zaczyna się trening na historii. Bez niego widać grę.
  const [drill, setDrill] = useState('')
  // To samo dla zakładki z analizą spółek i ryzyka portfela.
  const [probed, setProbed] = useState<{ asset: string; tab: 'company' | 'mine' }>()
  const [insight, setInsight] = useState(false)
  const turn = (show: () => void, from?: Element) =>
    void dip(
      () => {
        show()
        setFresh(false)
        scrollTo({ top: 0, behavior: 'instant' })
      },
      () => {},
      from,
    )
  useEffect(() => desk.run(), [desk])
  if (!view.accepted)
    return (
      <Terms
        shared={!!view.server}
        accept={async (from) => {
          const start = await desk.accept()
          if (!start) return false
          const go = () => {
            start()
            setFresh(true)
            scrollTo({ top: 0, behavior: 'instant' })
            fireworks()
          }
          // Zanim koło zakryje ekran, wczytują się świece, więc wykres jest pod nim gotowy.
          const { cells, count } = readLook()
          const prepare = () => {
            for (const { asset, step } of cells.slice(0, count)) void primeCandles(assetOf(asset), +step)
          }
          void dip(go, prepare, from)
          return true
        }}
      />
    )
  if (!view.synced) return <Loading server={view.server} />
  if (drill) return <Practice first={drill} leave={(from) => turn(() => setDrill(''), from)} />
  if (probed)
    return (
      <Analysis
        first={probed.asset}
        start={probed.tab}
        view={view}
        leave={(from) => turn(() => setProbed(undefined), from)}
      />
    )
  return (
    <Floor
      {...{ desk, view, nick, doors, fresh, insight, setInsight }}
      practise={(asset, from) => turn(() => setDrill(asset), from)}
      probe={(asset, tab, from) => turn(() => setProbed({ asset, tab }), from)}
    />
  )
}
