import { useEffect, useRef, useState } from 'react'
import { Plus, Unlink } from 'lucide-react'
import { ask, attach, detach, doors, joined, konto, recognize, type Door } from './konto'
import { SETTLE, type Me } from './cfd/wire'
import { depart } from './curtain'
import { calm } from './glide'
import { Mark } from './Mark'
import { troubles, useKonto } from './Login'
import { tr, words } from './lang'

// Wiadomość o podłączeniu pokazuje się raz, zaraz po powrocie ze strony platformy.
let news = joined
const moves = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
const doorOf = (platform: string) => (Object.keys(doors) as Door[]).find((key) => doors[key] === platform)!
// „Do gry wejdziesz teraz także przez…” i „Odłączyć…?”.
const through: Record<Door, string> = words({
  ...{ discord: 'Discorda', twitch: 'Twitcha', kick: 'Kicka', youtube: 'YouTube', x: 'X' },
})
const answers: Record<string, string> = words({
  zajete:
    'To konto ma już własne konto w grze, a dwóch kont w grze nie łączymy. Możesz usunąć tamto i podłączyć je od nowego miesiąca.',
  druga: 'Masz już podłączone inne konto z tej platformy. Najpierw je odłącz.',
  usuniete:
    'Konto w grze założone przez tę platformę zostało usunięte w tej rundzie. Podłączysz ją od nowego miesiąca.',
  odlaczone: 'To konto było podłączone do innego konta w grze. Tutaj podłączysz je od nowego miesiąca.',
  ostatnia: 'To Twoja jedyna platforma. Bez niej nie da się wejść do gry, więc najpierw podłącz inną.',
  'za-wczesnie': 'Platformę główną odłączysz, gdy inna będzie podłączona co najmniej 7 dni.',
  cisza: 'Serwer gry nie odpowiada. Spróbuj jeszcze raz za chwilę.',
})
const wordOf = (why: string) => answers[why] ?? troubles[why] ?? answers.cisza

type Row = { platform: string; channel?: string; visible: boolean; main: boolean; at: number }
const rowsOf = ({ platform, profile, links = [], joined: at }: Me): Row[] => [
  { platform, channel: profile?.channel, visible: !!profile?.visible, main: true, at },
  ...links.map((link) => ({ ...link, main: false })),
]

