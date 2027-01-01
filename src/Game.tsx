import { useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowRight, ArrowLeft, Check, ChevronRight, Lock, UserRound, X } from 'lucide-react'
import { cash, isCash, lockEntry, offeredTo, platformNick, stockId, type Stock, type Entry } from './model'
import { local, type Account } from './account'
import { demo } from './demo'
import { live, nickAt } from './konto'
import { Entrances } from './Login'
import { entriesOpen, season } from './stage'
import { TERMS } from './terms'
import { getCatalog, type Catalog } from './catalog'
import { Closed, Locked, Review } from './Lineup'
import { Market, WildPicker } from './Picker'
import { TeamBust, TeamCarousel, teamIndex } from './Teams'
import { fireworks } from './components/ui/fireworks'
import { countryName, Flag } from './countries'
import { Mark } from './Mark'
import { AccountMark, StreamerLogin } from './StreamerLogin'
import { EMAIL, reserved } from './streamers'
import { later, tr } from './lang'

const nothing: Stock[] = []
// Podpowiedzi w stopce kreatora. Termin i wynik ma tylko tryb pokazowy.
const until = season ? later('Zmiany do 30 grudnia') : later('Potem też go zmienisz'),
  blank = season ? later('Puste pole daje 0% przez cały rok') : later('Pole może zostać puste')
