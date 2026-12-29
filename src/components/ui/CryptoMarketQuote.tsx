import { useEffect, useState } from 'react'
import ids from '../../coingecko-ids.json'
import type { Quote } from '../../tradingview'
import { MarketQuote } from './MarketQuote'
import { QuoteOpening, quotePlan, useOpening } from './tape-opening'
import { local, locale, tr } from '../../lang'

const coinIds: Record<string, string> = ids
type Price = { usd: number; usd_24h_change?: number; last_updated_at?: number }
const dollars = local(
  (locale) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumSignificantDigits: 7 }),
)
const change = local(
  (locale) =>
    new Intl.NumberFormat(locale, { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 2 }),
)

export function CryptoMarketQuote({
  symbol,
  quote,
  name,
  compact,
  bare,
}: {
  symbol: string
  quote: Quote
  name: string
  compact?: boolean
  bare?: boolean
}) {
  const id = coinIds[symbol]
  return quote.embed || !id ? (
    <MarketQuote quote={quote} name={name} compact={compact} bare={bare} crypto />
  ) : (
    <CoinGeckoQuote key={id} id={id} compact={compact} bare={bare} />
  )
}

function CoinGeckoQuote({
  id,
  compact = false,
  bare = false,
}: {
  id: string
  compact?: boolean
  bare?: boolean
}) {
  const [price, setPrice] = useState<Price | null | undefined>()
  const opening = useOpening(price !== undefined, () => quotePlan(compact))
  const busy = opening.phase !== 'done'
  useEffect(() => {
    let active = true
    const url = new URL('https://api.coingecko.com/api/v3/simple/price')
    url.search = new URLSearchParams({
      ids: id,
      vs_currencies: 'usd',
      include_24hr_change: 'true',
      include_last_updated_at: 'true',
    }).toString()
    const ask = () =>
      fetch(url, { signal: AbortSignal.timeout(8000) })
        .then(async (response) => {
          if (!response.ok) throw new Error('CoinGecko')
          const row = (await response.json())[id] as Price | undefined
          if (active) setPrice(row && Number.isFinite(row.usd) && row.usd > 0 ? row : null)
        })
        .catch(() => {
          if (active) setPrice(null)
        })
    // Jak w MarketQuote: przelot myszy nad listą nie wysyła zapytań.
    const start = window.setTimeout(ask, bare ? 150 : 0)
    return () => {
      active = false
      window.clearTimeout(start)
    }
  }, [id, bare])

  return (
    <div
      className={
        'asset-quote market-direct' +
        (compact ? ' compact' : '') +
        (busy ? ' quote-opening' : '') +
        (opening.phase === 'reveal' ? ' revealing' : '')
      }
    >
      <div className="market-now">
        {price ? (
          <div className="market-figure">
            <strong>{dollars().format(price.usd)}</strong>
            {typeof price.usd_24h_change === 'number' && (
              <span>{change().format(price.usd_24h_change / 100)} / 24 h</span>
            )}
          </div>
        ) : (
          <p role="status">{price === null ? tr('Nie udało się pobrać ceny.') : tr('Pobieram kurs…')}</p>
        )}
        {bare && !!price && <small>{tr('CoinGecko')}</small>}
      </div>
      {busy && <QuoteOpening id={id} opening={opening} />}
      {!bare && (
        <a href={'https://www.coingecko.com/en/coins/' + id} target="_blank" rel="noopener noreferrer">
          {tr('CoinGecko ↗')}
        </a>
      )}
      {!bare && !!price?.last_updated_at && (
        <p className="market-source">{tr`Aktualizacja ${new Date(price.last_updated_at * 1000).toLocaleString(locale(), { timeZone: 'Europe/Warsaw' })}`}</p>
      )}
    </div>
  )
}