// Jedno konto w grze i wszystkie platformy, przez które się do niego wchodzi.
export function Links({ me }: { me: Me }) {
  const { platforms } = useKonto()
  const rows = rowsOf(me),
    free = platforms.filter((door) => !rows.some(({ platform }) => platform === doors[door]))
  const [busy, setBusy] = useState(false)
  // Platforma, o której odłączenie pyta strona.
  const [asked, setAsked] = useState('')
  const [note, setNote] = useState<{ text: string; bad?: boolean } | undefined>(
    news &&
      (news.why === 'polaczone'
        ? { text: tr`Gotowe. Do gry wejdziesz teraz także przez ${through[news.door]}.` }
        : { text: wordOf(news.why), bad: true }),
  )
  const told = useRef<HTMLParagraphElement>(null)
  // Gracz wrócił ze strony platformy, więc od razu widzi, co z tego wyszło.
  useEffect(() => {
    if (!news) return
    news = undefined
    // Panel po wejściu wraca na górę i jeszcze rośnie, bo jego części się doczytują, a Safari sama przewija stronę na
    // początek, gdy skończy wczytywać adres. Wiadomość trzyma się środka ekranu przez trzy sekundy albo do pierwszego
    // ruchu gracza.
    const hold = () => told.current?.scrollIntoView({ block: 'center', behavior: 'instant' }),
      size = new ResizeObserver(hold),
      free = () => {
        size.disconnect()
        clearTimeout(timer)
        removeEventListener('scroll', hold)
        for (const name of moves) removeEventListener(name, free)
      },
      timer = setTimeout(free, 3000)
    addEventListener('scroll', hold, { passive: true })
    for (const name of moves) addEventListener(name, free, { passive: true })
    size.observe(document.body)
    return free
  }, [])
  // Wykonuje jedną zmianę naraz i mówi, jak się skończyła.
  const run = async (job: () => Promise<{ text: string; bad?: boolean } | undefined>) => {
    setBusy(true)
    setNote(undefined)
    setNote(await job().catch(() => ({ text: answers.cisza, bad: true })))
    setBusy(false)
  }
  const join = (door: Door, tone: string) =>
    run(async () => {
      const { adres, powod } = await attach(door)
      if (!adres) return { text: wordOf(powod ?? 'cisza'), bad: true }
      if (calm()) location.assign(adres)
      else void depart({ word: doors[door], tone, from: 'edges' }, adres)
    })
  const part = (platform: string) =>
    run(async () => {
      const powod = await detach(platform)
      setAsked('')
      return powod
        ? { text: wordOf(powod), bad: true }
        : { text: tr`Odłączone. Przez ${through[doorOf(platform)]} nie wejdziesz już do tej gry.` }
    })
  const show = ({ platform }: Row, visible: boolean, channel?: string) =>
    run(async () => {
      const { data } = await ask<{ ja?: Me; powod?: string }>('konto/profil', 'POST', {
        ...{ platforma: platform, visible, channel },
      })
      if (!data.ja || data.ja.id !== konto.view().me?.id)
        return {
          text:
            data.powod === 'bledne' && platform === 'YouTube'
              ? tr('Wpisz nazwę kanału, np. @mojkanal.')
              : tr('Nie udało się zapisać ustawienia.'),
          bad: true,
        }
      recognize(data.ja)
      return { text: visible ? tr('Profil jest publiczny.') : tr('Link został ukryty.') }
    })
  return (
    <section className="me-data me-links" aria-labelledby="me-links">
      <h2 id="me-links">{tr('Połączone konta')}</h2>
      <p>
        {tr(
          'Przez każdą z tych platform wejdziesz na to samo konto w grze. Inni zobaczą na Twojej karcie i na czacie tylko te profile, które pokażesz.',
        )}
      </p>
      {note && (
        <p ref={told} role={note.bad ? 'alert' : 'status'} className={note.bad ? 'error' : undefined}>
          {note.text}
        </p>
      )}
      <ul>
        {rows.map((row) => (
          <Item
            {...{ row, busy, asked: asked === row.platform }}
            // Główną odłącza się dopiero, gdy jest ją czym zastąpić.
            why={
              !row.main
                ? ''
                : rows.length === 1
                  ? 'ostatnia'
                  : rows.some(({ main, at }) => !main && at <= Date.now() - SETTLE)
                    ? ''
                    : 'za-wczesnie'
            }
            ask={setAsked}
            part={part}
            show={show}
            key={row.platform}
          />
        ))}
      </ul>
      {!!free.length && (
        <div>
          {free.map((door) => (
            <button
              type="button"
              className="pill"
              disabled={busy}
              data-door={door}
              onClick={(e) =>
                void join(door, getComputedStyle(e.currentTarget).getPropertyValue('--tone').trim())
              }
              key={door}
            >
              <Mark name={doors[door]} /> {tr`Podłącz ${doors[door]}`} <Plus />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function Item({
  row,
  busy,
  asked,
  why,
  ask,
  part,
  show,
}: {
  row: Row
  busy: boolean
  asked: boolean
  // Dlaczego tej platformy nie da się teraz odłączyć.
  why: string
  ask: (platform: string) => void
  part: (platform: string) => Promise<void>
  show: (row: Row, visible: boolean, channel?: string) => Promise<void>
}) {
  const { platform, channel, visible, main } = row
  const youtube = platform === 'YouTube',
    discord = platform === 'Discord'
  const [text, setText] = useState(channel ?? '')
  useEffect(() => setText(channel ?? ''), [channel])
  const name = youtube ? text.trim() : channel
  return (
    <li>
      <Mark name={platform} />
      <span>
        <b>{platform}</b>
        <small>
          {[
            main && tr('Główne, od niego jest znak przy Twoim nicku'),
            !youtube &&
              !discord &&
              (channel ? '@' + channel : tr('Zaloguj się nim jeszcze raz, żeby pobrać nazwę')),
            discord && tr('Link zawiera Twój numer użytkownika Discord'),
            youtube && !channel && tr('Google nie podaje kanału, więc wpisz go tutaj'),
          ]
            .filter(Boolean)
            .join('. ')}
        </small>
      </span>
      {youtube && (
        <input
          aria-label={tr('Kanał YouTube')}
          placeholder={tr('@mojkanal')}
          value={text}
          maxLength={31}
          onChange={(e) => setText(e.target.value)}
        />
      )}
      <span className="me-link-acts">
        {(!visible || (youtube && name !== (channel ?? ''))) && (
          <button
            type="button"
            className="back"
            disabled={busy || (!discord && !name)}
            aria-label={`${visible ? tr('Zapisz kanał') : tr('Pokaż link do profilu')}: ${platform}`}
            onClick={() => void show(row, true, youtube ? text : undefined)}
          >
            {visible ? tr('Zapisz kanał') : tr('Pokaż link do profilu')}
          </button>
        )}
        {visible && (
          <button
            type="button"
            className="back"
            disabled={busy}
            aria-label={`${tr('Ukryj link')}: ${platform}`}
            onClick={() => void show(row, false)}
          >
            {tr('Ukryj link')}
          </button>
        )}
        {!asked && !why && (
          <button
            type="button"
            className="back"
            disabled={busy}
            aria-label={tr`Odłącz ${platform}`}
            onClick={() => ask(platform)}
          >
            {tr('Odłącz')}
          </button>
        )}
      </span>
      {main && why === 'za-wczesnie' && <small className="me-link-why">{answers[why]}</small>}
      {asked && (
        <div role="group" aria-label={tr`Odłączenie ${platform}`}>
          <p>
            {tr`Przez ${through[doorOf(platform)]} nie wejdziesz już do tej gry, a do końca miesiąca nie założysz tym kontem nowego. Inne urządzenia zostaną wylogowane.`}{' '}
            {main && tr('Nick zostaje, a znak przy nim zmieni się na następną platformę.')}
          </p>
          <button type="button" className="pill" disabled={busy} onClick={() => void part(platform)}>
            {tr('Odłącz na pewno')} <Unlink />
          </button>
          <button type="button" className="back" onClick={() => ask('')}>
            {tr('Zostaw')}
          </button>
        </div>
      )}
    </li>
  )
}
