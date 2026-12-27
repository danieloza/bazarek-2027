import type { Candle } from './market'

// Historia z publicznego API Krakena, ta sama dla przeglądarki i dla serwera gry.
const API = 'https://api.kraken.com/0/public/OHLC'
// Sekundy, otwarcie, najwyżej, najniżej i zamknięcie.
type Raw = [number, string, string, string, string]
// Świece od chwili from do teraz. step w sekundach. Giełda oddaje najwyżej 720 ostatnich.
export async function krakenCandles(pair: string, step: number, from: number, api = API): Promise<Candle[]> {
  // W historii bitcoin i dogecoin mają na tej giełdzie starsze skróty.
  const name = pair.replace('BTC', 'XBT').replace('DOGE', 'XDG').replace('/', ''),
    since = Math.floor(from / 1000 / step) * step - 1
  const answer = await fetch(`${api}?pair=${name}&interval=${step / 60}&since=${since}`, {
    signal: AbortSignal.timeout(9000),
  })
  const { result = {} } = (await answer.json()) as { result?: Record<string, Raw[] | number> }
  const list = Object.values(result).find((part) => typeof part === 'object')
  if (!list?.length) throw Error('Giełda nie podała kursów.')
  return list.map(([t, o, h, l, c]) => ({ t: t * 1000, o: +o, h: +h, l: +l, c: +c }))
}
// Najdrobniejsze świece, które sięgają tak daleko wstecz.
export const stepFor = (gap: number) => [60, 300, 900, 1800, 3600].find((s) => gap / 1000 / s < 715) ?? 14400
