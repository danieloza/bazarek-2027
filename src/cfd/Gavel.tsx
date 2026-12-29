import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { From } from './Board'
import { inkOf, spell } from './speech'
import type { Blocked, Face } from './wire'

const lengths = [
  [60, '1 min'],
  [600, '10 min'],
  [3600, '1 h'],
  [86_400, '24 h'],
  [604_800, '7 dni'],
] as const
// Wyciszenie na wybrany czas, w karcie gracza.
export const Mutes = ({ mute }: { mute: (seconds: number) => void }) => (
  <div className="chat-mutes" role="group" aria-label="Wycisz na">
    <small>Wycisz na</small>
    {lengths.map(([seconds, text]) => (
      <button key={seconds} type="button" onClick={() => mute(seconds)}>
        {text}
      </button>
    ))}
  </div>
)

// Lista zablokowanych. Widzi ją tylko moderator.
export function Blocks({
  list,
  undo,
  back,
}: {
  list: Blocked[]
  undo: (one: Face) => void
  back: () => void
}) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(timer)
  }, [])
  const live = list.filter(({ until }) => !until || until > now)
  return (
    <section className="chat-side" aria-label="Zablokowani">
      <header>
        <button type="button" aria-label="Wróć do czatu" title="Wróć do czatu" onClick={back} autoFocus>
          <ArrowLeft />
        </button>
        <h2>Zablokowani</h2>
      </header>
      {live.length ? (
        <ul className="chat-blocks">
          {live.map((one) => (
            <li key={one.id}>
              <span>
                <b style={{ color: inkOf(one.id) }}>
                  <From platform={one.platform} />
                  {one.nick}
                </b>
                <small>
                  {one.until ? `Wyciszenie, jeszcze ${spell(one.until - now)}` : 'Ban'} (
                  {one.by ?? 'organizator'})
                </small>
              </span>
              <button type="button" aria-label={`Cofnij: ${one.nick}`} onClick={() => undo(one)}>
                Cofnij
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="chat-empty">Nikt nie ma bana ani wyciszenia.</p>
      )}
    </section>
  )
}
