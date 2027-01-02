import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Minus,
  Plus,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react'
import { amount, date, quote, share, when } from './format'
import { nudge } from './deal'
import type { Desk, View } from './engine'
import { freeDays, isOpen, markets, nextOpen, stretch, type Market } from './hours'
import { Icon } from './Icon'
import type { Look } from './look'
import { assetOf, offered as assets, type Asset } from './market'
import { Feed, Switches } from './News'
import type { Box, Notices } from './notices'
import { useLeave } from './Pop'
import type { Drawer } from './Rail'
import { point, tr, words } from '../lang'

// Panel wysuwany obok bocznego paska, a na telefonie od dołu.
export function Sheet({
  name,
  title = name,
  tool,
  goal,
  close,
  children,
}: {
  name: string
  title?: string
  // Przycisk obok zamykania.
  tool?: ReactNode
  // Przycisk, który go otworzył.
  goal: Drawer
  close: () => void
  children: ReactNode
}) {
  const box = useRef<HTMLElement>(null)
  useEffect(() => box.current!.focus({ preventScroll: true }), [])
  const opener = `[data-goal='${goal}']`
  useLeave(
    box,
    close,
    (target) => !!target.closest(opener + ', .desk-rail'),
    () =>
      document.querySelector<HTMLElement>(
        `.desk-top ${opener}, .desk-rail:not(.pocket) ${opener}, .desk-menu`,
      ),
  )
  return (
    <section className="desk-sheet" role="dialog" aria-label={name} tabIndex={-1} ref={box}>
      <header>
        <h2>{title}</h2>
        {tool}
        <button type="button" aria-label={tr`Zamknij: ${name}`} onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </section>
  )
}

