import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { fireworks } from '../components/ui/fireworks'
import { calm } from '../glide'
import { load, store } from '../model'
import { dollars } from './format'
import { ENTRY, START } from './ledger'
import './tour.css'
import { tr, words } from '../lang'

// Samouczek. Po grze oprowadza świeca z wykresu: skacze z panelu na panel i mówi dymkami.
type Mood = 'hi' | 'rich' | 'look' | 'duel' | 'grow' | 'work' | 'stack' | 'crown' | 'wink'
export type Spot = 'ticket' | ''
type Stop = {
  // Element, o którym mowa. Gdy go nie widać, dymek przepada, chyba że może stanąć gdzie indziej.
  at: string
  or?: string
  mood: Mood
  tone: string
  title: string
  text: string
  // Tekst dla gracza, który musi najpierw wejść do rankingu.
  gate?: string
  // Co gra ma na ten czas wysunąć.
  open?: Spot
  // Dymek stoi na elemencie, a nie obok niego.
  inside?: boolean
}
const stops: Stop[] = words(
  [
    {
      ...{ at: '.desk-chart', mood: 'hi', tone: '#d0ff63', inside: true },
      title: 'Siema, tu Świeca!',
      text: 'Z takich jak ja składa się cały wykres. Cena idzie w górę, to rosnę. Idzie w dół, to różowieję. Pokażę Ci grę, zajmie to minutę.',
    },
    {
      ...{ at: '.desk-top dl', mood: 'rich', tone: '#ffffff' },
      get title() {
        return tr`${dollars(START)} na start`
      },
      text: 'Tyle na niby dostaje każdy. Obok stoją wolne środki, Twoje miejsce i czas do końca rundy. Nowa runda rusza co miesiąc.',
    },
    {
      ...{ at: '.desk-assets', mood: 'look', tone: '#7cc7ff' },
      title: 'Wybierz, czym grasz',
      text: 'Krypto działa całą dobę, także w weekend. Akcje, indeksy i surowce śpią, gdy ich giełda jest zamknięta. Wszystkie kursy są prawdziwe.',
    },
    {
      ...{ at: '.desk-quick', or: '.desk-chart', mood: 'duel', tone: '#d0ff63' },
      title: 'Long albo short',
      text: 'Urośnie? Bierz long. Spadnie? Bierz short. Jedno kliknięcie na wykresie i pozycja jest otwarta.',
    },
    {
      ...{ at: '.desk-order', mood: 'grow', tone: '#cfc6ff', open: 'ticket' },
      title: 'Dźwignia mnoży wszystko',
      text: 'Przy ×20 ruch ceny o 5% podwaja wkład albo zabiera go w całości. Stop loss utnie stratę wcześniej. To okno wysuwa się samo, gdy coś ustawiasz, a pinezka zatrzyma je na stałe.',
    },
    {
      ...{ at: '.desk-mine', mood: 'work', tone: '#d0ff63' },
      title: 'Tu pracują Twoje pozycje',
      text: 'Wynik zmienia się na żywo. Możesz zamknąć całość albo tylko część, a stop loss może iść za ceną.',
    },
    {
      ...{ at: '.desk-top dl > div:nth-child(2)', mood: 'stack', tone: '#ffa1d6' },
      title: 'Zysk gra dalej. Z głową!',
      text: 'Zysk z otwartych pozycji od razu wpada do wolnych środków i możesz go włożyć w następne. Tak rosną fortuny. Gdy kurs zawróci, margin call zamknie cały rachunek naraz.',
    },
    {
      ...{ at: '.desk-rank', mood: 'crown', tone: '#ffd166' },
      title: 'Wyprzedź resztę',
      text: 'Liczy się wynik w procentach na koniec miesiąca. Ranking zmienia się na żywo, a kliknięty nick pokazuje, czym ktoś gra.',
      get gate() {
        return tr`Miejsce dostajesz po ${ENTRY.closed} zamkniętych pozycjach w ${ENTRY.days} różnych dniach. Kropki pokazują, ile już masz. Potem liczy się wynik w procentach na koniec miesiąca.`
      },
    },
    {
      ...{ at: '.desk-talk', mood: 'hi', tone: '#d3c8ff' },
      title: 'Pogadaj z resztą',
      text: 'Tu jest wspólny czat wszystkich graczy. Kliknij i już jesteś. Pochwal się longiem albo wypłacz stratę.',
    },
    {
      ...{ at: '.desk-plan', mood: 'wink', tone: '#ffffff' },
      title: 'Ułóż to po swojemu',
      text: 'Tutaj schowasz, przywrócisz i przesuniesz kafelki. Gdyby coś uciekło, samouczek czeka w menu gry. Powodzenia!',
    },
  ],
  'title',
  'text',
)

