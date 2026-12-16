import { MarketQuote } from './components/ui/MarketQuote'
import { money, type Catalog } from './catalog'
import { stockId, type Stock } from './model'
import { cryptoQuote, metalQuote, quoteFor, type Quote } from './tradingview'
import type { WildTab } from './wild'

export const wears: Record<string, string> = {
  FN: 'Factory New, prosto z fabryki',
  MW: 'Minimal Wear, minimalne zużycie',
  FT: 'Field-Tested, po testach bojowych',
  WW: 'Well-Worn, dobrze znoszona',
  BS: 'Battle-Scarred, weteran bitew',
}

const day = (iso: string) =>
  new Date(iso + 'T12:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })

// Skąd są ceny na liście i z kiedy. Kategorie z giełdy nie mają cen na liście, tylko kurs po wybraniu.
export function priceSource(tab: WildTab, catalog: Catalog | null) {
  const wild = catalog?.wild
  if (tab === 'Mieszkania')
    return wild
      ? `Ceny transakcyjne, rynek wtórny: NBP, ${wild.cities}. Toruń, Sopot i Gorzów: mediana GUS, ${wild.others}.`
      : 'Cen mieszkań nie udało się wczytać.'
  if (tab === 'Karty TCG')
    return wild
      ? `Ceny rynkowe z TCGplayer, ${day(wild.date)}, po kursie NBP.`
      : 'Cen kart nie udało się wczytać.'
  if (tab === 'Skórki CS2')
    return wild
      ? `Najniższe oferty na Skinport, ${day(wild.date)}. Skrót, np. FN, to stan skórki.`
      : 'Cen skórek nie udało się wczytać.'
  return 'Kurs z TradingView zobaczysz po wybraniu pozycji.'
}

// Cena wybranej dzikiej karty: z giełdy na żywo, a dla mieszkań, kart i skórek z katalogu.
export function WildQuote({ stock, catalog }: { stock: Stock; catalog: Catalog | null }) {
  const { country, symbol, name } = stock
  if (['city', 'card', 'skin'].includes(country)) {
    const price = catalog?.prices.get(stockId(stock))
    return (
      <strong className="wild-price">
        {price ? money(price) : 'Brak danych o cenie'}{' '}
        {price?.note && <abbr title={wears[price.note]}>{price.note}</abbr>}
      </strong>
    )
  }
  const quote: Quote =
    country === 'crypto' ? cryptoQuote(symbol) : country === 'metal' ? metalQuote(symbol) : quoteFor(stock)
  if (!quote.embed && !quote.code) return <strong className="wild-price">Brak danych o kursie</strong>
  return <MarketQuote key={stockId(stock)} quote={quote} name={name} crypto={country === 'crypto'} compact />
}
