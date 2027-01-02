import { useState, useSyncExternalStore } from 'react'
import { Bell, BellOff, Ellipsis, Trash2, UserRound, UserRoundCheck, UserRoundX } from 'lucide-react'
import { From } from './Board'
import { mail, type Pal } from './mail'
import { Item, Menu } from './Pop'
import type { Face, ThreadOrder } from './wire'
import { tr } from '../lang'

// Znak wyciszonej rozmowy.
export const Quiet = () => (
  <span className="mail-quiet" role="img" aria-label={tr('Wyciszona')} title={tr('Wyciszona')}>
    <BellOff />
  </span>
)
// Nick z platformą. Długi się przycina, a znak wyciszenia zostaje.
export const Called = ({ who, mute }: { who: Face; mute?: boolean }) => (
  <>
    <From platform={who.platform} />
    <span className="mail-nick">{who.nick}</span>
    {mute && <Quiet />}
  </>
)
type Props = {
  who: Pal & { id: number }
  // Gdzie powiedzieć, co się stało.
  say: (text: string) => void
  show?: (nick: string) => void
  // Rozmowa zniknęła ze skrzynki.
  gone?: () => void
}
const silent = () => tr('Serwer nie odpowiada. Spróbuj jeszcze raz.')

// Co można zrobić z rozmową: to samo okienko jest przy każdym wierszu listy i w otwartej rozmowie.
export const ThreadMenu = ({ row, ...props }: Props & { row?: boolean }) => (
  <Menu
    name={row ? tr`Opcje rozmowy: ${props.who.nick}` : tr('Opcje rozmowy')}
    icon={<Ellipsis />}
    className={row ? 'mail-more' : undefined}
    pop="chat-menu"
  >
    {(close) => <Choices {...props} close={close} />}
  </Menu>
)
function Choices({ who, say, show, gone, close }: Props & { close: () => void }) {
  const { mutes, walls } = useSyncExternalStore(mail.subscribe, mail.view),
    [sure, setSure] = useState(false)
  const mute = mutes.includes(who.id),
    blocked = walls.some(({ id }) => id === who.id)
  const keep = async (co: ThreadOrder, done: string) => {
    close()
    const ok = await mail.keep(who.id, co)
    say(ok ? done : silent())
    if (ok && co === 'usun') gone?.()
  }
  if (sure)
    return (
      <div className="chat-ask" role="group" aria-label={tr('Usuwanie rozmowy')}>
        <b>{tr('Usunąć tę rozmowę?')}</b>
        <small>
          {tr('Zniknie tylko z Twojej skrzynki. Druga osoba dalej ją widzi i może napisać znowu.')}
        </small>
        <div>
          <button type="button" onClick={() => void keep('usun', tr('Rozmowa usunięta z Twojej skrzynki.'))}>
            {tr('Usuń')}
          </button>
          <button type="button" autoFocus onClick={close}>
            {tr('Zostaw')}
          </button>
        </div>
      </div>
    )
  return (
    <>
      {show && (
        <Item
          icon={<UserRound />}
          text={tr('Karta gracza')}
          run={() => {
            close()
            show(who.nick)
          }}
        />
      )}
      <Item
        icon={mute ? <Bell /> : <BellOff />}
        text={mute ? tr('Wyłącz wyciszenie') : tr('Wycisz rozmowę')}
        run={() =>
          void (mute
            ? keep('glos', tr('Nowe wiadomości znowu widać przy ikonie.'))
            : keep('wycisz', tr('Wyciszone. Wiadomości przyjdą, ale bez liczby przy ikonie.')))
        }
      />
      <Item
        icon={blocked ? <UserRoundCheck /> : <UserRoundX />}
        text={blocked ? tr('Odblokuj') : tr('Zablokuj')}
        run={async () => {
          close()
          const ok = await mail.wall(who.id, !blocked)
          say(!ok ? silent() : blocked ? tr('Możecie znowu pisać.') : tr`${who.nick} już tu nie napisze.`)
        }}
      />
      <Item icon={<Trash2 />} text={tr('Usuń rozmowę')} run={() => setSure(true)} />
    </>
  )
}
