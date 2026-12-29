import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { ChartBackdrop } from '../components/ui/ChartBackdrop'
import { useReducedMotion } from '../components/ui/motion'
import { curtain } from '../curtain'
import { calm } from '../glide'
import { useRevive } from '../revive'
import { Leverage } from './Leverage'
import { show, type Show } from './show'
import { topics } from './topics'
import { whirl, type Whirl } from './whirl'
import './intro.css'
import { language, later, tr, words } from '../lang'

const lead = later('Gra na CFD. Dostajesz 10 000 wirtualnych dolarów i dźwignię do ×100.')
const steps = words([
  ['Logujesz się i akceptujesz warunki', 'Dziewięć krótkich zdań. Bez nich gra się nie zacznie.'],
  [
    'Dostajesz 10 000 $ na niby',
    'Każdy startuje z tą samą kwotą. Kto ją straci, może zacząć od nowa, ale wynik liczy się od pieniędzy ze wszystkich podejść.',
  ],
  [
    'Wybierasz rynek',
    'Wszystkie kursy są prawdziwe. Krypto działa całą dobę, także w weekendy i święta, a akcje, indeksy, surowce i waluty mają godziny swoich giełd. Po zamknięciu rynku pozycja czeka na jego otwarcie.',
  ],
  [
    'Czytasz wykres',
    'Masz wskaźniki, rysowanie i do czterech wykresów naraz. Alarm da znać, gdy cena dojdzie do Twojego poziomu.',
  ],
  [
    'Otwierasz pozycje',
    'Kupujesz i sprzedajesz prosto z wykresu albo stawiasz zlecenie na swojej cenie. Stop loss i take profit zamkną pozycję za Ciebie, a stop loss umie też iść za ceną. Za trzymanie pozycji przez noc płacisz.',
  ],
  [
    'Wszyscy patrzą',
    'Każde otwarcie, zamknięcie i margin call trafia na wspólną listę. Ty też widzisz ruchy innych.',
  ],
  [
    'Miesiąc się kończy',
    'Wygrywa najlepszy zwrot, a w nowej rundzie wszyscy znowu startują od 10 000 $.',
  ],
])

