import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { aboutCompany } from '../../about'
import { Flag } from '../../countries'
import { useCatalog } from '../../Mark'
import { stockId, type Stock } from '../../model'
import { cryptoQuote, quoteFor } from '../../tradingview'
import { CryptoMarketQuote } from './CryptoMarketQuote'
import { MarketQuote } from './MarketQuote'
import './company-bubble.css'

type Spot = { id: string; box: DOMRect }
const WAIT = 110
const GAP = 12
const EDGE = 10

// Ten sam kurs co w panelu notowań, z tego samego symbolu. Kliknąć się go nie da, więc jest bez linków.
function Quote({ stock }: { stock: Stock }) {
  const { country, symbol, name } = stock
  return country === 'crypto' ? (
    <CryptoMarketQuote symbol={symbol} quote={cryptoQuote(symbol)} name={name} compact bare />
  ) : (
    <MarketQuote quote={quoteFor(stock)} name={name} compact bare />
  )
}

// Jeden dymek na całą stronę. Każde logo z atrybutem data-stock może go otworzyć.
export function CompanyBubble() {
  const catalog = useCatalog()
  const [spot, show] = useState<Spot | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const stocks = useMemo(() => {
    const all = new Map<string, Stock>()
    if (!spot || !catalog) return all
    for (const list of [catalog.crypto, catalog.penny, catalog.stocks])
      for (const stock of list) all.set(stockId(stock), stock)
    return all
    // Mapa całego katalogu powstaje przy pierwszym dymku, a nie przy starcie strony.
  }, [catalog, !spot])

  useEffect(() => {
    let timer = 0
    let current: Element | null = null
    // Logo, na którym gracz kliknął albo nacisnął Escape. Milczy, dopóki mysz z niego nie zjedzie.
    let muted: Element | null = null
    let mouse = true
    const open = (logo: HTMLElement, wait: number) => {
      current = logo
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (logo.isConnected) show({ id: logo.dataset.stock!, box: logo.getBoundingClientRect() })
      }, wait)
    }
    const close = () => {
      clearTimeout(timer)
      if (current) show(null)
      current = null
    }
    const logoAt = (e: Event) => (e.target as Element).closest?.<HTMLElement>('[data-stock]:not(.atlas *)')
    const over = (e: PointerEvent) => {
      mouse = e.pointerType === 'mouse'
      if (!mouse) return
      const logo = logoAt(e)
      if (logo !== muted) muted = null
      if (!logo) return close()
      // Z jednego logo na drugie dymek przeskakuje bez czekania.
      if (logo !== current && logo !== muted) open(logo, current ? 0 : WAIT)
    }
    const press = (e: PointerEvent) => {
      mouse = e.pointerType === 'mouse'
      muted = logoAt(e)
      close()
    }
    // Palcem: dotknięcie logo, które nie jest częścią przycisku ani linku.
    const tap = (e: MouseEvent) => {
      const logo = logoAt(e)
      if (!mouse && logo && !logo.closest('button, a, label, summary, [role="option"]')) open(logo, 0)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      muted = current
      close()
    }
    document.addEventListener('pointerover', over)
    // Przewijanie zamyka dymek. Gdy logo zostanie pod kursorem, otwiera go następny ruch myszy.
    document.addEventListener('pointermove', over, { passive: true })
    document.addEventListener('pointerdown', press)
    document.addEventListener('click', tap)
    document.addEventListener('keydown', key)
    document.documentElement.addEventListener('pointerleave', close)
    addEventListener('scroll', close, { capture: true, passive: true })
    addEventListener('resize', close)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointermove', over)
      document.removeEventListener('pointerdown', press)
      document.removeEventListener('click', tap)
      document.removeEventListener('keydown', key)
      document.documentElement.removeEventListener('pointerleave', close)
      removeEventListener('scroll', close, { capture: true })
      removeEventListener('resize', close)
    }
  }, [])

  useLayoutEffect(() => {
    const el = root.current
    if (!el || !spot) return
    // Popover leży też nad otwartym oknem składu.
    if (el.showPopover && !el.matches(':popover-open')) el.showPopover()
    const { box } = spot
    const { offsetWidth: w, offsetHeight: h } = el
    const middle = box.left + box.width / 2
    const left = Math.max(EDGE, Math.min(innerWidth - w - EDGE, middle - w / 2))
    const below = box.top - h - GAP < EDGE
    el.style.left = left + 'px'
    el.style.top = (below ? box.bottom + GAP : box.top - h - GAP) + 'px'
    el.style.setProperty('--tail', Math.max(20, Math.min(w - 20, middle - left)) + 'px')
    el.classList.toggle('below', below)
  }, [spot])

  if (!spot) return null
  const stock = stocks.get(spot.id)
  const [country, symbol] = [spot.id.slice(0, spot.id.indexOf(':')), spot.id.slice(spot.id.indexOf(':') + 1)]
  return (
    <div className="company-bubble" role="tooltip" popover="manual" ref={root} key={spot.id}>
      <b>{stock?.name ?? symbol}</b>
      <span className="bubble-code">
        {country !== 'crypto' && <Flag code={country} />}
        {symbol}
        {stock && ' · ' + stock.market}
      </span>
      <p>{aboutCompany(spot.id, stock)}</p>
      {/* Miejsce na kurs czeka na katalog, bo dymek ustawia się nad logo tylko raz. */}
      {(stock || catalog === undefined) && (
        <div className="bubble-quote" inert>
          {stock && <Quote stock={stock} />}
        </div>
      )}
    </div>
  )
}
