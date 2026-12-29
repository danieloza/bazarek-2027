import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { ChevronDown, Pin, PinOff, ReceiptText } from 'lucide-react'
import { whole, type Deal } from './deal'
import { lever } from './format'
import { Ticket } from './Ticket'
import { tr } from '../lang'

export type Slip = '' | 'auto' | 'hand'
const IDLE = 8000

// Kafelek zlecenia. Przypięte widać zawsze, a zwinięte to sam pasek: wysuwa się przy transakcji i chowa po niej.
export function Order({
  deal,
  pinned,
  pin,
  slip,
  setSlip,
}: {
  deal: Deal
  pinned: boolean
  pin: () => void
  // auto: wysunęło się samo, bo gracz zaczął coś ustawiać na wykresie.
  slip: Slip
  setSlip: (slip: Slip) => void
}) {
  const box = useRef<HTMLDivElement>(null),
    strip = useRef<HTMLButtonElement>(null),
    body = useRef<HTMLDivElement>(null)
  const id = useId()
  const open = pinned || !!slip
  const { draft, aim } = deal
  // Klawiatura nie może zostać w schowanym zleceniu.
  useLayoutEffect(() => {
    if (!open && body.current?.contains(document.activeElement)) strip.current?.focus({ preventScroll: true })
  }, [open])
  // Samo się wysunęło, więc samo się chowa, gdy gracz jednak nic z nim nie robi.
  useEffect(() => {
    if (pinned || slip !== 'auto' || aim !== null) return
    const timer = setInterval(() => {
      if (!box.current?.matches(':hover, :focus-within')) setSlip('')
    }, IDLE)
    return () => clearInterval(timer)
  }, [pinned, slip, aim, draft.long, draft.stake, draft.lever, draft.sl, draft.tp, draft.trail])
  const word = tr`${draft.long ? tr('Kup') : tr('Sprzedaj')} ${lever(draft.lever)} za ${whole(draft.stake)}`
  return (
    <div
      ref={box}
      className={
        'desk-order' + (pinned ? '' : ' slip') + (open ? '' : ' folded') + (draft.long ? '' : ' short')
      }
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || pinned || !slip) return
        e.stopPropagation()
        setSlip('')
      }}
    >
      {!pinned && (
        <button
          type="button"
          ref={strip}
          className="desk-strip"
          aria-expanded={open}
          aria-controls={id}
          title={open ? tr('Schowaj zlecenie') : tr('Pokaż zlecenie')}
          onClick={() => setSlip(slip ? '' : 'hand')}
        >
          <ReceiptText />
          <b>{tr('Zlecenie')}</b>
          <span>{word}</span>
          <ChevronDown />
        </button>
      )}
      <div className="desk-fold" id={id} ref={body} inert={!open}>
        <Ticket
          deal={deal}
          extra={
            <button
              type="button"
              className="desk-pin-order"
              aria-label={pinned ? tr('Chowaj zlecenie') : tr('Przypnij zlecenie')}
              title={
                pinned
                  ? tr('Chowaj zlecenie: wysunie się przy transakcji')
                  : tr('Przypnij zlecenie, żeby było widać je zawsze')
              }
              onClick={pin}
            >
              {pinned ? <PinOff /> : <Pin />}
            </button>
          }
        />
      </div>
    </div>
  )
}