const KEY = 'cfd-samouczek'
// Od którego dymka zacząć. Nowego gracza świeca wita sama, a przerwany samouczek rusza tam, gdzie stanął.
export function tourFrom(fresh: boolean) {
  const kept = load<number | 'koniec' | ''>(KEY, '')
  return typeof kept === 'number' ? kept : fresh && !kept ? 0 : undefined
}

type Place = { x: number; y: number; w: number; h: number }
// Przyciski na wykresie pojawiają się dopiero z pierwszym kursem.
const nodeOf = ({ at, or }: Stop) =>
  [at, or]
    .map((name) => name && document.querySelector(name))
    .find((node) => node && node.getClientRects().length)
const within = (n: number, low: number, high: number) => Math.max(low, Math.min(n, Math.max(low, high)))
const rectOf = (node: Element): Place => {
  const { x, y, width: w, height: h } = node.getBoundingClientRect()
  return { x, y, w, h }
}

// Świeca z oczami. Stoi na dolnym knocie i na nim skacze.
function Candle({ mood }: { mood: Mood }) {
  const small = (y: number, tone: string) => (
    <g className="tour-mini">
      <path d={`M35 ${y - 7}v36`} />
      <rect x="21" y={y} width="28" height="22" rx="6" style={{ fill: tone }} />
    </g>
  )
  return (
    <svg viewBox="-8 -52 86 190" aria-hidden="true">
      {mood === 'stack' && (
        <>
          {small(-24, 'var(--up)')}
          {small(-46, 'var(--up)')}
        </>
      )}
      <g className="tour-body">
        <path d="M35 0v132" />
        {mood === 'hi' && <path className="tour-arm" d="M58 62c10-2 14-11 14-22" />}
        {(mood === 'look' || mood === 'work') && <path className="tour-point" d="M12 66c-8 0-13-4-16-10" />}
        <rect x="8" y="18" width="54" height="86" rx="14" />
        {mood === 'crown' && <path className="tour-crown" d="M13 20 9-6l14 11L35-11 47 5 61-6l-4 26z" />}
        <g className="tour-eyes">
          <ellipse cx="25" cy="50" rx="8.5" ry="10.5" />
          <ellipse cx="46" cy="50" rx="8.5" ry="10.5" />
          <g className="tour-look">
            <circle cx="25" cy="51" r="4.4" />
            <circle cx="46" cy="51" r="4.4" />
          </g>
        </g>
        <path
          className="tour-mouth"
          d={
            mood === 'stack'
              ? 'M27 77c2-7 14-7 16 0'
              : mood === 'grow'
                ? 'M28 72a7 8 0 1 0 14 0z'
                : 'M25 70c3 11 18 11 21 0z'
          }
        />
      </g>
    </svg>
  )
}