export function Alarms({
  desk,
  view,
  asset,
  look,
  change,
  pick,
}: {
  desk: Desk
  view: View
  // Instrument z wybranego wykresu.
  asset: Asset
  look: Look
  change: (part: Partial<Look>) => void
  pick: (id: string) => void
}) {
  const { price } = view.quotes.get(asset.id)!
  const [level, setLevel] = useState<number>()
  const from = level ?? (price && nudge(asset, price * 1.005, 0))
  const hidden = look.hide.includes('alerts')
  useEffect(() => setLevel(undefined), [asset])
  const near = [0.25, 1, 3]
  return (
    <>
      <div className="desk-new">
        <p>
          <Icon asset={asset} />
          <span>
            <b>{asset.name}</b>
            <small>{price ? tr`teraz ${quote(price, asset)}` : tr('czekam na kurs')}</small>
          </span>
        </p>
        {from && price ? (
          <>
            <div className="desk-step" role="group" aria-label={tr('Cena alarmu')}>
              <button
                type="button"
                aria-label={tr('Cena alarmu: mniej')}
                onClick={() => setLevel(nudge(asset, from, -1))}
              >
                <Minus />
              </button>
              <output>{amount(from, asset.digits)}</output>
              <button
                type="button"
                aria-label={tr('Cena alarmu: więcej')}
                onClick={() => setLevel(nudge(asset, from, 1))}
              >
                <Plus />
              </button>
            </div>
            <div className="desk-pick">
              {[...near.map((n) => -n).reverse(), ...near].map((n) => (
                <button
                  type="button"
                  key={n}
                  onClick={() => setLevel(Number((price * (1 + n / 100)).toFixed(asset.digits)))}
                >
                  {n > 0 ? '+' : ''}
                  {point(n)}%
                </button>
              ))}
            </div>
            <button
              type="button"
              className="main"
              onClick={() => desk.ring(asset.id, from)}
            >{tr`Ustaw alarm ${from > price ? tr('nad') : tr('pod')} ceną`}</button>
          </>
        ) : null}
      </div>
      <div className="desk-both-ways">
        <h3>{tr('Czekają na cenę')}</h3>
        <button
          type="button"
          className="desk-link"
          aria-pressed={!hidden}
          onClick={() =>
            change({ hide: hidden ? look.hide.filter((l) => l !== 'alerts') : [...look.hide, 'alerts'] })
          }
        >
          {hidden ? <EyeOff /> : <Eye />} {hidden ? tr('Pokaż na wykresie') : tr('Ukryj na wykresie')}
        </button>
      </div>
      {view.alerts.length ? (
        <ul>
          {view.alerts.map((alert) => {
            const own = assetOf(alert.asset),
              { price } = view.quotes.get(alert.asset)!
            return (
              <li key={alert.id}>
                <button type="button" onClick={() => pick(alert.asset)}>
                  <Icon asset={own} />
                  <span>
                    <b>{own.name}</b>
                    <small>
                      {alert.above ? tr('gdy wzrośnie do') : tr('gdy spadnie do')} {quote(alert.price, own)}
                      {price ? tr`, brakuje ${share(Math.abs(alert.price / price - 1) * 100)}` : ''}
                    </small>
                  </span>
                  {alert.above ? <TrendingUp className="plus" /> : <TrendingDown className="minus" />}
                </button>
                <button
                  type="button"
                  aria-label={tr`Usuń alarm: ${own.name} ${quote(alert.price, own)}`}
                  onClick={() => desk.unring(alert.id)}
                >
                  <X />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="desk-empty">
          {tr(
            'Puste pole. Alarm ustawisz tutaj albo na wykresie, plusem przy osi ceny. Działa, dopóki strona jest otwarta.',
          )}
        </p>
      )}
    </>
  )
}

export function News({
  notices,
  box,
  pick,
  now,
  close,
}: {
  notices: Notices
  box: Box
  pick: (id: string) => void
  now: number
  close: () => void
}) {
  const [setup, setSetup] = useState(false)
  // Otwarcie listy znaczy, że wszystko jest przeczytane. Kropki przy nowych zostają do zamknięcia.
  const [seen] = useState(box.read)
  useEffect(() => notices.read(), [notices, box.list.length])
  const turn = setup ? tr('Wróć do powiadomień') : tr('Ustawienia powiadomień')
  return (
    <Sheet
      name={tr('Powiadomienia')}
      title={setup ? tr('Ustawienia') : undefined}
      goal="news"
      close={close}
      tool={
        <button type="button" aria-label={turn} title={turn} onClick={() => setSetup(!setup)}>
          {setup ? <ArrowLeft /> : <SlidersHorizontal />}
        </button>
      }
    >
      {setup ? (
        <Switches {...{ notices, box }} />
      ) : (
        <Feed {...{ box, seen, now, pick }} clear={notices.clear} />
      )}
    </Sheet>
  )
}

const usual: Record<Market, string> = words({
  gpw: 'W dni robocze od 9:15 do 17:15, bo kursy są opóźnione o 15 minut.',
  xetra: 'W dni robocze od 9:15 do 17:45, bo kursy są opóźnione o 15 minut.',
  paris: 'W dni robocze od 9:15 do 17:45, bo kursy są opóźnione o 15 minut.',
  amsterdam: 'W dni robocze od 9:15 do 17:45, bo kursy są opóźnione o 15 minut.',
  madrid: 'W dni robocze od 9:15 do 17:45, bo kursy są opóźnione o 15 minut.',
  london: 'W dni robocze od 9:15 do 17:45, bo kursy są opóźnione o 15 minut.',
  milan: 'W dni robocze od 9:20 do 17:50, bo kursy są opóźnione o 20 minut.',
  hongkong:
    'W dni robocze od 2:45 do 9:15, a latem godzinę później. Od 5:15 do 6:15 jest przerwa. Kursy są opóźnione o 15 minut.',
  usa: 'W dni robocze od 15:30 do 22:00 czasu polskiego.',
  xyz: 'Kontrakty perpetual na Hyperliquid. Handel przez całą dobę, również w weekendy.',
  goods:
    'Od nocy z niedzieli na poniedziałek do piątku wieczorem, z godziną przerwy na dobę. Kursy są opóźnione o 10 minut.',
  money: 'Bez przerwy od niedzieli wieczorem do piątku wieczorem.',
})
export function Hours({ now }: { now: number }) {
  return (
    <ul className="desk-hours">
      <li className="open">
        <b>{tr('Krypto')}</b>
        <em>{tr('otwarte')}</em>
        <small>{tr('Bez przerwy, także w nocy, w weekendy i święta.')}</small>
      </li>
      {(Object.keys(markets) as Market[]).map((market) => {
        const open = isOpen({ market }, now),
          free = freeDays(market, now, now + 21 * 864e5).slice(0, 4),
          names = [...new Set(assets.filter((a) => a.market === market).map((a) => a.name))]
        return (
          <li key={market} className={open ? 'open' : undefined}>
            <b>{markets[market].name}</b>
            <em>{open ? tr('otwarte') : tr('zamknięte')}</em>
            <p>
              {market === 'xyz'
                ? '24/7'
                : open
                  ? tr`Zamknięcie ${when(stretch(market, now).to, now)}.`
                  : tr`Otwarcie ${when(nextOpen(market, now), now)}.`}
            </p>
            <small>
              {usual[market]}
              {free.length > 0 && tr` Bez handlu: ${free.map((day) => date(day + 432e5)).join(', ')}.`}
            </small>
            <small>{names.join(', ')}</small>
          </li>
        )
      })}
    </ul>
  )
}
