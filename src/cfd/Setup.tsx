import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { ArrowLeft, DoorClosed, MessagesSquare, Users } from 'lucide-react'
import { mail } from './mail'
import { Called } from './Thread'
import { doorways, type Doorway, type Face } from './wire'
import { tr, words } from '../lang'

const doors: Record<Doorway, readonly [name: string, note: string]> = words({
  wszyscy: ['Wszyscy gracze', 'Każdy może zacząć z Tobą rozmowę.'],
  znajomi: ['Tylko moi rozmówcy', 'Osoby, do których piszesz albo odpisujesz.'],
  nikt: ['Nikt', 'Rozmowy zostają, ale nowe wiadomości nie przychodzą.'],
} as const)
const signs: Record<Doorway, ReactNode> = {
  ...{ wszyscy: <Users />, znajomi: <MessagesSquare />, nikt: <DoorClosed /> },
}

// Ustawienia skrzynki. W skrzynce stoją w miejscu rozmowy, a w oknie czatu w miejscu listy.
export function Setup({ back }: { back: () => void }) {
  const { kto, walls, muted, threads, failed } = useSyncExternalStore(mail.subscribe, mail.view)
  const [stuck, setStuck] = useState(false),
    // Kliknięty wybór widać od razu. Gdy serwer go nie przyjmie, wraca poprzedni.
    [wish, setWish] = useState<Doorway>()
  const run = async (job: Promise<boolean>) => setStuck(!(await job))
  const choose = async (one: Doorway) => {
    setWish(one)
    await run(mail.door(one))
    setWish((now) => (now === one ? undefined : now))
  }
  const people = (
    title: string,
    empty: string,
    list: Face[],
    undo: [text: string, name: (nick: string) => string],
    free: (id: number) => void,
  ) => (
    <section>
      <h3>
        {title} {list.length > 0 && <i>{list.length}</i>}
      </h3>
      {list.length ? (
        <ul aria-label={title}>
          {list.map((who) => (
            <li key={who.id}>
              <b className="mail-name">
                <Called who={who} />
              </b>
              <button type="button" aria-label={undo[1](who.nick)} onClick={() => free(who.id)}>
                {undo[0]}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>{empty}</p>
      )}
    </section>
  )
  return (
    <>
      <header>
        <button
          type="button"
          aria-label={tr('Zamknij ustawienia')}
          title={tr('Zamknij ustawienia')}
          onClick={back}
          autoFocus
        >
          <ArrowLeft />
        </button>
        <h2>{tr('Ustawienia')}</h2>
      </header>
      <div className="mail-setup">
        {(stuck || (failed && !threads)) && (
          <p role="alert">{tr('Serwer nie odpowiada. Spróbuj jeszcze raz.')}</p>
        )}
        <section>
          <h3 id="mail-doors">{tr('Kto może do Ciebie pisać')}</h3>
          <div role="radiogroup" aria-labelledby="mail-doors">
            {doorways.map((one) => (
              <label key={one}>
                <input
                  type="radio"
                  name="mail-doors"
                  checked={(wish ?? kto) === one}
                  disabled={!threads}
                  onChange={() => void choose(one)}
                />
                {signs[one]}
                <span>
                  <b>{doors[one][0]}</b>
                  <small>{doors[one][1]}</small>
                </span>
              </label>
            ))}
          </div>
        </section>
        {people(
          tr('Wyciszone rozmowy'),
          tr('Żadna. Rozmowę wyciszysz w jej menu z trzema kropkami.'),
          muted,
          [tr('Cofnij'), (nick) => tr`Cofnij wyciszenie: ${nick}`],
          (id) => void run(mail.keep(id, 'glos')),
        )}
        {people(
          tr('Zablokowane osoby'),
          tr('Nikt. Osobę zablokujesz w menu rozmowy.'),
          walls,
          [tr('Odblokuj'), (nick) => tr`Odblokuj: ${nick}`],
          (id) => void run(mail.wall(id, false)),
        )}
      </div>
    </>
  )
}