type Auth = {
  provider: string
  streamer: string
  // Konto założone już w tej przeglądarce. Jest jedno i należy do jednej platformy.
  account: Account | null
  login: (provider: string, streamer?: string) => void
}
function Providers({ account, streamer, login, owner }: Omit<Auth, 'provider'> & { owner?: Entry | null }) {
  // Zatwierdzony skład otwiera tylko to konto, z którego powstał.
  const only = owner?.provider
  const mine = only ?? account?.provider
  const [asked, ask] = useState('')
  const confirm = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (asked) confirm.current?.focus({ preventScroll: true })
  }, [asked])
  if (live) return <Entrances place="#panel" />
  if (asked && !mine)
    return (
      <div className="join">
        <span className="join-nick">
          <Mark name={asked} />
          <span>
            <b>{platformNick(asked)}</b>
            <small>{tr('Taki nick dostaniesz na tej stronie')}</small>
          </span>
        </span>
        <p>{tr('Konto na Bazarku zakładasz raz. Potem nie zmienisz platformy ani nie założysz drugiego.')}</p>
        <button type="button" className="pill solid w-full" ref={confirm} onClick={() => login(asked)}>
          {tr('Załóż konto')} <Check />
        </button>
        <button type="button" className="back" onClick={() => ask('')}>
          <ArrowLeft size={17} /> {tr('Inna platforma')}
        </button>
      </div>
    )
  return (
    <>
      <div className="providers">
        {offeredTo(mine).map((p) => (
          <button
            type="button"
            onClick={() => (mine ? login(p) : ask(p))}
            disabled={!!mine && p !== mine}
            className={p === mine ? 'mine' : undefined}
            key={p}
          >
            <Mark name={p} />
            {p}
            <ChevronRight size={17} />
          </button>
        ))}
      </div>
      {season && (!only || only === EMAIL) && (
        <StreamerLogin streamer={streamer} login={login} owner={only && owner?.nick} />
      )}
    </>
  )
}
export function Accounts({
  streamer,
  account,
  login,
  proceed,
  entry,
}: Omit<Auth, 'provider'> & {
  // Droga bez logowania. Gra na CFD jej nie ma.
  proceed?: () => void
  entry: Entry | null
}) {
  return (
    <div className="account-body">
      <small className="kicker">
        <UserRound size={15} /> {tr('Twoje konto')}
      </small>
      <h2>{entry?.provider || account ? tr('Zaloguj się') : tr('Załóż konto')}</h2>
      <p>
        {entry?.provider
          ? entry.streamer
            ? tr`Skład w tej przeglądarce należy do konta ${entry.nick}. Wejdź przez ten sam adres e-mail.`
            : tr`Twój skład jest przypisany do konta ${entry.provider}. Zaloguj się tą samą platformą.`
          : account
            ? tr`Masz już konto przez ${account.provider}. Wejdź tą samą platformą.`
            : tr('Wybierz jedną z czterech platform. Konto zakładasz raz i od niej dostajesz nick.')}
      </p>
      <Providers {...{ account, streamer, login }} owner={entry} />
      {proceed && (
        <button className="pill solid w-full" onClick={proceed}>
          {entriesOpen() ? tr('Ułóż skład bez logowania') : tr('Zapisy zamknięte')} <ArrowRight />
        </button>
      )}
      <small>
        {tr(local)}{' '}
        <a href={TERMS} target="_blank">
          {tr('Regulamin')}
        </a>
      </small>
    </div>
  )
}
type GameProps = Auth & {
  draft: Entry
  setDraft: Dispatch<SetStateAction<Entry>>
  step: number
  setStep: (step: number) => void
  save: (e: Entry) => void
}
// Jedyna droga do kreatora. Zatwierdzony skład otwiera go tylko „Zmień skład” w panelu (editing).
// W trybie pokazowym po 30 grudnia koniec zapisów zamyka go dla każdego przycisku na stronie.
export function Game({
  entry,
  close,
  panel,
  editing,
  owner,
  ...rest
}: GameProps & {
  entry: Entry | null
  // Skład zapisany w tej przeglądarce, także gdy właściciel jest wylogowany. Wyznacza konto do logowania.
  owner: Entry | null
  close: () => void
  panel?: () => void
  editing: boolean
}) {
  const [, recheck] = useReducer((n: number) => n + 1, 0)
  // Pieczęć uderza raz, w chwili zatwierdzenia albo zapisania zmian. Później to samo okno otwiera się już gotowe.
  const [fresh, celebrate] = useState<'' | 'new' | 'change'>('')
  const open = entriesOpen()
  // Zmieniać skład może tylko zalogowany właściciel, a o tym mówi wejście do panelu.
  if (entry && !(editing && open)) return <Locked {...{ entry, fresh, close, panel }} />
  if (!open) return <Closed close={close} />
  const save = (saved: Entry) => {
    celebrate(entry ? 'change' : 'new')
    rest.save(saved)
  }
  return <Builder {...rest} entry={entry} owner={owner} save={save} expire={recheck} />
}
function Builder({
  provider,
  streamer,
  account,
  login,
  draft: d,
  setDraft,
  step,
  setStep,
  save,
  expire,
  entry,
  owner,
}: GameProps & { expire: () => void; entry: Entry | null; owner: Entry | null }) {
  // Zmiana zatwierdzonego składu. Konto, nick i team streamera zostają z pierwszego zapisu.
  const change = !!entry
  const [catalog, setCatalog] = useState<Catalog | null>(null),
    [error, setError] = useState(''),
    [request, refresh] = useState(0)
  const [slot, setSlot] = useState(() => {
    if (step === 0 && d.picks.length === 4) return 0
    const local = d.picks.filter((s) => s.country === 'PL').length
    return local < 2 ? local : Math.min(3, d.picks.length)
  })
  const [card, setCard] = useState(() => teamIndex(d.team))
  const [sure, setSure] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [saving, setSaving] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const tiles = useRef<(HTMLButtonElement | null)[]>([])
  const nextButton = useRef<HTMLButtonElement>(null)
  const update = (patch: Partial<Entry>) => setDraft((old) => ({ ...old, ...patch }))
  useEffect(() => {
    getCatalog()
      .then(setCatalog)
      .catch(() => setError(tr('Katalog jest niedostępny.')))
  }, [request])
  // Skromne przejście między krokami: treść wjeżdża z kierunku, w którym idzie gracz.
  const place = useRef(step * 4 + slot)
  useEffect(() => {
    body.current?.scrollTo(0, 0)
    body.current?.focus({ preventScroll: true })
    setSure(false)
    const now = step * 4 + slot
    const back = now < place.current
    if (now !== place.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const ease = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
      body.current?.animate(
        [
          { opacity: 0, translate: (back ? -22 : 22) + 'px 0' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 320, easing: ease },
      )
      body.current?.parentElement?.querySelector('.game-header h2')?.animate(
        [
          { opacity: 0, translate: '0 8px' },
          { opacity: 1, translate: '0 0' },
        ],
        {
          duration: 280,
          easing: ease,
        },
      )
    }
    place.current = now
  }, [step, slot])
  const stocks = catalog?.stocks ?? nothing
  const sets = useMemo(
    () => [stocks.filter((s) => s.country === 'PL'), stocks.filter((s) => s.country !== 'PL')],
    [stocks],
  )
  const picks = [d.picks.filter((s) => s.country === 'PL'), d.picks.filter((s) => s.country !== 'PL')]
  const complete = picks.every((s) => s.length === 2)
  const cards = [picks[0][0], picks[0][1], picks[1][0], picks[1][1]]
  const marketIndex = slot < 2 ? 0 : 1
  const selected = cards[slot]
  function selectStock(s: Stock) {
    cards[slot] = s
    update({ picks: cards.filter(Boolean) })
  }
  const leaveEmpty = (i = slot) => {
    cards[i] = cash(i < 2)
    update({ picks: cards.filter(Boolean) })
  }
  const empty = !selected || isCash(selected)
  const nick = live ? nickAt(provider) : entry?.nick || streamer || nickAt(provider)
  // Streamer zawsze gra we własnym teamie.
  const team = streamer || d.team
  const taken = !streamer && reserved(nick)
  const ready = complete && !!team
  const valid = ready && !!provider && !taken
  const canProceed = step < 2 || (step === 2 ? ready : valid && sure)
  const final = {
    ...d,
    nick,
    team,
    provider,
    ...(streamer && { streamer: true }),
    picks: cards,
    category: d.wild.trim() ? d.category : '',
    wild: d.wild.trim(),
    reason: d.reason.trim(),
    accepted: sure,
  }
  async function goNext() {
    if (step === 0 && !selected) leaveEmpty()
    if (step === 0 && slot < 3) {
      setSlot(slot + 1)
      return
    }
    if (step === 1 && !complete) {
      setStep(0)
      return
    }
    if (step < 3) {
      setStep(step + 1)
      return
    }
    if (!valid || !sure || saving) return
    if (!entriesOpen()) {
      expire()
      return
    }
    setSaving(true)
    const locked = await lockEntry(final, change)
    setSaving(false)
    if (locked) {
      // Zatwierdzenie odpala rakiety z przycisku. Wybuchają nad widokiem „Wchodzisz do gry”.
      fireworks({ from: nextButton.current?.getBoundingClientRect(), rockets: change ? 3 : 5 })
      save(locked)
    } else if (!entriesOpen()) expire()
    else setBlocked(true)
  }
  return (
    <div className={'builder s' + step} inert={saving} aria-busy={saving}>
      <div className="game-header">
        {step === 0 ? (
          <>
            <h2 aria-live="polite">
              {tr`Wybierz ${(slot % 2) + 1}. spółkę`} <em>{marketIndex ? tr('ze świata') : tr('z GPW')}</em>
            </h2>
            <nav className="pick-slots" aria-label={tr('Pozycje w składzie')}>
              {cards.map((item, i) => {
                const stock = item && !isCash(item) ? item : undefined
                const place = i < 2 ? tr('GPW') : tr('Świat')
                return (
                  <div key={i}>
                    <button
                      ref={(el) => void (tiles.current[i] = el)}
                      onClick={() => setSlot(i)}
                      disabled={i > 0 && !cards[i - 1]}
                      aria-label={tr`Pozycja ${i + 1}, ${place}${
                        stock
                          ? ', ' + stock.symbol + ', ' + countryName(stock.country)
                          : item
                            ? ', ' + tr(item.name)
                            : ''
                      }`}
                      aria-current={i === slot ? 'step' : undefined}
                      className={'slot' + (stock ? ' filled' : '')}
                    >
                      {stock ? (
                        <span className="slot-card" key={stockId(stock)}>
                          <Mark name={stock.symbol} country={stock.country} />
                          <span>
                            <b>{stock.symbol}</b>
                            <small>{stock.name}</small>
                          </span>
                          <Flag code={stock.country} />
                        </span>
                      ) : (
                        <span className="slot-card" key={i}>
                          <i>{i + 1}</i>
                          <span>
                            <b>{item ? tr(item.name) : place}</b>
                            <small>
                              {item ? place : i === slot ? tr('Wybierasz teraz') : tr('Wolne miejsce')}
                            </small>
                          </span>
                        </span>
                      )}
                    </button>
                    {stock && (
                      <button
                        className="slot-drop"
                        aria-label={tr`Odznacz ${stock.symbol}`}
                        title={tr('Odznacz')}
                        onClick={() => {
                          leaveEmpty(i)
                          setSlot(i)
                          requestAnimationFrame(() => tiles.current[i]?.focus({ preventScroll: true }))
                        }}
                      >
                        <X />
                      </button>
                    )}
                  </div>
                )
              })}
            </nav>
          </>
        ) : (
          <>
            <h2>
              {
                [
                  tr('Wybierz cztery spółki'),
                  tr('Dzika karta'),
                  streamer ? tr('Twój team') : tr('Wybierz team'),
                  change ? tr('Sprawdź zmiany') : tr('Sprawdź i zatwierdź'),
                ][step]
              }
            </h2>
            <nav aria-label={tr('Kroki typowania')}>
              {[tr('Spółki'), tr('Dzika karta'), tr('Team'), tr('Zatwierdź')].map((l, i) => (
                <button
                  key={l}
                  disabled={(i === 2 && !complete) || (i === 3 && !ready)}
                  aria-current={i === step ? 'step' : undefined}
                  onClick={() => setStep(i)}
                >
                  {i + 1} {l}
                </button>
              ))}
            </nav>
          </>
        )}
      </div>
      <div className="builder-body" tabIndex={-1} ref={body}>
        {step === 0 && (
          <>
            {error ? (
              <p role="alert">
                {error}{' '}
                <button
                  onClick={() => {
                    setError('')
                    refresh(request + 1)
                  }}
                >
                  {tr('Spróbuj ponownie')}
                </button>
              </p>
            ) : !stocks.length ? (
              <p>{tr('Ładowanie katalogu…')}</p>
            ) : (
              <Market
                key={slot}
                items={sets[marketIndex]}
                market={marketIndex ? 'Świat' : 'GPW'}
                current={selected}
                other={cards[slot % 2 ? slot - 1 : slot + 1]}
                choose={selectStock}
                leave={leaveEmpty}
              />
            )}
          </>
        )}
        {step === 1 && <WildPicker value={d} catalog={catalog} change={update} />}
        {step === 2 && streamer && (
          <div className="own-team">
            <TeamBust team={streamer} />
            <div>
              <h3>{streamer}</h3>
              <p>{tr('To Twój team. Streamer gra we własnej ekipie i zbiera dla niej punkty.')}</p>
            </div>
          </div>
        )}
        {step === 2 && !streamer && (
          <>
            <p className="team-lead">
              {season
                ? tr(
                    'Grasz dla jednego streamera przez cały sezon. Jeśli wygracie miesiąc, wskażecie cel charytatywny.',
                  )
                : demo
                  ? tr('Wybierz ekipę, z którą trzymasz. Jej maskotka trafi na Twoją kartę.')
                  : tr('Wybierz streamera, z którym trzymasz. Jego twarz trafi na Twoją kartę.')}
            </p>
            <TeamCarousel value={d.team} at={card} go={setCard} choose={(team) => update({ team })} />
          </>
        )}
        {step === 3 && (
          <>
            <Review
              entry={final}
              {...{ sure, setSure }}
              reason={(reason) => update({ reason })}
              account={
                provider ? (
                  <>
                    <h3>{demo ? tr('Tryb gościa') : tr('Twoje konto')}</h3>
                    <div className="nick" role="status">
                      <AccountMark provider={provider} />
                      {taken ? (
                        <span>
                          {tr('Nick')} <b>{nick}</b>{' '}
                          {tr`jest zastrzeżony dla streamera ${taken}. Zmień go na platformie ${provider} i zaloguj się jeszcze raz.`}
                        </span>
                      ) : (
                        <>
                          <span>
                            {tr('Grasz jako')} <b>{nick}</b>
                          </span>
                          <small>
                            {streamer
                              ? tr('Zastrzeżony nick streamera. Nikt inny go nie użyje.')
                              : tr('Taki nick masz na tej stronie.')}
                          </small>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <h3>{account ? tr('Zaloguj się i zatwierdź') : tr('Załóż konto i zatwierdź')}</h3>
                    <p className="need-account">{tr`Skład czeka gotowy. Żeby go zatwierdzić, potrzebujesz konta na Bazarku. ${
                      live
                        ? tr('Po zalogowaniu wrócisz do panelu i dokończysz.')
                        : account
                          ? tr`Masz je przez ${account.provider}.`
                          : tr('Zakładasz je raz, przez jedną z tych platform.')
                    }`}</p>
                    <Providers {...{ account, streamer, login }} owner={owner} />
                  </>
                )
              }
            />
            {blocked && (
              <p role="alert" className="error">
                {tr('Pamięć przeglądarki jest zablokowana. Włącz ją, aby zatwierdzić skład.')}
              </p>
            )}
          </>
        )}
      </div>
      <div className="game-footer">
        {step > 0 || slot > 0 ? (
          <button className="back" onClick={() => (step === 0 ? setSlot(slot - 1) : setStep(step - 1))}>
            <ArrowLeft size={17} /> {tr('Wstecz')}
          </button>
        ) : (
          <b className="count">
            {d.picks.filter((s) => !isCash(s)).length}/4 <span>{tr('wybrane')}</span>
          </b>
        )}
        {step === 2 && (
          <small>
            {team ? (
              <>
                {tr('Twój team:')} <b>{team}</b>
              </>
            ) : (
              tr('Wybierz kartę')
            )}
          </small>
        )}
        {step === 3 && (
          <small>{!provider ? tr('Potrzebne konto') : !sure ? tr('Zaznacz zgodę') : tr(until)}</small>
        )}
        {step < 2 && <small>{tr(step === 0 && empty ? blank : until)}</small>}
        <button
          className="pill solid"
          ref={nextButton}
          disabled={!canProceed || (step === 0 && !stocks.length)}
          onClick={goNext}
        >
          {step === 0
            ? empty
              ? tr('Zostaw puste')
              : tr('Dalej')
            : step === 1
              ? !complete
                ? tr('Wybierz spółki')
                : d.wild.trim()
                  ? tr('Dalej')
                  : tr('Pomiń')
              : step === 2
                ? tr('Dalej')
                : change
                  ? tr('Zapisz zmiany')
                  : tr('Zatwierdź skład')}
          {step === 3 ? <Lock /> : <ArrowRight />}
        </button>
      </div>
    </div>
  )
}
