import type { Stock } from './model'
import { coinbaseUsd } from './tradingview-crypto'
import { tr } from './lang'

const exchanges: Record<string, string> = {
  GPW: 'GPW',
  Nasdaq: 'NASDAQ',
  Amsterdam: 'EURONEXT',
  Xetra: 'XETR',
  Tokyo: 'TSE',
  KRX: 'KRX',
  Paris: 'EURONEXT',
  TSX: 'TSX',
  Copenhagen: 'OMXCOP',
  SSE: 'SSE',
  NYSE: 'NYSE',
  LSE: 'LSE',
  HKEX: 'HKEX',
  'NYSE American': 'AMEX',
  Milan: 'MIL',
  Stockholm: 'OMXSTO',
  SIX: 'SIX',
  JSE: 'JSE',
  Madrid: 'BME',
  TWSE: 'TWSE',
  Brussels: 'EURONEXT',
  NSE: 'NSE',
  SGX: 'SGX',
  Oslo: 'OSL',
  ASX: 'ASX',
  Athens: 'ATHEX',
  B3: 'BMFBOVESPA',
  Vienna: 'VIE',
  Lisbon: 'EURONEXT',
  Cboe: 'CBOE',
  Prague: 'PSECZ',
  Helsinki: 'OMXHEX',
  Budapest: 'BET',
  SZSE: 'SZSE',
  TPEx: 'TPEX',
  Nagoya: 'NAG',
  Fukuoka: 'FSE',
  Sapporo: 'SAPSE',
  BMV: 'BMV',
  Istanbul: 'BIST',
  IDX: 'IDX',
  SET: 'SET',
  'Bursa Malaysia': 'MYX',
  'Tel Aviv': 'TASE',
  NZX: 'NZX',
  Dublin: 'EURONEXT',
  Tadawul: 'TADAWUL',
  Iceland: 'OMXICE',
  Tallinn: 'OMXTSE',
  Riga: 'OMXRSE',
  Vilnius: 'OMXVSE',
  NewConnect: 'GPW',
}
// Te giełdy pokazują notowania tylko w samym serwisie TradingView (sprawdzone 14 grudnia 2026 r.).
const closed = new Set(
  'Tokyo KRX HKEX TWSE LSE SGX JSE SET BMV Istanbul NZX Tadawul Nagoya Fukuoka Sapporo'
    .split(' ')
    .concat('Bursa Malaysia'),
)
const demoMarkets: Record<string, string> = {
  ASML: 'Amsterdam',
  RHM: 'Xetra',
  SPOT: 'NYSE',
  JPM: 'NYSE',
  BABA: 'NYSE',
  IBM: 'NYSE',
  TSM: 'NYSE',
}
export const marketOf = (symbol: string, country: string) =>
  country === 'PL' ? 'GPW' : demoMarkets[symbol] || 'Nasdaq'

export type Quote = { code: string; embed: string | null; note?: string }

export function cryptoQuote(symbol: string): Quote {
  const code =
    symbol === 'BNB' ? 'BINANCE:BNBUSDT' : coinbaseUsd.has(symbol) ? 'COINBASE:' + symbol + 'USD' : ''
  return { code, embed: code || null }
}
// code prowadzi do serwisu TradingView, embed to symbol, który wolno pokazać na naszej stronie.
export function quoteFor({ market, symbol }: Pick<Stock, 'market' | 'symbol'>): Quote {
  const prefix = exchanges[market]
  const ticker = ['Copenhagen', 'Stockholm'].includes(market)
    ? symbol.replaceAll('-', '_')
    : ['NYSE', 'TSX'].includes(market)
      ? symbol.replaceAll('-', '.')
      : market === 'HKEX'
        ? symbol.replace(/^0+/, '')
        : symbol
  const code = prefix ? prefix + ':' + ticker : ticker
  if (code === 'TSE:7974')
    return {
      code,
      embed: 'FWB:NTO',
      note: tr('Nintendo we Frankfurcie (NTO, EUR). Link prowadzi do notowań w Tokio (7974, JPY).'),
    }
  // Indyjska NSE jest zablokowana, ale te same spółki notuje też giełda w Bombaju.
  return { code, embed: market === 'NSE' ? 'BSE:' + ticker : closed.has(market) ? null : code }
}

// Ceny spot kruszców. Rod nie ma notowań, które wolno pokazać.
const metals: Record<string, string> = {
  Au: 'TVC:GOLD',
  Ag: 'TVC:SILVER',
  Pt: 'TVC:PLATINUM',
  Pd: 'TVC:PALLADIUM',
  Cu: 'CAPITALCOM:COPPER',
}
export const metalQuote = (symbol: string): Quote => {
  const code = metals[symbol] ?? ''
  return { code, embed: code || null }
}
