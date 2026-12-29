import { MarketQuote } from './components/ui/MarketQuote'
import { CryptoMarketQuote } from './components/ui/CryptoMarketQuote'
import { CardPrice, hasCardReference } from './card-price'
import { money, type Catalog, type Price } from './catalog'
import { stockId, type Stock } from './model'
import { cryptoQuote, metalQuote, quoteFor, type Quote } from './tradingview'
import type { WildTab } from './wild'
import { locale, tr, words } from './lang'

export const wears: Record<string, string> = words({
  FN: 'Factory New, prosto z fabryki',
  MW: 'Minimal Wear, minimalne zużycie',
  FT: 'Field-Tested, po testach bojowych',
  WW: 'Well-Worn, dobrze znoszona',
  BS: 'Battle-Scarred, weteran bitew',
})

const day = (iso: string) =>
  new Date(iso + 'T12:00').toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })

// Skąd są ceny na liście i z kiedy. Kategorie z giełdy nie mają cen na liście, tylko kurs po wybraniu.
export function priceSource(tab: WildTab, catalog: Catalog | null, skinAt?: number) {
  const wild = catalog?.wild
  if (tab === 'Mieszkania')
    return wild
      ? tr`Ceny transakcyjne, rynek wtórny: NBP, ${wild.cities}. Toruń, Sopot i Gorzów: mediana GUS, ${wild.others}.`
      : tr('Cen mieszkań nie udało się wczytać.')
  if (tab === 'Karty TCG')
    return wild
      ? tr`Ceny rynkowe z TCGplayer, ${day(wild.date)}, po kursie NBP. Wybrane karty mają osobno opisaną wycenę lub cenę aukcyjną.`
      : tr('Cen kart nie udało się wczytać.')
  if (tab === 'Skórki CS2')
    return skinAt
      ? tr`Najniższe oferty Skinport · pobrano ${new Date(skinAt).toLocaleString(locale(), { timeZone: 'Europe/Warsaw' })}. Skrót, np. FN, to stan skórki.`
      : wild
        ? tr`Zapis ofert Skinport z ${day(wild.date)}. Skrót, np. FN, to stan skórki.`
        : tr('Cen skórek nie udało się wczytać.')
  return tr('Kurs z TradingView zobaczysz po wybraniu pozycji.')
}

// Cena wybranej dzikiej karty: z giełdy na żywo, a dla mieszkań, kart i skórek z katalogu.
export function WildQuote({
  stock,
  catalog,
  prices,
}: {
  stock: Stock
  catalog: Catalog | null
  prices?: Map<string, Price>
}) {
  const { country, symbol, name } = stock
  if (['city', 'card', 'skin'].includes(country)) {
    const price = (prices ?? catalog?.prices)?.get(stockId(stock))
    if (!price && country === 'card' && hasCardReference(name)) return <CardPrice name={name} />
    return (
      <strong className="wild-price">
        {price ? money(price) : tr('Brak danych o cenie')}{' '}
        {price?.note && <abbr title={wears[price.note]}>{price.note}</abbr>}
      </strong>
    )
  }
  const quote: Quote =
    country === 'crypto' ? cryptoQuote(symbol) : country === 'metal' ? metalQuote(symbol) : quoteFor(stock)
  if (country === 'crypto')
    return <CryptoMarketQuote key={stockId(stock)} symbol={symbol} quote={quote} name={name} compact />
  if (country === 'metal' && symbol === 'Rh')
    return (
      <div className="wild-price">
        <strong>{tr('8 600 USD / uncja trojańska')}</strong>{' '}
        <a
          href="https://mds.umicore.com/en/electroplating/news-media/precious-metal-prices/"
          target="_blank"
          rel="noopener noreferrer"
        >
          {tr('Cena sprzedaży Umicore · 14.12.2026 ↗')}
        </a>
      </div>
    )
  if (!quote.embed && !quote.code) return <strong className="wild-price">{tr('Brak danych o kursie')}</strong>
  return <MarketQuote key={stockId(stock)} quote={quote} name={name} compact />
}
