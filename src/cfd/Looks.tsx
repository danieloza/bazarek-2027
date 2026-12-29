import { useEffect, useRef } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { Tabs } from './Board'
import { backs, inks, kinds, plain, scales, sizes, type Kind, type Look, type Scale } from './look'
import { calm } from '../glide'
import { tr } from '../lang'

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
  return (
    <section className="desk-looks" role="dialog" aria-label={tr('Wygląd')} tabIndex={-1} ref={box}>
      <fieldset>
        <legend>{tr('Wykres')}</legend>
        <Tabs
          label={tr('Rodzaj wykresu')}
          list={Object.entries(kinds) as [Kind, string][]}
          value={look.kind}
          pick={(kind) => change({ kind })}
        />
      </fieldset>
      <fieldset>
        <legend>{tr('Skala cen')}</legend>
        <Tabs
          label={tr('Skala cen')}
          list={Object.entries(scales) as [Scale, string][]}
          value={look.scale}
          pick={(scale) => change({ scale })}
        />
      </fieldset>
      <fieldset>
        <legend>{tr('Kolory wzrostu i spadku')}</legend>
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
            {tr('Wzrost')}
          </label>
          <label>
            <input type="color" value={look.down} onChange={(e) => change({ down: e.target.value })} />
            <i style={{ background: look.down }} />
            {tr('Spadek')}
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend>{tr('Tło')}</legend>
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
            <Check /> {tr('Siatka')}
          </button>
        </div>
      </fieldset>
      <fieldset>
        <legend>{tr('Wielkość')}</legend>
        <Tabs
          label={tr('Wielkość interfejsu')}
          list={sizes.map(([n, name]): [string, string] => [String(n), name])}
          value={String(look.size)}
          pick={(n) => change({ size: +n })}
        />
      </fieldset>
      <button type="button" className="desk-link" onClick={() => change(plain)}>
        <RotateCcw /> {tr('Przywróć domyślne')}
      </button>
    </section>
  )
}
