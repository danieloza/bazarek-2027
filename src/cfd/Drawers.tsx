import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bell, BellOff, Check, Eye, EyeOff, Minus, Plus, TrendingDown, TrendingUp, X } from 'lucide-react'
import { ago, amount, date, quote, share, when } from './format'
import { nudge } from './deal'
import type { Desk, View } from './engine'
import { freeDays, isOpen, markets, nextOpen, stretch, type Market } from './hours'
import { Icon } from './Icon'
import type { Look } from './look'
import { assetOf, assets, type Asset } from './market'
import { topics, type Box, type Notices, type Topic } from './notices'
import { useLeave } from './Pop'
import type { Drawer } from './Rail'

// Panel wysuwany obok bocznego paska, a na telefonie od dołu.
export function Sheet({
  name,
  goal,
  close,
  children,
}: {
  name: string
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
        <h2>{name}</h2>
        <button type="button" aria-label={`Zamknij: ${name}`} onClick={close}>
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
            <small>{price ? `teraz ${quote(price, asset)}` : 'czekam na kurs'}</small>
          </span>
        </p>
        {from && price ? (
          <>
            <div className="desk-step" role="group" aria-label="Cena alarmu">
              <button
                type="button"
                aria-label="Cena alarmu: mniej"
                onClick={() => setLevel(nudge(asset, from, -1))}
              >
                <Minus />
              </button>
              <output>{amount(from, asset.digits)}</output>
              <button
                type="button"
                aria-label="Cena alarmu: więcej"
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
                  {String(n).replace('.', ',')}%
                </button>
              ))}
            </div>
            <button type="button" className="main" onClick={() => desk.ring(asset.id, from)}>
              Ustaw alarm {from > price ? 'nad' : 'pod'} ceną
            </button>
          </>
        ) : null}
      </div>
      <div className="desk-both-ways">
        <h3>Czekają na cenę</h3>
        <button
          type="button"
          className="desk-link"
          aria-pressed={!hidden}
          onClick={() =>
            change({ hide: hidden ? look.hide.filter((l) => l !== 'alerts') : [...look.hide, 'alerts'] })
          }
        >
          {hidden ? <EyeOff /> : <Eye />} {hidden ? 'Pokaż na wykresie' : 'Ukryj na wykresie'}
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
                      {alert.above ? 'gdy wzrośnie do' : 'gdy spadnie do'} {quote(alert.price, own)}
                      {price ? `, brakuje ${share(Math.abs(alert.price / price - 1) * 100)}` : ''}
                    </small>
                  </span>
                  {alert.above ? <TrendingUp className="plus" /> : <TrendingDown className="minus" />}
                </button>
                <button
                  type="button"
                  aria-label={`Usuń alarm: ${own.name} ${quote(alert.price, own)}`}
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
          Puste pole. Alarm ustawisz tutaj albo na wykresie, plusem przy osi ceny. Działa, dopóki strona jest
          otwarta.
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
}: {
  notices: Notices
  box: Box
  pick: (id: string) => void
  now: number
}) {
  // Otwarcie listy znaczy, że wszystko jest przeczytane. Kropki przy nowych zostają do zamknięcia.
  const [seen] = useState(box.read)
  useEffect(() => notices.read(), [notices, box.list.length])
  const names = Object.entries(topics) as [Topic, string][]
  return (
    <>
      <div className="desk-switches">
        <button
          type="button"
          className="desk-switch main"
          role="switch"
          aria-checked={box.on}
          onClick={() => notices.flip()}
        >
          {box.on ? <Bell /> : <BellOff />}
          <span>Powiadomienia na ekranie</span>
          <i />
        </button>
        {names.map(([topic, name]) => (
          <button
            type="button"
            key={topic}
            className="desk-switch"
            role="switch"
            aria-checked={box.on && !box.off.includes(topic)}
            disabled={!box.on}
            onClick={() => notices.flip(topic)}
          >
            <span>{name}</span>
            <i />
          </button>
        ))}
      </div>
      <div className="desk-both-ways">
        <h3>Ostatnie</h3>
        {box.list.length > 0 && (
          <button type="button" className="desk-link" onClick={notices.clear}>
            <Check /> Wyczyść
          </button>
        )}
      </div>
      {box.list.length ? (
        <ul className="desk-news">
          {box.list.map((notice) => (
            <li key={notice.id} className={notice.tone + (notice.got > seen ? ' fresh' : '')}>
              <button
                type="button"
                disabled={!notice.asset}
                onClick={() => notice.asset && pick(notice.asset)}
              >
                {notice.asset ? <Icon asset={assetOf(notice.asset)} /> : <Bell />}
                <span>
                  <b>{notice.title}</b>
                  <small>{notice.text}</small>
                </span>
                <time>{ago(now - notice.t)}</time>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="desk-empty">Puste pole. Tu trafi wszystko, co stanie się na Twoim rachunku.</p>
      )}
    </>
  )
}

const usual: Record<Market, string> = {
  gpw: 'W dni robocze od 9:00 do 17:00.',
  xetra: 'W dni robocze od 9:00 do 17:30.',
  usa: 'W dni robocze od 15:30 do 22:00 czasu polskiego.',
  goods: 'Od nocy z niedzieli na poniedziałek do piątku wieczorem, z godziną przerwy na dobę.',
  money: 'Bez przerwy od niedzieli wieczorem do piątku wieczorem.',
}
export function Hours({ now }: { now: number }) {
  return (
    <ul className="desk-hours">
      <li className="open">
        <b>Krypto</b>
        <em>otwarte</em>
        <small>Bez przerwy, także w nocy, w weekendy i święta.</small>
      </li>
      {(Object.keys(markets) as Market[]).map((market) => {
        const open = isOpen({ market }, now),
          free = freeDays(market, now, now + 21 * 864e5).slice(0, 4),
          names = [...new Set(assets.filter((a) => a.market === market).map((a) => a.name))]
        return (
          <li key={market} className={open ? 'open' : undefined}>
            <b>{markets[market].name}</b>
            <em>{open ? 'otwarte' : 'zamknięte'}</em>
            <p>
              {open
                ? `Zamknięcie ${when(stretch(market, now).to, now)}.`
                : `Otwarcie ${when(nextOpen(market, now), now)}.`}
            </p>
            <small>
              {usual[market]}
              {free.length > 0 && ` Bez handlu: ${free.map((day) => date(day + 432e5)).join(', ')}.`}
            </small>
            <small>{names.join(', ')}</small>
          </li>
        )
      })}
    </ul>
  )
}
