import { useRef } from 'react'
import { ChevronDown, LayoutDashboard, LogIn, LogOut, RotateCcw } from 'lucide-react'
import { leaveDemo, resetDemo } from './demo'
import { tr } from './lang'
import './guest.css'

// Znacznik trybu gościa stoi w nagłówku w miejscu konta. Pod nim są reset, wyjście i logowanie.
export function Guest({ panel, login }: { panel?: () => void; login: () => void }) {
  const chip = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLDivElement>(null)
  return (
    <div className="guest">
      <button type="button" className="guest-chip" popoverTarget="gosc" ref={chip}>
        <i aria-hidden="true" />
        <span>
          <b>{tr('Tryb gościa')}</b>
          <em> · </em>
          <small>{tr('Wirtualne środki')}</small>
        </span>
        <ChevronDown aria-hidden="true" />
      </button>
      <div
        id="gosc"
        popover="auto"
        ref={menu}
        className="guest-menu"
        onBeforeToggle={(e) => {
          if (e.newState !== 'open') return
          const { bottom, right } = chip.current!.getBoundingClientRect()
          e.currentTarget.style.top = bottom + 10 + 'px'
          e.currentTarget.style.right = Math.max(12, document.documentElement.clientWidth - right) + 'px'
        }}
        onClick={(e) => (e.target as Element).closest('button') && menu.current?.hidePopover()}
      >
        <p>
          {tr(
            'Wszystko działa od razu i bez konta. Skład i rachunek są tylko w tej karcie przeglądarki i znikają razem z nią.',
          )}
        </p>
        {panel && (
          <button type="button" onClick={panel}>
            <LayoutDashboard /> {tr('Mój kokpit')}
          </button>
        )}
        <button type="button" onClick={resetDemo}>
          <RotateCcw /> {tr('Zresetuj demo')}
        </button>
        <button type="button" onClick={() => leaveDemo('#start')}>
          <LogOut /> {tr('Wyjdź z demo')}
        </button>
        <button type="button" onClick={login}>
          <LogIn /> {tr('Zaloguj się')}
        </button>
      </div>
    </div>
  )
}
