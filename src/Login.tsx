import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { ArrowRight, ChevronRight, Download, Trash2, UserRound } from 'lucide-react'
import {
  ask as request,
  recognize,
  doors,
  konto,
  learn,
  remove,
  rename,
  returned,
  twin,
  type Door,
} from './konto'
import type { Me } from './cfd/wire'
import { depart } from './curtain'
import { calm } from './glide'
import { Mark } from './Mark'
import { AccountMark } from './StreamerLogin'
import { PRIVACY, TERMS } from './terms'
import { tr, words } from './lang'

export const useKonto = () => useSyncExternalStore(konto.subscribe, konto.view)

const troubles: Record<string, string> = words({
  wygaslo: 'Logowanie trwało za długo albo zaczęło się w innej karcie. Spróbuj jeszcze raz.',
  przerwane: 'Logowanie zostało przerwane. Nic się nie zmieniło.',
  usuniete: 'To konto zostało usunięte w tej rundzie. Zagrasz nim znowu od nowego miesiąca.',
  masz: 'Masz już konto w grze, tylko przez inną platformę. Jedna osoba ma jedno konto, więc wejdź tak jak zawsze.',
  mail: 'Ta platforma nie ma Twojego potwierdzonego adresu e-mail. Potwierdź go w jej ustawieniach i wróć albo wybierz inną.',
  blad: 'Platforma nie odpowiedziała tak, jak powinna. Spróbuj jeszcze raz za chwilę.',
})

const through: Record<Door, string> = words({
  ...{ discord: 'Discorda', twitch: 'Twitcha', kick: 'Kicka', youtube: 'YouTube', x: 'X' },
})
// Klik w platformę. Otwieranie w nowej karcie i ograniczony ruch zostają przy zwykłym linku.
function leave(e: MouseEvent<HTMLAnchorElement>, word: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || calm()) return
  e.preventDefault()
  const link = e.currentTarget
  void depart(
    { word, tone: getComputedStyle(link).getPropertyValue('--tone').trim(), from: 'edges' },
    link.href,
  )
}
// Drogi do prawdziwego logowania. Każda prowadzi na stronę platformy, a stamtąd z powrotem pod adres place.
export function Entrances({ place, only }: { place: string; only?: Door }) {
  const { platforms, down } = useKonto()
  if (!platforms.length)
    return down ? (
      <div className="join" role="alert">
        <p>{tr('Serwer gry nie odpowiada, więc nie da się teraz zalogować.')}</p>
        <button type="button" className="pill solid w-full" onClick={() => void learn()}>
          {tr('Spróbuj ponownie')}
        </button>
      </div>
    ) : (
      <p role="status">{tr('Sprawdzam, czym można się zalogować.')}</p>
    )
  return (
    <div className="providers">
      {(Object.entries(doors) as [Door, string][])
        .filter(([door]) => platforms.includes(door) && (!only || door === only))
        .map(([door, name]) => (
          <a
            href={`/api/wejscie/${door}?dalej=${encodeURIComponent(place)}`}
            data-door={door}
            onClick={(e) => leave(e, name)}
            key={door}
          >
            <Mark name={name} />
            {name}
            <ChevronRight size={17} />
          </a>
        ))}
    </div>
  )
}

