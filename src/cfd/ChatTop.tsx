import { useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Pin } from 'lucide-react'
import { percent } from '../model'
import { From } from './Board'
import { monthName } from './format'
import { ENTRY, lackOf, type Round } from './ledger'
import type { Row } from './rivals'
import { GUEST, type Post } from './wire'
import { Words } from './Words'

type Slide = { key: string; head: ReactNode; text: string; nick: string; part?: number }
// Co się dzieje w tej rundzie: kto prowadzi i gdzie stoi gracz. Bez konta widać tylko własny wynik, więc nie ma z kim
// się porównać.
function slidesOf(rows: Row[], outside: Row[], round: Round): Slide[] {
  if ([...rows, ...outside].some((row) => row.self && row.nick === GUEST)) return []
  const list: Slide[] = [],
    [first, second] = rows,
    place = rows.findIndex((row) => row.self),
    me = rows[place] ?? outside.find((row) => row.self)
  if (first)
    list.push({
      key: 'lider',
      head: (
        <>
          {monthName(round.from)}: {place === 0 ? 'prowadzisz' : 'prowadzi'} <b>{first.nick}</b>
        </>
      ),
      text: percent(first.result) + (second ? `, za plecami ${second.nick} ${percent(second.result)}` : ''),
      nick: first.nick,
    })
  if (place > 0)
    list.push({
      key: 'ja',
      head: (
        <>
          Twoje miejsce: <b>#{place + 1}</b>
        </>
      ),
      text: `${percent(me!.result)}, wyżej ${rows[place - 1].nick} ${percent(rows[place - 1].result)}`,
      nick: me!.nick,
    })
  const { entry } = me ?? {}
  if (place < 0 && entry && lackOf(round.id, entry)) {
    const closed = Math.min(entry.closed, ENTRY.closed),
      days = Math.min(entry.days, ENTRY.days)
    list.push({
      key: 'próg',
      head: 'Twoja droga do rankingu',
      text: `${closed}/${ENTRY.closed} pozycji, ${days}/${ENTRY.days} dni`,
      nick: me!.nick,
      part: (closed + days) / (ENTRY.closed + ENTRY.days),
    })
  }
  return list
}
export function ChatStrip({
  rows,
  outside,
  round,
  show,
}: {
  rows: Row[]
  outside: Row[]
  round: Round
  show: (nick: string) => void
}) {
  const slides = slidesOf(rows, outside, round),
    [at, setAt] = useState(0),
    slide = slides[at % slides.length]
  if (!slide) return null
  const turn = (way: number) => setAt((at + way + slides.length) % slides.length)
  return (
    <section className="chat-strip" aria-label="Ranking w skrócie">
      {slides.length > 1 && (
        <button type="button" aria-label="Poprzednia wiadomość" onClick={() => turn(-1)}>
          <ChevronLeft />
        </button>
      )}
      <button
        type="button"
        key={slide.key}
        className="chat-slide"
        title="Karta gracza"
        onClick={() => show(slide.nick)}
      >
        <span>{slide.head}</span>
        <small>{slide.text}</small>
        {slide.part !== undefined && <i style={{ '--part': slide.part } as CSSProperties} />}
      </button>
      {slides.length > 1 && (
        <button type="button" aria-label="Następna wiadomość" onClick={() => turn(1)}>
          <ChevronRight />
        </button>
      )}
    </section>
  )
}

// Wpis przypięty przez moderatora, a bez niego zasady. Zwinięty zajmuje jeden wiersz.
export function ChatPin({ pin, unpin }: { pin?: Post; unpin?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="chat-pin" aria-label="Przypięte" data-open={open || undefined}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <small>
          <Pin />
          {pin ? (
            <>
              Przypięty wpis: <From platform={pin.platform} /> {pin.nick}
            </>
          ) : (
            'Zasady czatu'
          )}
        </small>
        <span>
          {pin ? (
            <Words text={pin.text} />
          ) : (
            'Bez linków i wyzwisk. Po każdym wpisie są 3 sekundy przerwy. Kliknij nick, żeby odpowiedzieć albo zgłosić wpis.'
          )}
        </span>
        <ChevronDown />
      </button>
      {open && pin && unpin && (
        <button type="button" onClick={unpin}>
          Odepnij
        </button>
      )}
    </section>
  )
}
