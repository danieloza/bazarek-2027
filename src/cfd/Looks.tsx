import { useEffect, useRef } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { Tabs } from './Board'
import {
  backs,
  inks,
  kinds,
  panels,
  plain,
  scales,
  sizes,
  type Kind,
  type Look,
  type Panel,
  type Scale,
} from './look'
import { calm } from '../glide'

// Panel „Wygląd”. Każda zmiana działa od razu, więc widać ją na wykresie obok.
export function Looks({
  look,
  change,
  close,
}: {
  look: Look
  change: (part: Partial<Look>) => void
  close: () => void
}) {
  const box = useRef<HTMLElement>(null)
  const leave = useRef(close)
  leave.current = close
  useEffect(() => {
    box.current!.focus({ preventScroll: true })
    // Na telefonie panel zajmuje dół ekranu, więc wykres podjeżdża nad niego.
    if (getComputedStyle(box.current!).position === 'fixed')
      document
        .querySelector('.desk-view')
        ?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' })
    const listen = new AbortController()
    const { signal } = listen
    document.addEventListener(
      'pointerdown',
      (e) => {
        const target = e.target as Element
        // Przycisk „Wygląd” sam zamyka panel, który otworzył.
        if (!box.current?.contains(target) && !target.closest('.desk-look, [data-goal="look"]'))
          leave.current()
      },
      { signal },
    )
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape') return
        if (box.current?.contains(document.activeElement))
          document.querySelector<HTMLElement>('.desk-look')?.focus()
        leave.current()
      },
      { signal },
    )
    return () => listen.abort()
  }, [])
  const flip = (panel: Panel) =>
    change({ off: look.off.includes(panel) ? look.off.filter((p) => p !== panel) : [...look.off, panel] })
  return (
    <section className="desk-looks" role="dialog" aria-label="Wygląd" tabIndex={-1} ref={box}>
      <fieldset>
        <legend>Wykres</legend>
        <Tabs
          label="Rodzaj wykresu"
          list={Object.entries(kinds) as [Kind, string][]}
          value={look.kind}
          pick={(kind) => change({ kind })}
        />
      </fieldset>
      <fieldset>
        <legend>Skala cen</legend>
        <Tabs
          label="Skala cen"
          list={Object.entries(scales) as [Scale, string][]}
          value={look.scale}
          pick={(scale) => change({ scale })}
        />
      </fieldset>
      <fieldset>
        <legend>Kolory wzrostu i spadku</legend>
        <div className="desk-inks">
          {inks.map(({ name, up, down }) => (
            <button
              type="button"
              key={name}
              aria-label={name}
              title={name}
              aria-pressed={look.up === up && look.down === down}
              onClick={() => change({ up, down })}
            >
              <i style={{ background: up }} />
              <i style={{ background: down }} />
            </button>
          ))}
          <label>
            <input type="color" value={look.up} onChange={(e) => change({ up: e.target.value })} />
            <i style={{ background: look.up }} />
            Wzrost
          </label>
          <label>
            <input type="color" value={look.down} onChange={(e) => change({ down: e.target.value })} />
            <i style={{ background: look.down }} />
            Spadek
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Tło</legend>
        <div className="desk-backs">
          {backs.map(([back, name]) => (
            <button
              type="button"
              key={back}
              aria-label={name}
              title={name}
              aria-pressed={look.back === back}
              style={{ background: back }}
              onClick={() => change({ back })}
            />
          ))}
          <button
            type="button"
            className="desk-check"
            aria-pressed={look.grid}
            onClick={() => change({ grid: !look.grid })}
          >
            <Check /> Siatka
          </button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Wielkość</legend>
        <Tabs
          label="Wielkość interfejsu"
          list={sizes.map(([n, name]): [string, string] => [String(n), name])}
          value={String(look.size)}
          pick={(n) => change({ size: +n })}
        />
      </fieldset>
      <fieldset>
        <legend>Panele na ekranie</legend>
        <div className="desk-checks">
          {(Object.entries(panels) as [Panel, string][]).map(([panel, name]) => (
            <button
              type="button"
              key={panel}
              className="desk-check"
              aria-pressed={!look.off.includes(panel)}
              onClick={() => flip(panel)}
            >
              <Check /> {name}
            </button>
          ))}
        </div>
      </fieldset>
      <button type="button" className="desk-link" onClick={() => change(plain)}>
        <RotateCcw /> Przywróć domyślne
      </button>
    </section>
  )
}