const refusals: Record<string, string> = words({
  zly: 'Nick musi mieć od 2 do 24 znaków, w tym choć jedną literę albo cyfrę.',
  zajety: 'Ten nick ma już ktoś inny.',
  zastrzezony: 'Ten nick jest zastrzeżony. Wybierz inny.',
  cisza: 'Serwer gry nie odpowiada. Spróbuj jeszcze raz za chwilę.',
})
// Wybór nicka: na YouTube zawsze, a na innych platformach tylko wtedy, gdy tamten jest zajęty.
function NickForm({
  platform,
  wanted,
  named,
}: {
  platform: string
  wanted?: string
  named: (me: Me) => void
}) {
  const [text, setText] = useState('')
  const [state, setState] = useState<'' | 'wait' | keyof typeof refusals>('')
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => field.current?.focus({ preventScroll: true }), [])
  return (
    <form
      className="join"
      onSubmit={async (e) => {
        e.preventDefault()
        if (state === 'wait') return
        setState('wait')
        const { ja, powod } = await rename(text)
        if (ja) named(ja)
        else setState(powod!)
      }}
    >
      <span className="join-nick">
        <AccountMark provider={platform} />
        <span>
          <b>{wanted ? tr`Nick „${wanted}” jest zajęty` : tr('Wybierz nick')}</b>
          <small>{wanted ? tr('Wybierz inny, tylko do tej gry') : tr`${platform} nam go nie podaje`}</small>
        </span>
      </span>
      <label className="join-field">
        <span>{tr('Twój nick w rankingu')}</span>
        <input
          ref={field}
          value={text}
          maxLength={24}
          autoComplete="nickname"
          aria-invalid={!!state && state !== 'wait'}
          aria-describedby="join-hint"
          onChange={(e) => {
            setText(e.target.value)
            setState('')
          }}
        />
      </label>
      <p id="join-hint" role={state && state !== 'wait' ? 'alert' : undefined}>
        {state && state !== 'wait'
          ? refusals[state]
          : tr('Zobaczą go wszyscy gracze, a potem już go nie zmienisz. Nie wpisuj imienia i nazwiska.')}
      </p>
      <button className="pill solid w-full" disabled={text.trim().length < 2 || state === 'wait'}>
        {state === 'wait' ? tr('Zapisuję') : tr('Gram pod tym nickiem')} <ArrowRight />
      </button>
    </form>
  )
}

// Okno konta na stronie z serwerem gry.
export function Login({
  place,
  guest,
  proceed,
  named,
}: {
  place: string
  // Gracz wybrał nick i serwer go przyjął.
  named: (me: Me) => void
  guest?: () => void
  proceed?: () => void
}) {
  const { me } = useKonto()
  const trouble = !me && troubles[returned]
  // Ta osoba ma już konto, więc droga jest jedna. Resztę platform pokazuje dopiero na prośbę.
  const [all, setAll] = useState(false)
  const only = !me && !all && returned === 'masz' ? twin : undefined
  return (
    <div className="account-body">
      <small className="kicker">
        <UserRound size={15} /> {tr('Twoje konto')}
      </small>
      <h2>{me ? tr('Jeszcze nick') : only ? tr('Masz już konto') : tr('Zaloguj się')}</h2>
      {trouble && (
        <p role="alert" className="error">
          {trouble}
        </p>
      )}
      {me ? (
        <NickForm platform={me.platform} wanted={me.wanted} named={named} />
      ) : (
        <>
          {only ? (
            <p role="alert">{tr`Grasz już przez ${through[only]}. Jedna osoba ma jedno konto, więc wejdź tak jak zawsze.`}</p>
          ) : (
            <p>
              {tr(
                'Wybierz platformę. Logujesz się na jej stronie, więc hasła nie widzimy. Zapisujemy numer konta, jego wiek, nick i skrót adresu e-mail, bo jedna osoba ma jedno konto. Samego adresu nie trzymamy.',
              )}
            </p>
          )}
          <Entrances place={place} only={only} />
          {only && (
            <button type="button" className="back" onClick={() => setAll(true)}>
              {tr('Pokaż inne platformy')}
            </button>
          )}
          {guest && (
            <button type="button" className="pill solid w-full" onClick={guest}>
              {tr('Zagraj bez konta')} <ArrowRight />
            </button>
          )}
          {proceed && (
            <button type="button" className="pill solid w-full" onClick={proceed}>
              {tr('Ułóż skład bez logowania')} <ArrowRight />
            </button>
          )}
        </>
      )}
      <small>
        {!me && guest && tr('Bez konta rachunek zostaje w tej przeglądarce i nie wchodzi do rankingu. ')}
        <a href={TERMS} target="_blank">
          {tr('Regulamin')}
        </a>{' '}
        <a href={PRIVACY} target="_blank">
          {tr('Prywatność')}
        </a>
      </small>
    </div>
  )
}

