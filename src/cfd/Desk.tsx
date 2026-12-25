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
  Pencil,
  PhoneCall,
  Rows2,
  SlidersHorizontal,
  Square,
} from 'lucide-react'
import { fireworks } from '../components/ui/fireworks'
import { calm } from '../glide'
import { percent } from '../model'
import { Moves, Ranking, Tabs, TraderCard } from './Board'
import { Cell, Steps } from './Cell'
import { whyClosed, type Deal, type Draft } from './deal'
import { Alarms, Hours, News, Sheet } from './Drawers'
import { deskOf, type Desk as Store, type View } from './engine'
import { offline } from './feed'
import { date, dollars, quote, remaining, when } from './format'
import { Grip } from './Grip'
import { nextOpen } from './hours'
import { Icon, toned } from './Icon'
import { START } from './ledger'
import {
  counts,
  inkOn,
  intervals,
  plans,
  readLook,
  saveLook,
  type Count,
  type Look,
  type Panel,
  type Plan,
} from './look'
import { Looks } from './Looks'
import { assetOf } from './market'
import { Mine, type Shelf } from './Mine'
import { noticesOf, unread } from './notices'
import { Item, Menu, useLeave } from './Pop'
import { Rail, Signal, useLink, type Drawer, type Goal } from './Rail'
import { StudyMenu, type Report } from './StudyMenu'
import { Terms } from './Terms'
import { Ticket } from './Ticket'
import { guideOf, Tools, type Hand } from './Tools'
import { Watch } from './Watch'
import './desk.css'
import './terminal.css'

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
const drawers: Record<Drawer, string> = {
  alarms: 'Alarmy cenowe',
  news: 'Powiadomienia',
  hours: 'Godziny rynków',
}
const countNames: Record<Count, string> = {
  1: 'Jeden wykres',
  2: 'Dwa wykresy obok siebie',
  4: 'Cztery wykresy naraz',
}
const countIcons = { 1: Square, 2: Columns2, 4: Grid2x2 }
const planIcons = { usual: LayoutPanelLeft, tall: Columns2, flat: Rows2 }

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
}: {
  desk: Store
  view: View
  nick: string
  doors: Doors
  fresh: boolean
}) {
  const { account, round, now, burn } = view
  const notices = noticesOf(nick),
    box = useSyncExternalStore(notices.subscribe, notices.view)
  const link = useLink(view)
  const [look, setLook] = useState(() => {
    const kept = readLook()
    // Kopia bez internetu nie zna kursów krypto, więc zaczyna od złota.
    return offline
      ? { ...kept, cells: kept.cells.map((c) => (assetOf(c.asset).pair ? { ...c, asset: 'XAU' } : c)) }
      : kept
  })
  const latest = useRef(look)
  const dress = (part: Partial<Look>) => {
    latest.current = { ...latest.current, ...part }
    setLook(latest.current)
    saveLook(latest.current)
  }
  const [draft, setDraft] = useState<Draft>({ long: true, stake: 1000, lever: 20 })
  // Zlecenie stop albo limit, które gracz właśnie ustawia na wykresie.
  const [aim, setAim] = useState<{ asset: string; price: number } | null>(null)
  const [peek, setPeek] = useState<boolean | null>(null)
  const [who, setWho] = useState('')
  const [dressing, setDressing] = useState(false)
  const [wide, setWide] = useState(false)
  const [spot, setSpot] = useState(0)
  const [hand, setHand] = useState<Hand>({ tool: 'cross' })
  const [kit, setKit] = useState(false)
  const [drawer, setDrawer] = useState<Drawer | ''>('')
  const [pocket, setPocket] = useState(false)
  const [shelf, setShelf] = useState<Shelf>('open')
  const [trial, setTrial] = useState<Report>()
  const on = (panel: Panel) => !look.off.includes(panel)
  const below = on('mine') || on('rank')
  useEffect(() => {
    if (!wide || dressing) return
    const shrink = (e: KeyboardEvent) => e.key === 'Escape' && setWide(false)
    document.addEventListener('keydown', shrink)
    return () => document.removeEventListener('keydown', shrink)
  }, [wide, dressing])

  const active = Math.min(spot, look.count - 1),
    cell = look.cells[active],
    asset = assetOf(cell.asset),
    { price, day: change, open: trading } = view.quotes.get(asset.id)!
  const setCell = (i: number, part: Partial<Look['cells'][number]>) =>
    dress({ cells: latest.current.cells.map((c, j) => (j === i ? { ...c, ...part } : c)) })
  const choose = (id: string) => {
    setCell(active, { asset: id })
    setAim(null)
  }
  // Kliknięte powiadomienie pokazuje swój instrument na wykresie.
  const { asked } = box
  useEffect(() => {
    if (asked) choose(asked.asset)
  }, [asked])
  const dealOf = (id: string): Deal => {
    const asset = assetOf(id),
      { price } = view.quotes.get(id)!,
      closed = whyClosed(asset, view)
    return {
      ...{ asset, price, closed, draft },
      live: !closed && !view.waiting.has(id),
      cash: account.cash,
      out: !!account.out,
      change: (part) => setDraft((old) => ({ ...old, ...part })),
      aim: aim?.asset === id ? aim.price : null,
      target: (price) => setAim(price === null ? null : { asset: id, price }),
      open: (long) => desk.open({ ...draft, long, asset: id, stake: Math.min(draft.stake, account.cash) }),
      place: () => {
        if (!aim) return
        desk.place({ ...draft, asset: id, stake: Math.min(draft.stake, account.cash) }, aim.price)
        setAim(null)
        setShelf('orders')
      },
    }
  }
  const deal = dealOf(asset.id)

  const reveal = (panel: 'mine' | 'rank') => {
    dress({ off: latest.current.off.filter((p) => p !== panel) })
    setWide(false)
    requestAnimationFrame(() => {
      const node = document.querySelector<HTMLElement>('.desk-' + panel)
      node?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' })
      node?.focus({ preventScroll: true })
      if (!calm()) node?.animate([{ outlineColor: look.up }, { outlineColor: 'transparent' }], 1400)
    })
  }
  const go = (goal: Goal) => {
    setPocket(false)
    if (goal === 'start') doors.leave()
    else if (goal === 'about') doors.about()
    else if (goal === 'account') doors.account()
    else if (goal === 'logout') doors.logout()
    else if (goal === 'mine' || goal === 'rank') {
      if (goal === 'mine') setShelf('open')
      reveal(goal)
    } else if (goal === 'look') setDressing(!dressing)
    else setDrawer(drawer === goal ? '' : goal)
  }
  const total = useFill(view.value, fresh)
  const place = view.rows.findIndex((row) => row.self) + 1
  const tied = account.open.reduce((sum, p) => sum + p.stake, 0)
  const news = unread(box)
  const rail = (sheet: boolean) => (
    <Rail
      {...{ go, drawer, link, news, sheet }}
      alarms={view.alerts.length}
      pinned={look.rail}
      pin={() => dress({ rail: !look.rail })}
    />
  )
  const lonely = look.count === 1
  const CountIcon = countIcons[look.count]
  const PlanIcon = planIcons[look.plan]
  const guide = guideOf(hand.tool)
  return (
    <main
      id="cfd-gra"
      className={`desk ${wide ? 'wide' : look.plan}${look.rail ? ' railed' : ''}`}
      style={
        {
          '--up': look.up,
          '--on-up': inkOn(look.up),
          '--down': look.down,
          '--on-down': inkOn(look.down),
          '--back': look.back,
          '--zoom': look.size,
          '--low': look.low,
        } as CSSProperties
      }
    >
      {rail(false)}
      <header className="desk-top">
        <button
          type="button"
          className="desk-menu"
          aria-label="Menu gry"
          aria-expanded={pocket}
          onClick={() => setPocket(!pocket)}
        >
          <MenuIcon />
        </button>
        <h1>CFD demo</h1>
        <dl>
          <div className={toned(view.result)}>
            <dt>Twój rachunek</dt>
            <dd>{dollars(total, 2)}</dd>
            <dd>{percent(view.result)} w tej rundzie</dd>
          </div>
          <div>
            <dt>Wolne środki</dt>
            <dd>{dollars(account.cash)}</dd>
            <dd>w pozycjach {dollars(tied)}</dd>
          </div>
          <div>
            <dt>Miejsce</dt>
            <dd>{place ? place + '.' : '…'}</dd>
            <dd>{place ? `na ${view.rows.length} graczy` : 'liczę wyniki graczy'}</dd>
          </div>
          <div>
            <dt>Do końca rundy</dt>
            <dd>{remaining(round.to - now)}</dd>
            <dd>potem znowu od {dollars(START)}</dd>
          </div>
        </dl>
        <div className="desk-status">
          <p className={'desk-link-state ' + link.tone} title={link.text}>
            <Signal link={link} />
            <span className="sr-only">{link.text}</span>
            <b aria-hidden="true">{link.short}</b>
          </p>
          <button
            type="button"
            data-goal="news"
            aria-label={news ? `Powiadomienia, nowe: ${news}` : 'Powiadomienia'}
            aria-expanded={drawer === 'news'}
            title="Powiadomienia"
            onClick={() => go('news')}
          >
            <Bell />
            {news > 0 && <i>{news}</i>}
          </button>
          <Menu name="Układ strony" className="desk-plan" icon={<PlanIcon />} pop="plans">
            {(close) => (
              <>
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
                  text="Pełny ekran"
                  note="sam wykres"
                  pressed={wide}
                  run={() => {
                    setWide(!wide)
                    close()
                  }}
                />
                {document.fullscreenEnabled && (
                  <Item
                    icon={<Expand />}
                    text="Fullscreen"
                    note="bez pasków przeglądarki"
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
      <div className="desk-floor">
        {on('assets') && <Watch {...{ view, look }} id={asset.id} pick={choose} change={dress} />}
        <div className="desk-mid">
          <section className="desk-chart desk-pane" aria-labelledby="desk-asset">
            <header>
              <Icon asset={asset} />
              <div>
                <h2 id="desk-asset">{asset.name}</h2>
                <small>
                  {!asset.pair
                    ? trading || !asset.market
                      ? 'Kurs wymyślony na potrzeby gry'
                      : `Kurs wymyślony, rynek ruszy ${when(nextOpen(asset.market, now), now)}`
                    : view.feed === 'on'
                      ? price
                        ? 'Prawdziwy kurs z giełdy Kraken'
                        : 'Czekam na pierwszy kurs z giełdy Kraken'
                      : offline
                        ? 'Kopia bez internetu nie zna kursów z giełdy'
                        : view.feed === 'wait'
                          ? 'Łączę się z giełdą Kraken'
                          : 'Giełda Kraken nie odpowiada'}
                </small>
              </div>
              <p>
                <strong>{price ? quote(price, asset) : 'brak kursu'}</strong>
                {change !== undefined && (
                  <small className={toned(change)}>
                    {percent(change)} {asset.pair ? 'przez dobę' : trading ? 'dzisiaj' : 'na ostatniej sesji'}
                  </small>
                )}
              </p>
              <div className="desk-bar">
                <Tabs
                  label="Jedna świeca"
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
                    aria-label={view.alerts.length ? `Alarmy cenowe: ${view.alerts.length}` : 'Alarmy cenowe'}
                    title="Alarmy cenowe"
                    aria-expanded={drawer === 'alarms'}
                    onClick={() => go('alarms')}
                  >
                    <BellRing />
                    {view.alerts.length > 0 && <i>{view.alerts.length}</i>}
                  </button>
                  <button
                    type="button"
                    className="desk-pencil"
                    aria-label="Rysowanie"
                    title="Rysowanie"
                    aria-pressed={kit}
                    onClick={() => {
                      setKit(!kit)
                      setHand({ tool: 'cross' })
                    }}
                  >
                    <Pencil />
                  </button>
                  <Menu name="Liczba wykresów" icon={<CountIcon />}>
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
                        <p>Kliknij wykres, a potem instrument z listy, żeby zmienić, co na nim widać.</p>
                      </>
                    )}
                  </Menu>
                  <button
                    type="button"
                    className="desk-look"
                    aria-label="Wygląd"
                    title="Wygląd"
                    aria-expanded={dressing}
                    onClick={() => setDressing(!dressing)}
                  >
                    <SlidersHorizontal /> <span>Wygląd</span>
                  </button>
                  <button
                    type="button"
                    className="desk-grow"
                    aria-label={wide ? 'Zmniejsz wykres' : 'Powiększ wykres'}
                    title={wide ? 'Zmniejsz wykres' : 'Powiększ wykres'}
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
                    take={setHand}
                    deal={dealOf(own.asset)}
                    report={setTrial}
                  />
                ))}
              </div>
              {guide && (
                <p className="desk-guide" role="status">
                  {guide}
                </p>
              )}
            </div>
            {dressing && <Looks look={look} change={dress} close={() => setDressing(false)} />}
          </section>
          {below && <Grip low={look.low} change={(low) => dress({ low })} />}
          {below && (
            <div className="desk-low">
              {on('mine') && <Mine {...{ desk, view }} pick={choose} tab={shelf} setTab={setShelf} />}
              {on('rank') && <Ranking {...{ desk, view }} show={setWho} />}
            </div>
          )}
        </div>
        {(on('ticket') || on('moves') || account.out) && (
          <div className="desk-side">
            {account.out ? (
              <section className="desk-out">
                <h2>Rachunek wyzerowany</h2>
                <p>
                  Odpadasz z tej rundy. Wracasz {date(round.to)} razem ze wszystkimi i znowu dostajesz{' '}
                  {dollars(START)}.
                </p>
                <p>Do tego czasu możesz oglądać wykresy, ruchy graczy i ranking.</p>
                <strong>{remaining(round.to - now)}</strong>
              </section>
            ) : (
              on('ticket') && <Ticket deal={deal} />
            )}
            {on('moves') && <Moves {...{ desk, view, nick }} show={setWho} />}
          </div>
        )}
        {drawer && (
          <Sheet key={drawer} name={drawers[drawer]} goal={drawer} close={() => setDrawer('')}>
            {drawer === 'alarms' ? (
              <Alarms {...{ desk, view, asset, look }} change={dress} pick={choose} />
            ) : drawer === 'news' ? (
              <News {...{ notices, box, now }} pick={choose} />
            ) : (
              <Hours now={now} />
            )}
          </Sheet>
        )}
      </div>
      {pocket && <Pocket close={() => setPocket(false)}>{rail(true)}</Pocket>}
      {who && <TraderCard key={who} {...{ desk, view, who }} close={() => setWho('')} />}
      {burn && (
        <div className="desk-burn" role="alert" key={burn.id}>
          <PhoneCall />
          <div>
            <strong>Margin call</strong>
            <p>
              {burn.name}: strata zjadła cały wkład, {dollars(burn.loss, burn.loss % 1 ? 2 : 0)}.
            </p>
          </div>
          <button type="button" onClick={desk.hush}>
            Rozłącz się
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
  useEffect(() => desk.run(), [desk])
  if (!view.accepted)
    return (
      <Terms
        accept={(from) => {
          desk.accept()
          setFresh(true)
          scrollTo({ top: 0, behavior: 'instant' })
          if (!calm()) fireworks({ from })
        }}
      />
    )
  return <Floor {...{ desk, view, nick, doors, fresh }} />
}
