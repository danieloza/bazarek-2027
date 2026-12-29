import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Bell as BellIcon, SlidersHorizontal, X } from 'lucide-react'
import { percent } from '../model'
import { plural } from '../season'
import { wayOf, type View } from './engine'
import { dollars, gain } from './format'
import { Icon, toned } from './Icon'
import { profit } from './ledger'
import { useAccount } from './Line'
import { assetOf } from './market'
import { Feed, Switches } from './News'
import { noticesOf, unread } from './notices'
import { Floating } from './Pop'
import './bell.css'
import { tr } from '../lang'

const LOTS = 4
// Otwarte pozycje zebrane po instrumencie. Reszta ponad cztery wiersze stoi razem w ostatnim.
function lotsOf({ account, quotes }: View) {
  const found = new Map<string, { count: number; pnl?: number; way: string }>()
  for (const p of account.open) {
    const { price } = quotes.get(p.asset)!,
      { count, pnl, way } = found.get(p.asset) ?? { count: 0, pnl: 0, way: wayOf(p) }
    found.set(p.asset, {
      count: count + 1,
      pnl: price && pnl !== undefined ? pnl + profit(p, price) : undefined,
      way,
    })
  }
  const all = [...found].map(([id, lot]) => ({ asset: assetOf(id), ...lot })),
    few = all.length > LOTS + 1 ? LOTS : all.length,
    rest = all.slice(few)
  return { lots: all.slice(0, few), rest, sum: rest.reduce((sum, { pnl = 0 }) => sum + pnl, 0) }
}
const result = (pnl?: number) => (
  <strong className={toned(pnl ?? 0)}>{pnl === undefined ? '…' : gain(pnl, 2)}</strong>
)

function Box({ nick, close, visit }: { nick: string; close: () => void; visit: () => void }) {
  const notices = noticesOf(nick),
    box = useSyncExternalStore(notices.subscribe, notices.view)
  const { view, result: overall } = useAccount(nick)
  const { lots, rest, sum } = lotsOf(view)
  const [setup, setSetup] = useState(false)
  // Otwarcie listy znaczy, że wszystko jest przeczytane. Kropki przy nowych zostają do zamknięcia.
  const [seen] = useState(box.read)
  useEffect(() => notices.read(), [notices, box.list.length])
  const go = (asset?: string) => {
    close()
    notices.visit(asset)
    visit()
  }
  const shut = (
    <button type="button" aria-label={tr('Zamknij')} onClick={close}>
      <X />
    </button>
  )
  if (setup)
    return (
      <>
        <header>
          <button type="button" aria-label={tr('Wróć do powiadomień')} onClick={() => setSetup(false)}>
            <ArrowLeft />
          </button>
          <h2>{tr('Ustawienia')}</h2>
          {shut}
        </header>
        <div className="cfd-box-body">
          <Switches {...{ notices, box }} />
        </div>
      </>
    )
  return (
    <>
      <header>
        <h2>{tr('Gra CFD')}</h2>
        <button
          type="button"
          aria-label={tr('Ustawienia powiadomień')}
          title={tr('Ustawienia powiadomień')}
          onClick={() => setSetup(true)}
        >
          <SlidersHorizontal />
        </button>
        {shut}
      </header>
      <p className="cfd-box-sum">
        <b>{overall === undefined ? '…' : dollars(view.value, 2)}</b>
        {overall !== undefined && <strong className={toned(overall)}>{percent(overall)}</strong>}
      </p>
      <div className="cfd-box-body">
        {lots.length > 0 && (
          <ul className="cfd-lots">
            {lots.map(({ asset, count, pnl, way }) => (
              <li key={asset.id}>
                <button type="button" onClick={() => go(asset.id)}>
                  <Icon asset={asset} />
                  <span>
                    <b>{asset.name}</b>{' '}
                    <small>
                      {count > 1
                        ? `${count} ${plural(count, tr('pozycja'), tr('pozycje'), tr('pozycji'))}`
                        : way}
                    </small>
                  </span>
                  {result(pnl)}
                </button>
              </li>
            ))}
            {rest.length > 0 && (
              <li>
                <p>
                  <span>{tr`i jeszcze ${rest.length} ${plural(rest.length, tr('instrument'), tr('instrumenty'), tr('instrumentów'))}`}</span>
                  {result(sum)}
                </p>
              </li>
            )}
          </ul>
        )}
        <Feed {...{ box, seen }} now={Date.now()} pick={go} other={go} clear={notices.clear} />
      </div>
      <button type="button" className="cfd-box-go" onClick={() => go()}>
        {tr('Wróć do gry')} <ArrowRight />
      </button>
    </>
  )
}

// Dzwonek w nagłówku strony, poza grą. Obok stoi wynik rachunku na żywo, a po kliknięciu pozycje i zdarzenia.
export default function Bell({
  nick,
  visit,
  warm,
}: {
  nick: string
  visit: () => void
  // Wczytuje logo instrumentów, bo na górze strony głównej jeszcze ich nie ma.
  warm: () => void
}): ReactNode {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const notices = noticesOf(nick),
    news = unread(useSyncExternalStore(notices.subscribe, notices.view))
  const { result: overall } = useAccount(nick)
  const close = () => setOpen(false)
  return (
    <>
      <button
        type="button"
        ref={button}
        className="cfd-bell"
        aria-label={news ? tr`Powiadomienia z CFD, nowe: ${news}` : tr('Powiadomienia z CFD')}
        title={tr('Powiadomienia z CFD')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onPointerEnter={warm}
        onClick={() => {
          warm()
          setOpen(!open)
        }}
      >
        {/* Każde nowe zdarzenie porusza dzwonkiem od nowa. */}
        <span key={news} data-news={news || undefined}>
          <BellIcon />
          {news > 0 && <i>{Math.min(news, 99)}</i>}
        </span>
        {overall !== undefined && <b className={toned(overall)}>{percent(overall)}</b>}
      </button>
      {open && (
        <Floating label={tr('Powiadomienia z CFD')} anchor={button} skin="cfd-box" close={close}>
          <Box {...{ nick, close, visit }} />
        </Floating>
      )}
    </>
  )
}
