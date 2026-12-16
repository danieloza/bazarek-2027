import { useEffect, useState } from 'react'
import ids from '../../coingecko-ids.json'
import type { Quote } from '../../tradingview'
import { MarketQuote } from './MarketQuote'

const coinIds: Record<string, string> = ids
type Price = { usd: number; usd_24h_change?: number; last_updated_at?: number }
const dollars = new Intl.NumberFormat('pl-PL', {
  style: 'currency',
  currency: 'USD',
  maximumSignificantDigits: 7,
})
const change = new Intl.NumberFormat('pl-PL', {
  style: 'percent',
  signDisplay: 'exceptZero',
  maximumFractionDigits: 2,
})

export function CryptoMarketQuote({
  symbol, quote, name, compact,
}: { symbol: string; quote: Quote; name: string; compact?: boolean }) {
  const id = coinIds[symbol]
  return quote.embed || !id
    ? <MarketQuote quote={quote} name={name} compact={compact} crypto />
    : <CoinGeckoQuote key={id} id={id} />
}

function CoinGeckoQuote({ id }: { id: string }) {
  const [price, setPrice] = useState<Price | null | undefined>()
  useEffect(() => {
    let active = true
    const url = new URL('https://api.coingecko.com/api/v3/simple/price')
    url.search = new URLSearchParams({
      ids: id,
      vs_currencies: 'usd',
      include_24hr_change: 'true',
      include_last_updated_at: 'true',
    }).toString()
    fetch(url, { signal: AbortSignal.timeout(8000) })
      .then(async (response) => {
        if (!response.ok) throw new Error('CoinGecko')
        const row = (await response.json())[id] as Price | undefined
        if (active) setPrice(row && Number.isFinite(row.usd) && row.usd > 0 ? row : null)
      })
      .catch(() => { if (active) setPrice(null) })
    return () => { active = false }
  }, [id])

  return (
    <div className="asset-quote market-direct">
      {price ? (
        <div className="market-figure">
          <strong>{dollars.format(price.usd)}</strong>
          {typeof price.usd_24h_change === 'number' && <span>{change.format(price.usd_24h_change / 100)} / 24 h</span>}
        </div>
      ) : <p role="status">{price === null ? 'Nie udało się pobrać ceny.' : 'Pobieram kurs…'}</p>}
      <a href={'https://www.coingecko.com/en/coins/' + id} target="_blank" rel="noopener noreferrer">CoinGecko ↗</a>
      {!!price?.last_updated_at && (
        <p className="market-source">
          Aktualizacja {new Date(price.last_updated_at * 1000).toLocaleString('pl-PL', { timeZone: 'Europe/Warsaw' })}
        </p>
      )}
    </div>
  )
}