// Publiczna strona „Poznaj CFD”: animacja prowadzona przewijaniem, kalkulator dźwigni i zasady.
export default function Intro({
  header,
  bright,
  start,
  label,
  home,
}: {
  header: RefObject<HTMLElement | null>
  // Nagłówek jest przezroczysty, dopóki leży na jasnej scenie.
  bright: (on: boolean) => void
  start: () => void
  label: string
  home: () => void
}) {
  const root = useRef<HTMLElement>(null)
  const stage = useRef<Show>(null)
  const exit = useRef<Whirl>(null)
  const still = useReducedMotion()
  const [life, revive] = useRevive()
  // Napisy w scenie są obrazem, więc w nowym języku powstaje ona od nowa, już bez plusku na wejście.
  const lang = language.view(),
    first = useRef(lang)
  const [active, setActive] = useState(0)
  // Bez WebGL nie ma czego kręcić, więc hasło i pojęcia stoją na stronie jako zwykły tekst.
  const [flat, setFlat] = useState(false)
  const after = useRef<HTMLDivElement>(null)
  const tell = useRef(bright)
  tell.current = bright
  useEffect(() => {
    if (!flat) return
    const look = () =>
      tell.current(after.current!.getBoundingClientRect().top > (header.current?.offsetHeight ?? 74))
    look()
    addEventListener('scroll', look, { passive: true })
    return () => removeEventListener('scroll', look)
  }, [flat, header])
  useEffect(() => {
    if (flat) return
    const node = root.current!
    let gone = false
    const lost = (e: Event) => {
      if (!gone && (e.target as Element).matches('canvas')) revive()
    }
    node.addEventListener('webglcontextlost', lost, true)
    // Napisy trafiają na monety i wstęgi jako obraz, więc kroje muszą być gotowe wcześniej.
    const fonts = [
      ['400 40px Anton', tr('DŹWIGNIA KONTRAKT NA RÓŻNICĘ ×100 $')],
      ['700 40px "Space Mono"', '0123 $%'],
      ['600 40px "Manrope Variable"', tr('Dzwoni broker')],
    ].map(([font, text]) => document.fonts.load(font, text))
    const ready = Promise.race([Promise.allSettled(fonts), new Promise((done) => setTimeout(done, 1500))])
    ready.then(() =>
      // Ciemny ekran ma się pokazać, zanim karta graficzna zacznie przygotowywać scenę.
      requestAnimationFrame(() =>
        setTimeout(() => {
          if (gone) return
          setActive(0)
          // Wir na wyjście też przygotowuje się pod ciemnym ekranem, żeby po kliknięciu ruszył od razu.
          const way = still ? null : whirl()
          stage.current = show(node, header.current, {
            still,
            active: setActive,
            bright: (on) => tell.current(on),
          })
          if (stage.current) way?.warm()
          else {
            way?.stop()
            setFlat(true)
          }
          exit.current = way
        }),
      ),
    )
    return () => {
      gone = true
      node.removeEventListener('webglcontextlost', lost, true)
      stage.current?.stop()
      exit.current?.stop()
      stage.current = exit.current = null
    }
  }, [flat, still, life, header, revive, lang])
  // Za pierwszym ekranem z przycisku powrotu zostaje sama strzałka, żeby nie zasłaniał filmu.
  const [folded, fold] = useState(false)
  useEffect(() => {
    const look = () => fold(scrollY > innerHeight * 0.3)
    look()
    addEventListener('scroll', look, { passive: true })
    return () => removeEventListener('scroll', look)
  }, [])
  const back = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    if (calm()) return home()
    const { x, y, width, height } = e.currentTarget.getBoundingClientRect()
    const go = () => {
      // W trakcie przejścia gracz mógł już wyjść przyciskiem „wstecz”.
      if (root.current) flushSync(home)
      return null
    }
    const from = stage.current?.eye() ?? ([x + width / 2, y + height / 2] as const)
    const ready = () => !!document.querySelector('.track[data-gl]')
    if (!exit.current?.leave({ from, go, ready }))
      void curtain({ word: tr('Bazarek'), tone: '#d0ff63', from: 'center', go })
  }
  const left = topics[(active + topics.length - 1) % topics.length],
    right = topics[(active + 1) % topics.length]
  return (
    <main className={'cfd' + (still ? ' still' : '')} id="cfd" ref={root}>
      <div>
        <a href="#start" className={'cfd-back' + (folded ? ' folded' : '')} onClick={back}>
          <ArrowLeft /> <span>{tr('Strona główna')}</span>
        </a>
        {flat ? (
          <section className="wrap cfd-plain" aria-label={tr('Poznaj CFD')}>
            <h1>{tr('Daj się wkręcić.')}</h1>
            <p>{tr(lead)}</p>
            <button type="button" className="pill solid" onClick={start}>
              {label} <ArrowUpRight />
            </button>
            <ul>
              {topics.map(({ title, text }) => (
                <li key={title}>
                  <h2>{title}</h2>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <>
            {!still && !life && lang === first.current && <canvas className="cfd-splash" aria-hidden="true" />}
            <canvas className="cfd-pour" aria-hidden="true" />
            <section className="cfd-film" aria-label={tr('Poznaj CFD')}>
              <div className="cfd-stage">
                <canvas className="cfd-scene" key={life + lang} aria-hidden="true" />
                <div className="cfd-outline" aria-hidden="true">{tr('CFD')}</div>
                <div className="cfd-headline">
                  <h1>
                    <span>{tr('Daj się')}</span> <span>{tr('wkręcić.')}</span>
                  </h1>
                  <p>{tr(lead)}</p>
                </div>
              </div>
            </section>
            <div className="cfd-ringwrap">
              <section className="cfd-ring" aria-label={tr('Najważniejsze pojęcia')}>
                <canvas key={life + lang} aria-hidden="true" />
                <svg className="cfd-labels" aria-hidden="true">
                  <path id="cfd-arc-left" />
                  <path id="cfd-arc-right" />
                  {[
                    ['left', left],
                    ['right', right],
                  ].map(([side, topic]) => (
                    <text key={side as string}>
                      <textPath href={'#cfd-arc-' + side} startOffset="50%">
                        <tspan dy="-0.55em">{(topic as typeof left).name}</tspan>
                      </textPath>
                      <textPath href={'#cfd-arc-' + side} startOffset="50%" className="hint">
                        <tspan dy="1.15em">{(topic as typeof left).hint}</tspan>
                      </textPath>
                    </text>
                  ))}
                </svg>
                <div className="cfd-foot">
                  <div className="cfd-copy" aria-live="polite">
                    {topics.map(({ title, text }, i) => (
                      <div key={title} className={i === active ? 'on' : undefined}>
                        <h2>{title}</h2>
                        <p>{text}</p>
                      </div>
                    ))}
                  </div>
                  <div className="cfd-pager" role="group" aria-label={tr('Wybierz pojęcie')}>
                    {topics.map(({ name }, i) => (
                      <button
                        type="button"
                        key={name}
                        aria-label={name}
                        aria-current={i === active}
                        onClick={() => stage.current?.go(i)}
                      >
                        <i />
                      </button>
                    ))}
                  </div>
                  <button type="button" className="cfd-cta" onClick={start}>
                    <span>{label}</span>
                  </button>
                </div>
              </section>
            </div>
          </>
        )}
      </div>
      <div className="cfd-after" ref={after}>
        <section className="wrap cfd-block">
          <h2>{tr('Co robi dźwignia')}</h2>
          <p className="cfd-lead">{tr('Przesuń cenę i zobacz, co zostaje z wkładu 1 000 $.')}</p>
          <Leverage />
        </section>
        <section className="cfd-how">
          <ChartBackdrop seed={31} />
          <div className="wrap cfd-block">
            <h2>{tr('Jak gramy')}</h2>
            <ol className="cfd-steps">
              {steps.map(([title, text]) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
        <section className="cfd-real">
          <div className="wrap">
            <h2>{tr('Na prawdziwym CFD traci większość')}</h2>
            <div>
              <p>{tr('Europejski nadzór ESMA podawał w 2018 roku, że na CFD traci od 74% do 89% rachunków zwykłych klientów. Tutaj sprawdzisz to za darmo: nic nie wpłacasz i nic nie wypłacasz.')}</p>
              <button type="button" className="pill solid" onClick={start}>
                {label} <ArrowUpRight />
              </button>
              <a href="#start" onClick={back}>
                <ArrowLeft />{' '}{tr('Strona główna')}</a>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
