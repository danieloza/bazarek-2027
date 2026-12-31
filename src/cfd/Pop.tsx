import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { clamp } from './math'

// Zamyka okienko kliknięciem obok i klawiszem Escape, a fokus oddaje przyciskowi, który je otworzył.
export function useLeave(
  box: RefObject<HTMLElement | null>,
  close: () => void,
  // Czy kliknięty element sam zamyka to okienko, bo je otworzył.
  own: (target: Element) => boolean,
  back: () => HTMLElement | null | undefined,
) {
  const now = useRef({ close, own, back })
  now.current = { close, own, back }
  useEffect(() => {
    const listen = new AbortController(),
      { signal } = listen
    document.addEventListener(
      'pointerdown',
      (e) => {
        const target = e.target as Element
        if (!box.current?.contains(target) && !now.current.own(target)) now.current.close()
      },
      { signal, capture: true },
    )
    document.addEventListener(
      'keydown',
      (e) => {
        // Escape zamyka tylko okienko na wierzchu.
        const top = document.querySelector('[data-pop]')
        if (e.key !== 'Escape' || (top && top !== box.current)) return
        e.stopPropagation()
        e.preventDefault()
        if (box.current?.contains(document.activeElement)) now.current.back()?.focus()
        now.current.close()
      },
      { signal, capture: true },
    )
    return () => listen.abort()
  }, [box])
}

type Side = 'below' | 'right'
// Okienko przy przycisku. Leży w najwyższej warstwie przeglądarki, więc żaden panel go nie ucina,
// a w dokumencie stoi prosto w grze, więc nie łapie stylów paska, z którego się otworzyło.
export function Floating({
  label,
  anchor,
  side = 'below',
  skin = 'desk-pop',
  className = '',
  first,
  close,
  children,
}: {
  label: string
  anchor: RefObject<HTMLElement | null>
  side?: Side
  // Wygląd okienka. Poza grą jest inny, bo tam nie ma jej stylów.
  skin?: string
  className?: string
  // Co dostaje fokus na początku, jeśli nie wybrana pozycja.
  first?: string
  close: () => void
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = box.current!
    if (!node.matches(':popover-open')) node.showPopover?.()
    const put = () => {
      if (!anchor.current) return
      const a = anchor.current.getBoundingClientRect(),
        w = node.offsetWidth,
        beside = side === 'right' && a.right + w + 12 < innerWidth,
        x = beside ? a.right + 6 : a.left + w + 8 > innerWidth ? a.right - w : a.left,
        full = node.scrollHeight + node.offsetHeight - node.clientHeight,
        below = innerHeight - a.bottom - 14,
        under = full <= below || below >= a.top - 14
      // Długie okienko przewija się w środku, zamiast zasłonić przycisk, z którego się otworzyło.
      node.style.maxHeight = beside ? '' : Math.max(160, under ? below : a.top - 14) + 'px'
      const h = node.offsetHeight
      node.style.left = clamp(x, 8, Math.max(8, innerWidth - w - 8)) + 'px'
      node.style.top =
        clamp(
          beside ? a.top - 4 : under ? a.bottom + 6 : a.top - h - 6,
          8,
          Math.max(8, innerHeight - h - 8),
        ) + 'px'
    }
    put()
    const listen = new AbortController(),
      { signal } = listen,
      watcher = new ResizeObserver(put)
    watcher.observe(node)
    addEventListener('resize', put, { signal })
    addEventListener('scroll', put, { signal, capture: true, passive: true })
    return () => {
      listen.abort()
      watcher.disconnect()
    }
  }, [anchor, side])
  useEffect(() => {
    const own = box.current!.querySelector<HTMLElement>(
      first ?? '[aria-pressed="true"], button:not(:disabled), input',
    )
    ;(own ?? box.current!).focus({ preventScroll: true })
  }, [])
  useLeave(
    box,
    close,
    (target) => !!anchor.current?.contains(target),
    () => anchor.current,
  )
  return createPortal(
    <div
      ref={box}
      popover="manual"
      data-pop=""
      className={skin + ' ' + className}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
    >
      {children}
    </div>,
    anchor.current?.closest('.desk') ?? document.body,
  )
}

// Przycisk z okienkiem.
export function Menu({
  name,
  icon,
  text,
  after,
  label = name,
  side,
  className,
  pop,
  pressed,
  chosen,
  instead,
  disabled,
  children,
}: {
  // Nazwa przycisku i, jeśli nie ma osobnej, okienka.
  name: string
  icon: ReactNode
  text?: ReactNode
  // Znak za napisem.
  after?: ReactNode
  label?: string
  side?: Side
  className?: string
  pop?: string
  pressed?: boolean
  // Przycisk jest też zakładką: wybraną albo nie. Klik w niewybraną robi instead, a okienka nie otwiera.
  chosen?: boolean
  instead?: () => void
  disabled?: boolean
  children: (close: () => void) => ReactNode
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <button
        type="button"
        ref={button}
        className={className}
        aria-label={name}
        title={name}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-pressed={chosen}
        data-on={pressed || undefined}
        disabled={disabled}
        onClick={instead ?? (() => setOpen(!open))}
      >
        {icon}
        {text}
        {after}
      </button>
      {open && (
        <Floating {...{ label, side, close }} anchor={button} className={pop}>
          {children(() => {
            button.current?.focus({ preventScroll: true })
            close()
          })}
        </Floating>
      )}
    </>
  )
}

// Jedna pozycja w okienku z wyborem.
export function Item({
  icon,
  text,
  note,
  pressed,
  disabled,
  run,
}: {
  icon?: ReactNode
  text: ReactNode
  note?: ReactNode
  pressed?: boolean
  disabled?: boolean
  run: () => void
}) {
  return (
    <button type="button" className="desk-item" aria-pressed={pressed} disabled={disabled} onClick={run}>
      {icon}
      <span>{text}</span>
      {note && <small>{note}</small>}
    </button>
  )
}