export function Tour({ from, show, close }: { from: number; show: (spot: Spot) => void; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null),
    hole = useRef<HTMLDivElement>(null),
    candle = useRef<HTMLDivElement>(null),
    bubble = useRef<HTMLDivElement>(null),
    go = useRef<HTMLButtonElement>(null)
  // Dymki o panelach, które są teraz na ekranie. Numer w pamięci liczy się w pełnej liście.
  const [list, setList] = useState<Stop[]>([])
  const [at, setAt] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [poke, setPoke] = useState(0)
  useLayoutEffect(() => {
    const seen = stops.filter(nodeOf)
    setList(seen)
    setAt(Math.max(0, seen.filter((stop) => stops.indexOf(stop) <= from).length - 1))
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  const stop = list[at] as Stop | undefined,
    last = at === list.length - 1

  const leave = (party = false) => {
    if (leaving) return
    store(KEY, 'koniec')
    show('')
    if (party) fireworks()
    if (calm()) return close()
    setLeaving(true)
    setTimeout(close, 480)
  }
  const step = (by: number) => {
    if (leaving || !list[at + by]) return
    setAt(at + by)
  }

  // Nowy dymek: gra wysuwa to, o czym mowa, a na telefonie strona dojeżdża do panelu.
  useEffect(() => {
    if (!stop) return
    store(KEY, stops.indexOf(stop))
    show(stop.open ?? '')
    go.current?.focus({ preventScroll: true })
    const node = nodeOf(stop)
    if (!node || innerWidth >= 1140) return
    const ride = () => {
      // Nad panelem zostaje pasek strony.
      const mast = parseFloat(getComputedStyle(node.closest('main')!).paddingTop),
        top = scrollY + node.getBoundingClientRect().top - mast
      scrollTo({ top: Math.max(0, top), behavior: calm() ? 'instant' : 'smooth' })
    }
    ride()
    // Wysunięte zlecenie wydłuża stronę, więc dopiero wtedy da się do niego dojechać.
    if (!stop.open) return
    const timer = setTimeout(ride, 480)
    return () => clearTimeout(timer)
  }, [stop])

  // Panel pod reflektorem może się ruszać: strona jedzie, zlecenie się wysuwa, okno zmienia rozmiar.
  useLayoutEffect(() => {
    if (!stop) return
    let frame = 0,
      before = ''
    const place = () => {
      const node = nodeOf(stop),
        [lit, who, talk] = [hole.current!, candle.current!, bubble.current!]
      if (node) {
        const [vw, vh] = [innerWidth, innerHeight],
          r = rectOf(node),
          narrow = vw < 1140
        const edge = 5,
          x = within(r.x - edge, 4, vw - 24),
          y = within(r.y - edge, 4, vh - 24)
        const spot: Place = {
          ...{ x, y },
          w: within(r.x + r.w + edge, x + 20, vw - 4) - x,
          h: within(r.y + r.h + edge, y + 20, vh - 4) - y,
        }
        const size = { w: talk.offsetWidth, h: talk.offsetHeight },
          body = { w: who.offsetWidth, h: who.offsetHeight }
        const gap = body.w * 0.24,
          [wide, tall] = [body.w + gap + size.w, Math.max(size.h, body.h)]
        const mid = { x: spot.x + spot.w / 2, y: spot.y + spot.h / 2 }
        let left: number,
          top: number,
          flip = false,
          side = ''
        if (narrow) {
          // Na telefonie dymek ma całą szerokość, a świeca wychyla się zza jego górnej krawędzi.
          const rise = body.h * 0.8,
            under = spot.y + spot.h + 10 + rise
          left = (vw - size.w) / 2
          top =
            under + size.h + 10 <= vh
              ? under
              : spot.y - 14 - size.h >= rise + 6
                ? spot.y - 14 - size.h
                : vh - size.h - 12
          side = 'top'
        } else {
          const free: [string, boolean][] = [
            ['right', vw - spot.x - spot.w - 14 >= wide],
            ['left', spot.x - 14 >= wide],
            ['below', vh - spot.y - spot.h - 14 >= tall],
            ['above', spot.y - 14 >= tall],
          ]
          side = stop.inside ? 'inside' : (free.find(([, fits]) => fits)?.[0] ?? 'inside')
          if (side === 'right') [left, top] = [spot.x + spot.w + 12, mid.y - tall / 2]
          else if (side === 'left') [left, top] = [spot.x - 12 - wide, mid.y - tall / 2]
          else [left, top] = [mid.x - wide / 2, mid.y - tall / 2]
          if (side === 'below') top = spot.y + spot.h + 12
          if (side === 'above') top = spot.y - 12 - tall
          left = within(left, 10, vw - 10 - wide)
          top = within(top, 10, vh - 10 - tall)
          flip = side === 'left' || (side !== 'right' && side !== 'inside' && mid.x > left + wide / 2 + 8)
        }
        const stand = narrow
          ? { x: left + size.w * 0.08, y: top - body.h * 0.8 }
          : { x: flip ? left + size.w + gap : left, y: top + (tall - body.h) / 2 }
        const speak = narrow
          ? { x: left, y: top }
          : { x: flip ? left : left + body.w + gap, y: top + (tall - size.h) / 2 }
        const dx = mid.x - stand.x - body.w / 2,
          dy = mid.y - stand.y - body.h / 2,
          far = Math.hypot(dx, dy) || 1
        const now = [spot, stand, speak, flip].map((one) => JSON.stringify(one)).join()
        if (now !== before) {
          before = now
          Object.assign(lit.style, {
            left: spot.x + 'px',
            top: spot.y + 'px',
            width: spot.w + 'px',
            height: spot.h + 'px',
          })
          who.style.translate = `${stand.x}px ${stand.y}px`
          talk.style.translate = `${speak.x}px ${speak.y}px`
          talk.dataset.tail = narrow ? 'up' : flip ? 'right' : 'left'
          // Świeca patrzy na to, o czym mówi, a na wykresie prosto na gracza.
          const gaze = stop.inside ? 0 : 3.6
          who.style.setProperty('--gx', `${(dx / far) * gaze}px`)
          who.style.setProperty('--gy', `${(dy / far) * gaze}px`)
          who.classList.toggle('flip', flip)
        }
        lit.hidden = who.hidden = talk.hidden = false
      }
      frame = requestAnimationFrame(place)
    }
    place()
    return () => cancelAnimationFrame(frame)
  }, [stop])

  if (!stop) return <dialog ref={dialog} className="tour" aria-label={tr('Samouczek')} />
  return (
    <dialog
      ref={dialog}
      className={'tour' + (leaving ? ' leaving' : '')}
      aria-label={tr('Samouczek')}
      style={{ '--tone': stop.tone } as CSSProperties}
      onCancel={(e) => {
        e.preventDefault()
        leave()
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') step(1)
        else if (e.key === 'ArrowLeft') step(-1)
      }}
      // Kliknięcie obok niczego nie psuje. Świeca tylko podskakuje, żeby pokazać, gdzie jest.
      onPointerDown={(e) => e.target === dialog.current && setPoke(poke + 1)}
    >
      <div className="tour-hole" ref={hole} hidden>
        <i key={at} />
      </div>
      <div className={`tour-candle ${stop.mood}`} ref={candle} hidden>
        <div key={`${at} ${poke}`} className={poke ? 'hop' : 'jump'}>
          <Candle mood={stop.mood} />
        </div>
      </div>
      <div className="tour-bubble" ref={bubble} data-tail="left" hidden>
        <div className="tour-pop" key={at}>
          <svg className="tour-tail" viewBox="0 0 40 34" aria-hidden="true">
            <path d="M40 4C27 6 11 4 0 0c8 9 13 21 40 30z" />
          </svg>
          <div aria-live="polite">
            <h2>{stop.title}</h2>
            <p>{(document.querySelector('.desk-gate') && stop.gate) || stop.text}</p>
          </div>
          <div className="tour-end">
            <span className="sr-only">{tr`Krok ${at + 1} z ${list.length}`}</span>
            <ol aria-hidden="true">
              {list.map((one, i) => (
                <li key={one.at} className={i === at ? 'now' : i < at ? 'past' : ''} />
              ))}
            </ol>
            {at > 0 && (
              <button
                type="button"
                className="tour-back"
                aria-label={tr('Wstecz')}
                title={tr('Wstecz')}
                onClick={() => step(-1)}
              >
                <ArrowLeft />
              </button>
            )}
            <button
              type="button"
              className="tour-next"
              ref={go}
              onClick={() => (last ? leave(true) : step(1))}
            >
              {last ? tr('Gram!') : tr('Dalej')}
            </button>
          </div>
        </div>
        {!last && (
          <button type="button" className="tour-off" key={'off' + at} onClick={() => leave()}>
            <X /> {tr('Wyłącz samouczek')}
          </button>
        )}
      </div>
    </dialog>
  )
}