function ShareProfile({ me }: { me: Me }) {
  const { platform, profile } = me
  const [channel, setChannel] = useState(profile?.channel ?? '')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const youtube = platform === 'YouTube',
    discord = platform === 'Discord'
  const save = async (visible: boolean) => {
    setBusy(true)
    try {
      const { data } = await request<{ ja?: Me; powod?: string }>('konto/profil', 'POST', {
        visible,
        channel: youtube ? channel : undefined,
      })
      if (!data.ja || data.ja.id !== konto.view().me?.id) {
        setNote(
          data.powod === 'bledne' && youtube
            ? tr('Wpisz nazwę kanału, np. @mojkanal.')
            : tr('Nie udało się zapisać ustawienia.'),
        )
        return
      }
      recognize(data.ja)
      setChannel(data.ja.profile?.channel ?? '')
      setNote(visible ? tr('Profil jest publiczny.') : tr('Link został ukryty.'))
    } catch {
      setNote(tr('Serwer nie odpowiada. Spróbuj ponownie.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="me-data share-profile" aria-label={tr('Profil publiczny CFD')}>
      <h2>{tr`Profil publiczny CFD · ${platform}`}</h2>
      <p>{tr`Po włączeniu każdy zobaczy link na Twojej karcie gracza i na czacie. ${
        discord
          ? tr('Adres zawiera Twój numer użytkownika Discord.')
          : youtube
            ? tr('Logowanie Google nie podaje kanału. Wpisz swój identyfikator YouTube.')
            : profile?.channel
              ? platform === 'X'
                ? tr`Twój profil: @${profile.channel}`
                : tr`Twój kanał: ${profile.channel}`
              : tr('Zaloguj się ponownie, żeby pobrać nazwę kanału.')
      }`}</p>
      <div>
        {youtube && (
          <input
            aria-label={tr('Kanał YouTube')}
            placeholder={tr('@mojkanal')}
            value={channel}
            maxLength={31}
            onChange={(e) => {
              setChannel(e.target.value)
              setNote('')
            }}
          />
        )}
        {(!profile?.visible || youtube) && (
          <button
            className="pill"
            type="button"
            disabled={busy || (!discord && !channel.trim())}
            onClick={() => void save(true)}
          >
            {profile?.visible ? tr('Zapisz kanał') : tr('Pokaż link do profilu')}
          </button>
        )}
        {profile?.visible && (
          <button className="back" type="button" disabled={busy} onClick={() => void save(false)}>
            {tr('Ukryj link')}
          </button>
        )}
      </div>
      {note && <p role="status">{note}</p>}
    </section>
  )
}

// Dane na serwerze: gracz może je pobrać i usunąć konto bez pisania do kogokolwiek.
export function AccountData() {
  const { me } = useKonto()
  const [asked, ask] = useState(false)
  const [state, setState] = useState<'' | 'wait' | 'failed'>('')
  return (
    <>
      {me && <ShareProfile key={me.id} me={me} />}
      <section className="me-data" aria-labelledby="me-data">
        <h2 id="me-data">{tr('Twoje dane')}</h2>
        <p>
          {tr(
            'Na serwerze jest numer i wiek konta z platformy, nick, skrót adresu e-mail, rachunek, ruchy z gry CFD i wiadomości z czatu.',
          )}{' '}
          <a href={PRIVACY}>{tr('Polityka prywatności')}</a>
        </p>
        {asked ? (
          <div role="group" aria-label={tr('Usunięcie konta')}>
            <p>
              {tr(
                'Usuwamy konto, rachunek i wszystkie ruchy, od razu i na zawsze. Tym samym kontem zagrasz znowu dopiero w następnym miesiącu.',
              )}
            </p>
            <button
              type="button"
              className="pill"
              disabled={state === 'wait'}
              onClick={async () => {
                setState('wait')
                if (!(await remove())) setState('failed')
              }}
            >
              {state === 'wait' ? tr('Usuwam') : tr('Usuń na zawsze')} <Trash2 />
            </button>
            <button type="button" className="back" onClick={() => ask(false)}>
              {tr('Zostaw konto')}
            </button>
            {state === 'failed' && (
              <p role="alert" className="error">
                {tr('Serwer gry nie odpowiada, więc konto jeszcze jest. Spróbuj za chwilę.')}
              </p>
            )}
          </div>
        ) : (
          <div>
            <a className="pill" href="/api/konto/dane" download>
              {tr('Pobierz dane')} <Download />
            </a>
            <button type="button" className="back" onClick={() => ask(true)}>
              {tr('Usuń konto')}
            </button>
          </div>
        )}
      </section>
    </>
  )
}
