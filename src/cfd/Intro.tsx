import { useEffect, useRef, useState, type RefObject } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { useReducedMotion } from '../components/ui/motion'
import { useRevive } from '../revive'
import { Leverage } from './Leverage'
import { show, type Show } from './show'
import { topics } from './topics'
import './intro.css'

const lead = 'CFD w wersji demo. Dostajesz 10 000 $ na niby i dźwignię do ×100.'
const steps = [
  ['Logujesz się i akceptujesz warunki', 'Osiem krótkich zdań. Bez nich gra się nie zacznie.'],
  [
    'Dostajesz 10 000 $ na niby',
    'Każdy startuje z tą samą kwotą. W trakcie miesiąca nie ma dopłat ani drugiej szansy.',
  ],
  [
    'Otwierasz pozycje',
    'Kryptowaluty mają prawdziwe kursy. Akcje, indeksy, surowce i waluty mają kursy wymyślone i są tak podpisane.',
  ],
  [
    'Wszyscy patrzą',
    'Każde otwarcie, zamknięcie i margin call trafia na wspólną listę. Ty też widzisz ruchy innych.',
  ],
  [
    'Miesiąc się kończy',
    'Wygrywa najlepszy zwrot. Kto wyzeruje rachunek, przegrywa i wraca dopiero w następnej rundzie.',
  ],
]

// Publiczna strona „Poznaj CFD”: animacja prowadzona przewijaniem, kalkulator dźwigni i zasady.
export default function Intro({
  header,
  bright,
  start,
  label,
}: {
  header: RefObject<HTMLElement | null>
  // Nagłówek jest przezroczysty, dopóki leży na jasnej scenie.
  bright: (on: boolean) => void
  start: () => void
  label: string
}) {
  const root = useRef<HTMLElement>(null)
  const stage = useRef<Show>(null)
  const still = useReducedMotion()
  const [life, revive] = useRevive()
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
      ['400 40px Anton', 'DŹWIGNIA KONTRAKT NA RÓŻNICĘ ×100 $'],
      ['700 40px "Space Mono"', '0123 $%'],
      ['600 40px "Manrope Variable"', 'Dzwoni broker'],
    ].map(([font, text]) => document.fonts.load(font, text))
    const ready = Promise.race([Promise.allSettled(fonts), new Promise((done) => setTimeout(done, 1500))])
    ready.then(() =>
      // Ciemny ekran ma się pokazać, zanim karta graficzna zacznie przygotowywać scenę.
      requestAnimationFrame(() =>
        setTimeout(() => {
          if (gone) return
          setActive(0)
          stage.current = show(node, header.current, {
            still,
            active: setActive,
            bright: (on) => tell.current(on),
          })
          if (!stage.current) setFlat(true)
        }),
      ),
    )
    return () => {
      gone = true
      node.removeEventListener('webglcontextlost', lost, true)
      stage.current?.stop()
      stage.current = null
    }
  }, [flat, still, life, header, revive])
  const left = topics[(active + topics.length - 1) % topics.length],
    right = topics[(active + 1) % topics.length]
  return (
    <main className={'cfd' + (still ? ' still' : '')} id="cfd" ref={root}>
      {flat ? (
        <section className="wrap cfd-plain" aria-label="Poznaj CFD">
          <h1>Daj się wkręcić.</h1>
          <p>{lead}</p>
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
          {!still && !life && <canvas className="cfd-splash" aria-hidden="true" />}
          <canvas className="cfd-pour" aria-hidden="true" />
          <section className="cfd-film" aria-label="Poznaj CFD">
            <div className="cfd-stage">
              <canvas className="cfd-scene" key={life} aria-hidden="true" />
              <div className="cfd-outline" aria-hidden="true">
                CFD
              </div>
              <div className="cfd-headline">
                <h1>
                  <span>Daj się</span> <span>wkręcić.</span>
                </h1>
                <p>{lead}</p>
              </div>
            </div>
          </section>
          <div className="cfd-ringwrap">
            <section className="cfd-ring" aria-label="Najważniejsze pojęcia">
              <canvas key={life} aria-hidden="true" />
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
                <div className="cfd-pager" role="group" aria-label="Wybierz pojęcie">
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
      <div className="cfd-after" ref={after}>
        <section className="wrap cfd-block">
          <h2>Co robi dźwignia</h2>
          <p className="cfd-lead">Przesuń cenę i zobacz, co zostaje z wkładu 1 000 $.</p>
          <Leverage />
        </section>
        <section className="wrap cfd-block">
          <h2>Jak gramy</h2>
          <ol className="cfd-steps">
            {steps.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="cfd-real">
          <div className="wrap">
            <h2>Na prawdziwym CFD traci większość</h2>
            <div>
              <p>
                Europejski nadzór ESMA podawał w 2018 roku, że na CFD traci od 74% do 89% rachunków zwykłych
                klientów. Tutaj sprawdzisz to za darmo: nic nie wpłacasz i nic nie wypłacasz.
              </p>
              <button type="button" className="pill solid" onClick={start}>
                {label} <ArrowUpRight />
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
